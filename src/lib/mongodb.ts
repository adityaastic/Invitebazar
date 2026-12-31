import mongoose from "mongoose";

declare global {
  // eslint-disable-next-line no-var
  var __invitebazarMongooseCache:
    | {
        conn: typeof mongoose | null;
        promise: Promise<typeof mongoose> | null;
      }
    | undefined;
}

const cached =
  globalThis.__invitebazarMongooseCache ??
  (globalThis.__invitebazarMongooseCache = { conn: null, promise: null });

export function isMongoConfigured(): boolean {
  return Boolean(process.env.MONGODB_URI?.trim());
}

/**
 * Connects to MongoDB Atlas with global caching safe for Next.js hot reloads & serverless workers.
 * Returns null gracefully if MONGODB_URI is not configured.
 */
export async function connectToDatabase(): Promise<typeof mongoose | null> {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    return null;
  }

  if (cached.conn && cached.conn.connection.readyState === 1) {
    return cached.conn;
  }

  if (!cached.promise) {
    const dbName = process.env.MONGODB_DB_NAME?.trim() || "invitebazar";
    cached.promise = mongoose
      .connect(uri, {
        dbName,
        bufferCommands: false,
        minPoolSize: 2,
        maxPoolSize: 20,
        maxIdleTimeMS: 60_000,
        socketTimeoutMS: 30_000,
        serverSelectionTimeoutMS: 8000,
      })
      .then((m) => m)
      .catch((err) => {
        cached.promise = null;
        throw err;
      });
  }

  cached.conn = await cached.promise;
  return cached.conn;
}
