import type { Schema, SchemaDefinition } from 'mongoose';

const SNAKE_CASE_REGEX = /^_?[a-z][a-z0-9_]*$/;

/**
 * Enforces strict lowercase snake_case conventions, automatic `created_at` / `updated_at`
 * timestamps, `deleted_at` soft deletion, and virtual `id` JSON serialization on every
 * Platform and Tenant Mongoose schema.
 */
export function snakeCaseSchemaPlugin<T = unknown>(
  schema: Schema<T>,
  options: { enforceStrictKeys?: boolean; softDelete?: boolean } = {}
): void {
  const { enforceStrictKeys = true, softDelete = true } = options;

  schema.set('timestamps', { createdAt: 'created_at', updatedAt: 'updated_at' });
  schema.set('toJSON', {
    virtuals: true,
    versionKey: false,
    transform: (_doc: unknown, ret: Record<string, unknown>) => {
      if (ret._id && !ret.id) {
        ret.id = String(ret._id);
      }
      return ret;
    },
  });
  schema.set('toObject', { virtuals: true });

  if (softDelete && !schema.path('deleted_at')) {
    const softDeleteField: SchemaDefinition = {
      deleted_at: { type: Date, default: null, index: true },
    };
    (schema as Schema<Record<string, unknown>>).add(softDeleteField);
  }

  if (enforceStrictKeys) {
    schema.eachPath((pathname) => {
      if (pathname === '__v' || pathname === '_id' || pathname === 'id') return;
      const segments = pathname.split('.');
      for (const seg of segments) {
        if (seg === '$' || /^\d+$/.test(seg)) continue;
        if (!SNAKE_CASE_REGEX.test(seg)) {
          throw new Error(
            `[MongoDB snake_case Violation] Schema path "${pathname}" contains non-snake_case segment "${seg}". Use strict lowercase snake_case.`
          );
        }
      }
    });
  }
}

export const TENANT_DB_NAME_REGEX = /^tenant_[a-z0-9]{6,24}_[a-z0-9_]{2,40}$/;

export function buildTenantDatabaseName(shortTenantId: string, slug: string): string {
  const normalizedId = shortTenantId.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12);
  const normalizedSlug = slug
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);

  const dbName = `tenant_${normalizedId}_${normalizedSlug}`;
  if (!TENANT_DB_NAME_REGEX.test(dbName)) {
    throw new Error(`Generated invalid tenant database name: "${dbName}"`);
  }
  return dbName;
}

export function assertValidTenantDatabaseName(databaseName: string): void {
  if (!TENANT_DB_NAME_REGEX.test(databaseName)) {
    throw new Error(
      `[Security Violation] Invalid tenant database_name "${databaseName}". Must match ${TENANT_DB_NAME_REGEX.source}`
    );
  }
}
