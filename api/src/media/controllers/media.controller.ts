import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { User } from '../../identity/domain/user.domain.js';
import { RolePolicy } from '../../identity/policies/role.policy.js';
import type { Media } from '../domain/media.domain.js';
import { media_id_schema, upload_request_schema, type UploadRequestBody } from '../dto/media.dto.js';
import { MediaService } from '../services/media.service.js';

export interface MediaView {
  readonly id: string;
  readonly status: string;
  readonly preview_url?: string;
  readonly failure_code?: string;
}

@Controller('me/media')
export class MediaController {
  constructor(private readonly media: MediaService) {}

  @Post()
  @HttpCode(201)
  @Can(RolePolicy, 'writer')
  async create_upload(@CurrentUser() me: User, @Body({ schema: upload_request_schema }) body: UploadRequestBody) {
    const ticket = await this.media.create_ticket(me._id, body.content_type, body.bytes);
    return { id: ticket.id, upload_url: ticket.upload_url, fields: ticket.fields, expires_at: ticket.expires_at.toISOString() };
  }

  @Post(':id/complete')
  @HttpCode(200)
  @Can(RolePolicy, 'writer')
  async complete_upload(@CurrentUser() me: User, @Param('id', { schema: media_id_schema }) id: string): Promise<MediaView> {
    return this.view(await this.media.complete(me._id, id));
  }

  @Get(':id')
  @Can(RolePolicy, 'writer')
  async get_media(@CurrentUser() me: User, @Param('id', { schema: media_id_schema }) id: string): Promise<MediaView> {
    return this.view(await this.media.get_own(me._id, id));
  }

  private async view(media: Media): Promise<MediaView> {
    const preview_url = await this.media.preview_url(media);
    return { id: media._id, status: media.status, ...(preview_url && { preview_url }), ...(media.failure_code && { failure_code: media.failure_code }) };
  }
}
