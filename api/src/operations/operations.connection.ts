import mongoose from 'mongoose';
import { mongo_uri } from '../platform/database/database.options.js';

try { process.loadEnvFile(); } catch { /* no .env */ }

/** Operator commands talk to the database directly: they run as their own release identity, not through the HTTP app. */
export async function open_database(): Promise<mongoose.mongo.Db> {
  await mongoose.connect(mongo_uri());
  return mongoose.connection.db!;
}

export const close_database = (): Promise<void> => mongoose.disconnect();
