import dotenv from "dotenv";
import { Pool, QueryResult, QueryResultRow } from "pg";

dotenv.config();

const connectionString = process.env.DATABASE_URL;

export const pool = new Pool({
  connectionString,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

// Handle errors on idle clients so they do not crash the Node.js process unexpectedly.
pool.on("error", (err: Error) => {
  console.error("Unexpected error on idle PostgreSQL client:", err);
});

/**
 * Verifies PostgreSQL connectivity before starting the HTTP server.
 */
export const connectDB = async (): Promise<void> => {
  if (!process.env.DATABASE_URL) {
    throw new Error(
      "DATABASE_URL is not defined in environment variables. Check server/.env."
    );
  }

  const client = await pool.connect();
  try {
    const result = await client.query<{ now: Date }>("SELECT NOW()");
    console.log(
      `PostgreSQL connected successfully (server time: ${result.rows[0].now.toISOString()})`
    );
  } catch (error) {
    console.error("PostgreSQL connection failed:", error);
    throw error;
  } finally {
    client.release();
  }
};

/**
 * Executes a parameterized SQL query using the shared connection pool.
 */
export const query = <T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> => {
  return pool.query<T>(text, params);
};
