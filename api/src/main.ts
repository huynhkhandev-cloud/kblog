import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { ObserveInstrument } from './observe/observe.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { instrument: ObserveInstrument });
  app.setGlobalPrefix('api/v1');
  // Behind a load balancer the socket address is the proxy's; trust that many hops so rate limits see the client.
  const hops = Number(process.env.TRUST_PROXY_HOPS ?? 0);
  if (Number.isInteger(hops) && hops > 0) app.set('trust proxy', hops);
  // Browsers on the app and console origins may send credentials; with no list configured nothing cross-origin is allowed.
  const origins = (process.env.CORS_ORIGINS ?? '').split(',').map((origin) => origin.trim()).filter(Boolean);
  if (origins.length > 0) {
    app.enableCors({
      origin: origins,
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
      allowedHeaders: ['Content-Type', 'X-Request-Id', 'If-Match'],
      exposedHeaders: ['X-Request-Id'],
      maxAge: 600,
    });
  }
  // A post may hold 100,000 characters of Markdown, which can exceed the 100 kb default in UTF-8.
  app.useBodyParser('json', { limit: '512kb' });
  app.enableShutdownHooks();
  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
