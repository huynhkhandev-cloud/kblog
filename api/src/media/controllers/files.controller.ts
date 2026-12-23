import { All, Controller, Req, Res } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { InjectDisk, receiveSignedUpload, serveSignedUrl, type StorageDisk } from '@nestjs/storage';
import type { Request, Response } from 'express';
import { DERIVATIVE_DISK, STAGING_DISK } from '../storage/storage.config.js';

/**
 * Development only: with local disks the signed URLs point back at this app. With S3 or R2 the
 * bucket verifies the signature itself and these routes are never called. Both check signature,
 * expiry, method, type and length before touching a file.
 */
@Controller('files')
export class FilesController {
  constructor(@InjectDisk(STAGING_DISK) private readonly staging: StorageDisk, @InjectDisk(DERIVATIVE_DISK) private readonly derivatives: StorageDisk) {}

  @Public()
  @All('staging')
  async staging_file(@Req() req: Request, @Res() res: Response): Promise<void> {
    if (req.method !== 'PUT') {
      await serveSignedUrl(this.staging, { req, res });
      return;
    }
    // The receiver stores the body but does not reply (it is not given `res` to send on): answer like S3, 200 and no body.
    await receiveSignedUpload(this.staging, { req });
    res.status(200).end();
  }

  @Public()
  @All('derivatives')
  derivative_file(@Req() req: Request, @Res() res: Response) {
    return serveSignedUrl(this.derivatives, { req, res });
  }
}
