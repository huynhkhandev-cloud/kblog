import { Body, Controller, Get, Patch } from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { User } from '../../identity/domain/user.domain.js';
import { RolePolicy } from '../../identity/policies/role.policy.js';
import { RequestId } from '../../platform/request/request.id.middleware.js';
import { settings_change_schema, type SettingsChangeBody } from '../dto/settings.dto.js';
import type { Settings } from '../domain/settings.domain.js';
import { SettingsService } from '../services/settings.service.js';

export interface SiteView {
  readonly site_name: string;
  readonly description: string;
  readonly registration_open: boolean;
  readonly comments_open: boolean;
}

export interface SettingsView extends SiteView {
  readonly version: number;
}

const to_site = (s: Settings): SiteView => ({
  site_name: s.site_name, description: s.description, registration_open: s.registration_open, comments_open: s.comments_open,
});

@Controller()
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Public()
  @Get('public/site')
  async get_site(): Promise<SiteView> {
    return to_site(await this.settings.get());
  }

  @Get('console/settings')
  @Can(RolePolicy, 'staff')
  async get_settings(): Promise<SettingsView> {
    const current = await this.settings.get();
    return { ...to_site(current), version: current.version };
  }

  @Patch('console/settings')
  @Can(RolePolicy, 'admin')
  async update_settings(
    @CurrentUser() actor: User, @RequestId() request_id: string, @Body({ schema: settings_change_schema }) body: SettingsChangeBody,
  ): Promise<SettingsView> {
    const next = await this.settings.update(body, actor._id, request_id);
    return { ...to_site(next), version: next.version };
  }
}
