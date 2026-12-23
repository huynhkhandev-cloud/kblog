import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditModule } from '../audit/audit.module.js';
import { TermsController } from './controllers/terms.controller.js';
import { TermsMongoRepository, TERMS_MODEL } from './repositories/terms.mongo.repository.js';
import { TermsRepository } from './repositories/terms.repository.js';
import { term_schema } from './schemas/term.schema.js';
import { TermsService } from './services/terms.service.js';

@Module({
  imports: [AuditModule, MongooseModule.forFeature([{ name: TERMS_MODEL, schema: term_schema }])],
  controllers: [TermsController],
  providers: [{ provide: TermsRepository, useClass: TermsMongoRepository }, TermsService],
  exports: [TermsService, TermsRepository],
})
export class TaxonomyModule {}
