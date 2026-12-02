import type { Connection, Model } from 'mongoose';
import { Schema } from 'mongoose';

export interface TenantMigrationDefinition {
  version: number;
  name: string;
  checksum: string;
  up: (tenantDb: Connection) => Promise<void>;
}

interface SchemaMigrationRecord {
  version: number;
  name: string;
  checksum: string;
  applied_at: Date;
  duration_ms: number;
}

const SchemaMigrationSchema = new Schema<SchemaMigrationRecord>(
  {
    version: { type: Number, required: true, unique: true },
    name: { type: String, required: true },
    checksum: { type: String, required: true },
    applied_at: { type: Date, required: true, default: () => new Date() },
    duration_ms: { type: Number, required: true, default: 0 },
  },
  { collection: 'schema_migrations', versionKey: false }
);

/**
 * Idempotent per-tenant MongoDB MigrationRunner.
 * Tracks applied schema versions inside each tenant's dedicated `schema_migrations` collection.
 */
export class TenantMigrationRunner {
  constructor(private readonly migrations: ReadonlyArray<TenantMigrationDefinition>) {}

  async runPendingMigrations(tenantDb: Connection): Promise<{
    applied_versions: number[];
    latest_version: number;
  }> {
    const migrationModel: Model<SchemaMigrationRecord> =
      (tenantDb.models.SchemaMigration as Model<SchemaMigrationRecord> | undefined) ??
      tenantDb.model<SchemaMigrationRecord>('SchemaMigration', SchemaMigrationSchema);

    const existing = await migrationModel
      .find({}, { version: 1 })
      .sort({ version: 1 })
      .lean()
      .exec();
    const appliedSet = new Set<number>(existing.map((m) => m.version));

    const sorted = [...this.migrations].sort((a, b) => a.version - b.version);
    const newlyApplied: number[] = [];

    for (const migration of sorted) {
      if (appliedSet.has(migration.version)) {
        continue;
      }

      const start = Date.now();
      await migration.up(tenantDb);
      const durationMs = Date.now() - start;

      await migrationModel.create({
        version: migration.version,
        name: migration.name,
        checksum: migration.checksum,
        applied_at: new Date(),
        duration_ms: durationMs,
      });

      newlyApplied.push(migration.version);
      appliedSet.add(migration.version);
    }

    const latestVersion =
      appliedSet.size > 0 ? Math.max(...Array.from(appliedSet.values())) : 0;

    return {
      applied_versions: newlyApplied,
      latest_version: latestVersion,
    };
  }
}
