import { NestFactory } from '@nestjs/core';
import { MailWorkerService } from '../services/mail.worker.service.js';
import { MailWorkerModule } from './mail.worker.module.js';

const app = await NestFactory.createApplicationContext(MailWorkerModule);
app.enableShutdownHooks();
app.get(MailWorkerService).start();
