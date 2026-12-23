import type { MongooseModuleOptions } from '@nestjs/mongoose';

export const mongo_uri = (): string => process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/kbog';

/** Production never builds indexes at startup; the release step `db:indexes` does it once, ahead of traffic. */
export const mongoose_options = (): MongooseModuleOptions => ({
  uri: mongo_uri(),
  autoIndex: process.env.NODE_ENV !== 'production',
});
