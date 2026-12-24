import { LocalDisk, S3Disk, type StorageModuleOptions } from '@nestjs/storage';

export const EXPORT_DISK = 'audit_export';

/**
 * Where exports go: a bucket when `AUDIT_EXPORT_BUCKET` is set (S3 or an S3-compatible store, with the same
 * region and endpoint variables as media), otherwise a local folder named by `AUDIT_EXPORT_DIR`.
 */
export function create_export_options(): StorageModuleOptions {
  const bucket = process.env.AUDIT_EXPORT_BUCKET;
  if (bucket) {
    const s3 = { region: process.env.STORAGE_REGION ?? 'auto', ...(process.env.S3_ENDPOINT && { endpoint: process.env.S3_ENDPOINT }) };
    return { default: EXPORT_DISK, disks: { [EXPORT_DISK]: new S3Disk({ ...s3, bucket }) } };
  }
  const root = process.env.AUDIT_EXPORT_DIR;
  if (!root) throw new Error('Set AUDIT_EXPORT_BUCKET or AUDIT_EXPORT_DIR');
  return { default: EXPORT_DISK, disks: { [EXPORT_DISK]: new LocalDisk({ root }) } };
}
