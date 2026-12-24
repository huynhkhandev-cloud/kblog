import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditModule } from '../audit/audit.module.js';
import { FollowsModule } from '../follows/follows.module.js';
import { CommunityModule } from '../community/community.module.js';
import { IdentityModule } from '../identity/identity.module.js';
import { ModerationModule } from '../moderation/moderation.module.js';
import { PostsModule } from '../posts/posts.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { TaxonomyModule } from '../taxonomy/taxonomy.module.js';
import { AiBriefingController } from './controllers/ai.briefing.controller.js';
import { AiCuratorController } from './controllers/ai.curator.controller.js';
import { AiSafetyController } from './controllers/ai.safety.controller.js';
import { AiSuggestController } from './controllers/ai.suggest.controller.js';
import { AiWriteController } from './controllers/ai.write.controller.js';
import { AI_CONFIG } from './config/ai.config.tokens.js';
import { load_ai_config } from './config/ai.config.js';
import { AI_ACTIONS_MODEL, AiActionsMongoRepository } from './repositories/ai.actions.mongo.repository.js';
import { AiActionsRepository } from './repositories/ai.actions.repository.js';
import { ai_action_schema } from './schemas/ai.action.schema.js';
import { AiActivityService } from './services/ai.activity.service.js';
import { AiBriefingService } from './services/ai.briefing.service.js';
import { AiSafetyService } from './services/ai.safety.service.js';
import { AiDelegationRepository } from './repositories/ai.delegation.repository.js';
import { AiDelegateService } from './services/ai.delegate.service.js';
import { AiCuratorService } from './services/ai.curator.service.js';
import { AiAlertService } from './services/ai.alert.service.js';
import { AiRunnerService } from './services/ai.runner.service.js';
import { AiSuggestService } from './services/ai.suggest.service.js';
import { AiWriteService } from './services/ai.write.service.js';

@Module({
  imports: [SettingsModule, FollowsModule, AuditModule, IdentityModule, PostsModule, CommunityModule, ModerationModule, TaxonomyModule, MongooseModule.forFeature([{ name: AI_ACTIONS_MODEL, schema: ai_action_schema }])],
  controllers: [AiCuratorController, AiBriefingController, AiSafetyController, AiSuggestController, AiWriteController],
  providers: [
    { provide: AI_CONFIG, useFactory: () => load_ai_config() },
    { provide: AiActionsRepository, useClass: AiActionsMongoRepository },
    AiActivityService, AiRunnerService, AiSuggestService, AiBriefingService, AiSafetyService, AiAlertService, AiDelegationRepository, AiDelegateService, AiCuratorService, AiWriteService,
  ],
})
export class AiModule {}
