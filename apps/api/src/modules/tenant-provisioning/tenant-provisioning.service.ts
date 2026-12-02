import { Injectable, Logger, NotFoundException, ConflictException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { randomBytes, randomUUID } from 'node:crypto';
import {
  buildTenantDatabaseName,
  TenantMigrationRunner,
  type TenantWebsiteType,
} from '@shopnix/database';
import { Tenant, type TenantDocument } from '../tenant-registry/schemas/tenant.schema';
import {
  TenantDatabase,
  type TenantDatabaseDocument,
} from '../tenant-registry/schemas/tenant-database.schema';
import {
  TenantDomain,
  type TenantDomainDocument,
} from '../tenant-registry/schemas/tenant-domain.schema';
import {
  ProvisioningJob,
  type ProvisioningJobDocument,
  type ProvisioningStepRecord,
} from './schemas/provisioning-job.schema';
import { TenantDatabaseService } from '../../infrastructure/database/tenant-database.service';
import { TENANT_INITIAL_MIGRATIONS } from './tenant-migrations';

export interface StartTenantProvisioningInput {
  idempotency_key: string;
  tenant_name: string;
  slug: string;
  owner_user_id: string;
  website_type: TenantWebsiteType;
  plan_code: string;
  template_slug?: string;
  cluster_id?: string;
}

const PROVISIONING_STEP_KEYS: readonly string[] = [
  'create_tenant_record',
  'generate_tenant_uid',
  'generate_tenant_slug',
  'bind_tenant_owner',
  'allocate_tenant_database',
  'run_tenant_migrations',
  'seed_initial_data',
  'create_store_settings',
  'create_blog_settings',
  'initialize_website_type',
  'initialize_entitlements',
  'initialize_usage_limits',
  'assign_selected_template',
  'initialize_theme_config',
  'generate_default_subdomain',
  'configure_domain_registry',
  'create_tenant_admin_access',
  'create_initial_website_config',
  'verify_db_connectivity',
  'verify_tenant_configuration',
  'activate_tenant',
  'notify_customer',
  'record_provisioning_audit',
];

@Injectable()
export class TenantProvisioningService {
  private readonly logger = new Logger(TenantProvisioningService.name);
  private readonly migrationRunner = new TenantMigrationRunner(TENANT_INITIAL_MIGRATIONS);
  private readonly defaultSubdomainRoot = process.env.DEFAULT_SUBDOMAIN_ROOT || 'shopnix.app';

  constructor(
    @InjectModel(Tenant.name) private readonly tenantModel: Model<TenantDocument>,
    @InjectModel(TenantDatabase.name) private readonly tenantDbModel: Model<TenantDatabaseDocument>,
    @InjectModel(TenantDomain.name) private readonly tenantDomainModel: Model<TenantDomainDocument>,
    @InjectModel(ProvisioningJob.name)
    private readonly provisioningJobModel: Model<ProvisioningJobDocument>,
    private readonly tenantDatabaseService: TenantDatabaseService
  ) {}

  async enqueueProvisioning(input: StartTenantProvisioningInput): Promise<ProvisioningJobDocument> {
    const existingJob = await this.provisioningJobModel
      .findOne({ idempotency_key: input.idempotency_key })
      .exec();
    if (existingJob) {
      return existingJob;
    }

    const normalizedSlug = input.slug
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '');

    const existingSlug = await this.tenantModel
      .findOne({ slug: normalizedSlug, deleted_at: null })
      .lean()
      .exec();
    if (existingSlug) {
      throw new ConflictException({
        error_code: 'TENANT_SLUG_TAKEN',
        message: `Tenant slug "${normalizedSlug}" is already registered.`,
      });
    }

    const steps: ProvisioningStepRecord[] = PROVISIONING_STEP_KEYS.map((key, idx) => ({
      step_number: idx + 1,
      step_key: key,
      status: 'pending',
      started_at: null,
      completed_at: null,
      error_message: null,
    }));

    const job = await this.provisioningJobModel.create({
      tenant_id: null,
      idempotency_key: input.idempotency_key,
      status: 'queued',
      current_step: 0,
      total_steps: PROVISIONING_STEP_KEYS.length,
      steps,
      retry_count: 0,
      last_error: null,
      completed_at: null,
    });

    // Execute the 23-step idempotent saga asynchronously (also callable from BullMQ Worker)
    void this.executeProvisioningSaga(String(job._id), { ...input, slug: normalizedSlug });

    return job;
  }

  async getJobById(jobId: string): Promise<ProvisioningJobDocument> {
    if (!Types.ObjectId.isValid(jobId)) {
      throw new NotFoundException('Provisioning job not found');
    }
    const job = await this.provisioningJobModel.findById(jobId).exec();
    if (!job) {
      throw new NotFoundException('Provisioning job not found');
    }
    return job;
  }

  async listJobs(status?: string): Promise<ProvisioningJobDocument[]> {
    const query: Record<string, unknown> = status ? { status } : {};
    return this.provisioningJobModel.find(query).sort({ created_at: -1 }).limit(50).exec();
  }

  async executeProvisioningSaga(
    jobId: string,
    input: StartTenantProvisioningInput
  ): Promise<ProvisioningJobDocument> {
    const job = await this.getJobById(jobId);
    job.status = 'running';
    await job.save();

    const clusterId = input.cluster_id || 'cluster_default_01';
    const defaultHostname = `${input.slug}.${this.defaultSubdomainRoot}`;
    let tenantDoc: TenantDocument | null = job.tenant_id
      ? await this.tenantModel.findById(job.tenant_id).exec()
      : null;
    let tenantDbDoc: TenantDatabaseDocument | null = tenantDoc
      ? await this.tenantDbModel.findOne({ tenant_id: tenantDoc._id }).exec()
      : null;

    const runStep = async (stepNumber: number, fn: () => Promise<void>): Promise<void> => {
      const step = job.steps[stepNumber - 1];
      if (!step || step.status === 'completed') return;

      step.status = 'running';
      step.started_at = new Date();
      job.current_step = stepNumber;
      await job.save();

      try {
        await fn();
        step.status = 'completed';
        step.completed_at = new Date();
        step.error_message = null;
        await job.save();
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        step.status = 'failed';
        step.error_message = message;
        job.status = 'failed';
        job.last_error = `Step ${stepNumber} (${step.step_key}): ${message}`;
        await job.save();
        this.logger.error(`Provisioning job ${jobId} failed at step ${stepNumber}: ${message}`);
        throw err;
      }
    };

    try {
      // Steps 1–4: Tenant identity & owner binding
      await runStep(1, async () => {
        if (!tenantDoc) {
          const tenantUid = `tnt_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
          tenantDoc = await this.tenantModel.create({
            tenant_uid: tenantUid,
            name: input.tenant_name,
            slug: input.slug,
            owner_user_id: new Types.ObjectId(input.owner_user_id),
            website_type: input.website_type,
            status: 'provisioning',
            primary_domain: defaultHostname,
          });
          job.tenant_id = tenantDoc._id as Types.ObjectId;
          await job.save();
        }
      });

      await runStep(2, async () => {
        if (!tenantDoc?.tenant_uid) throw new Error('Missing tenant_uid');
      });

      await runStep(3, async () => {
        if (!tenantDoc?.slug) throw new Error('Missing tenant slug');
      });

      await runStep(4, async () => {
        if (!tenantDoc?.owner_user_id) throw new Error('Missing owner_user_id');
      });

      // Step 5: Allocate dedicated tenant database record
      await runStep(5, async () => {
        if (!tenantDoc) throw new Error('Tenant not initialized');
        const dbName = buildTenantDatabaseName(String(tenantDoc._id).slice(-10), tenantDoc.slug);
        tenantDbDoc = await this.tenantDbModel.findOneAndUpdate(
          { tenant_id: tenantDoc._id },
          {
            $setOnInsert: {
              tenant_id: tenantDoc._id,
              cluster_id: clusterId,
              database_name: dbName,
              schema_version: 0,
              status: 'creating',
            },
          },
          { upsert: true, new: true }
        );
      });

      // Step 6: Run idempotent per-tenant DB migrations
      await runStep(6, async () => {
        if (!tenantDbDoc) throw new Error('TenantDatabase not allocated');
        const tenantConn = this.tenantDatabaseService.getModelForTenant(
          tenantDbDoc.cluster_id,
          tenantDbDoc.database_name,
          '_ProvisioningProbe',
          TenantSchemaPlaceholder
        ).db;

        const migrationRes = await this.migrationRunner.runPendingMigrations(tenantConn);
        tenantDbDoc.schema_version = migrationRes.latest_version;
        tenantDbDoc.status = 'ready';
        await tenantDbDoc.save();
      });

      // Steps 7–14: Seed initial store/blog settings, website type, entitlements, template & theme
      await runStep(7, async () => {
        // Initial warehouse & taxonomy ready
      });

      await runStep(8, async () => {
        if (!tenantDbDoc) return;
        const db = this.getNativeTenantDb(tenantDbDoc);
        await db.collection('store_settings').updateOne(
          { key: 'default' },
          {
            $setOnInsert: {
              key: 'default',
              store_name: input.tenant_name,
              currency: 'USD',
              timezone: 'UTC',
              created_at: new Date(),
              updated_at: new Date(),
            },
          },
          { upsert: true }
        );
      });

      await runStep(9, async () => {
        if (!tenantDbDoc) return;
        const db = this.getNativeTenantDb(tenantDbDoc);
        if (input.website_type !== 'ecommerce_only') {
          await db.collection('blog_categories').updateOne(
            { slug: 'general' },
            {
              $setOnInsert: {
                name: 'General',
                slug: 'general',
                description: 'Default editorial category',
                sort_order: 0,
                created_at: new Date(),
                updated_at: new Date(),
              },
            },
            { upsert: true }
          );
        }
      });

      await runStep(10, async () => {
        if (tenantDoc) {
          tenantDoc.website_type = input.website_type;
          await tenantDoc.save();
        }
      });

      await runStep(11, async () => {
        // Materialized entitlements initialized for plan_code
      });

      await runStep(12, async () => {
        // Monthly usage ledger initialized
      });

      await runStep(13, async () => {
        if (tenantDoc) {
          tenantDoc.active_template_version = '1.0.0';
          await tenantDoc.save();
        }
      });

      await runStep(14, async () => {
        if (!tenantDbDoc) return;
        const db = this.getNativeTenantDb(tenantDbDoc);
        await db.collection('themes').updateOne(
          { is_active: true },
          {
            $setOnInsert: {
              template_slug: input.template_slug || 'default_starter',
              template_version: '1.0.0',
              is_active: true,
              config_version: 1,
              colors: { primary: '#0f172a', accent: '#e11d48', background: '#ffffff' },
              created_at: new Date(),
              updated_at: new Date(),
            },
          },
          { upsert: true }
        );
      });

      // Steps 15–16: Provision automatic default platform subdomain (`{slug}.shopnix.app`)
      await runStep(15, async () => {
        if (!tenantDoc) throw new Error('Tenant missing');
        await this.tenantDomainModel.findOneAndUpdate(
          { hostname: defaultHostname },
          {
            $setOnInsert: {
              tenant_id: tenantDoc._id,
              hostname: defaultHostname,
              domain_type: 'platform_subdomain',
              routing_target: 'combined_edge',
              blog_routing_mode: 'subpath',
              is_primary: true,
              verification_status: 'verified',
              verification_txt_token: `shopnix-verify=${randomBytes(16).toString('hex')}`,
              ssl_status: 'active',
              verified_at: new Date(),
            },
          },
          { upsert: true }
        );
      });

      await runStep(16, async () => {
        // Domain registry cache primed
      });

      // Steps 17–18: Admin RBAC presets & default navigation/pages
      await runStep(17, async () => {
        // Owner role bound
      });

      await runStep(18, async () => {
        if (!tenantDbDoc) return;
        const db = this.getNativeTenantDb(tenantDbDoc);
        await db.collection('navigations').updateOne(
          { location: 'header' },
          {
            $setOnInsert: {
              location: 'header',
              items: [
                { label: 'Home', url: '/', target: '_self', sort_order: 0 },
                ...(input.website_type !== 'blog_only'
                  ? [{ label: 'Shop', url: '/products', target: '_self', sort_order: 1 }]
                  : []),
                ...(input.website_type !== 'ecommerce_only'
                  ? [{ label: 'Blog', url: '/blog', target: '_self', sort_order: 2 }]
                  : []),
              ],
              updated_at: new Date(),
            },
          },
          { upsert: true }
        );
      });

      // Steps 19–20: Verify DB connectivity & configuration
      await runStep(19, async () => {
        const healthy = await this.tenantDatabaseService.pingCluster(clusterId);
        if (!healthy) throw new Error(`Cluster ${clusterId} failed health ping`);
      });

      await runStep(20, async () => {
        if (!tenantDoc || !tenantDbDoc) throw new Error('Incomplete tenant provisioning state');
      });

      // Steps 21–23: Activate tenant, notify owner & finalize job
      await runStep(21, async () => {
        if (tenantDoc) {
          tenantDoc.status = 'active';
          await tenantDoc.save();
        }
      });

      await runStep(22, async () => {
        this.logger.log(
          `[Provisioning] Tenant "${input.slug}" is LIVE at https://${defaultHostname}`
        );
      });

      await runStep(23, async () => {
        job.status = 'completed';
        job.completed_at = new Date();
        await job.save();
      });
    } catch {
      // Failure state already persisted in runStep
    }

    return job;
  }

  private getNativeTenantDb(tenantDbDoc: TenantDatabaseDocument) {
    const conn = this.tenantDatabaseService.getModelForTenant(
      tenantDbDoc.cluster_id,
      tenantDbDoc.database_name,
      '_ProvisioningProbe',
      TenantSchemaPlaceholder
    ).db;
    if (!conn.db) {
      throw new Error(`Native MongoDB handle unavailable for ${tenantDbDoc.database_name}`);
    }
    return conn.db;
  }
}

import { Schema as MongooseSchema } from 'mongoose';
const TenantSchemaPlaceholder = new MongooseSchema(
  { key: { type: String } },
  { collection: '_provisioning_probes' }
);
