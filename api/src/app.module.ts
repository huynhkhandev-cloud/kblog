import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { ObserveModule, observe_enabled } from './observe/observe.js';
import { StaffGatewayModule } from './platform/gateway/staff.gateway.module.js';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthorizationModule } from '@nestjs/authorization';
import { PlatformModule } from './platform/platform.module.js';
import { AuditModule } from './audit/audit.module.js';
import { TaxonomyModule } from './taxonomy/taxonomy.module.js';
import { PostsModule } from './posts/posts.module.js';
import { CommunityModule } from './community/community.module.js';
import { ModerationModule } from './moderation/moderation.module.js';
import { InsightsModule } from './insights/insights.module.js';
import { FollowsModule } from './follows/follows.module.js';
import { MediaModule } from './media/media.module.js';
import { RateLimitModule } from './platform/rate/rate.limit.module.js';
import { SettingsModule } from './settings/settings.module.js';
import { CursorModule } from './platform/pagination/cursor.module.js';
import { IdentityModule } from './identity/identity.module.js';

@Module({
  imports: [
    // First, so shutdown flushes telemetry after the other modules have stopped.
    ObserveModule.forRoot({ enabled: observe_enabled, serviceId: 'kbog-api' }),
    ConfigModule.forRoot({ isGlobal: true }),
    MongooseModule.forRoot(process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/kbog'),
    PlatformModule,
    CursorModule,
    InsightsModule,
    AuditModule,
    SettingsModule,
    TaxonomyModule,
    MediaModule,
    PostsModule,
    CommunityModule,
    FollowsModule,
    ModerationModule,
    IdentityModule,
    StaffGatewayModule,
    RateLimitModule,
    AuthorizationModule.forRoot(),
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
