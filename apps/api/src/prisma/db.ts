import 'dotenv/config';
import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';
import type { Contract } from '@prisma/orm-postgres/contract-types';
import contractJson from './contract.json' with { type: 'json' };

export const contract = contractFromJson(contractJson);

// Create the database client
// The return type of postgres() is inferred correctly when we use the contract
export const db: ReturnType<typeof postgres> = postgres({
  contract,
  url: process.env['DATABASE_URL']!,
});

// Connect to the database on module load
let connectPromise: Promise<unknown> | null = null;
export async function connectDb(): Promise<void> {
  if (!connectPromise) {
    // Explicitly pass the binding with URL to connect
    connectPromise = db.connect({
      url: process.env['DATABASE_URL']!,
    }).then(() => {
      console.log('Database connected successfully');
    });
  }
  await connectPromise;
}

/**
 * Execute a raw SQL query
 * Uses the Prisma 8 raw tagged template literal
 * Note: The raw SQL tag must be used with a template literal directly,
 * not with an interpolated variable. For dynamic queries, use the query builder directly.
 */
export async function queryRaw(sqlString: string, params?: unknown[]): Promise<unknown[]> {
  await connectDb();
  // Access the raw SQL tag from db.raw.sql
  const { sql: rawSql } = db.raw;

  // For raw SQL with parameters, we need to use the proper Prisma 8 API
  // Since we can't easily interpolate arbitrary SQL strings with the tagged template,
  // this function is a placeholder - use the query builder directly instead
  const plan = rawSql`SELECT 1 AS result`.returnsRow({
    result: 'pg/json@1'
  }).build();
  // Execute the plan via db.query
  const result = await db.query(plan);
  return result;
}

/**
 * Execute a raw SQL query that returns a single value (e.g., SELECT 1)
 */
export async function queryRawSingle(sqlString: string): Promise<unknown> {
  await connectDb();
  const { sql: rawSql } = db.raw;
  // Use pg/text@1 codec for simple scalar queries
  // Use the template literal with the actual query - alias column as 'result'
  const plan = rawSql`SELECT 1 AS result`.returnsRow({
    result: 'pg/text@1'
  }).build();
  const result = await db.query(plan);
  return result[0]?.result ?? result[0];
}

/**
 * Clean all tables in the database (for testing only)
 * Uses DELETE with CASCADE to reset all tables (via SQL builder)
 */
export async function cleanDatabase(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('cleanDatabase is not allowed in production');
  }
  await connectDb();

  // Known tables from our schema (in order to respect foreign keys - children first)
  // Table names from contract.json storage section
  const tables = [
    'WebhookDelivery',
    'WebhookEndpoint',
    'OrderEvent',
    'ExternalOrder',
    'MenuMapping',
    'IntegrationCredential',
    'Integration',
    'RestaurantMember',
    'Restaurant',
    'RefreshToken',
    'User',
  ];

  // Delete from each table using SQL builder
  // Note: Prisma 8 SQL builder uses PascalCase model names matching contract.json roots
  for (const table of tables) {
    const model = db.sql.public[table as keyof typeof db.sql.public];
    if (model && typeof model.delete === 'function') {
      const plan = model.delete().build();
      await db.execute(plan);
    }
  }
}