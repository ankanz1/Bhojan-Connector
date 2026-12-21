import { ConsoleLogger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule, ObserveInstrument } from './app.module.js';
import { ConfigService } from '@nestjs/config';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    instrument: ObserveInstrument,
    logger: new ConsoleLogger({
      json: true,
      logLevels: ['log', 'warn', 'error', 'fatal'],
      redact: ['password', 'authorization', 'secret', 'token'],
    }),
  });

  const configService = app.get(ConfigService);

  // Trust proxy for rate limiting behind load balancer
  app.set('trust proxy', 1);

  // Enable graceful shutdown
  app.enableShutdownHooks();

  // CORS
  app.enableCors({
    origin: configService.get<string>('CORS_ORIGIN')?.split(',') ?? true,
    credentials: true,
  });

  // Global prefix
  const apiPrefix = configService.get<string>('API_PREFIX') ?? 'api/v1';
  app.setGlobalPrefix(apiPrefix, {
    exclude: ['health', 'ready', 'docs', 'docs-json'],
  });

  // Swagger/OpenAPI
  const swaggerConfig = new DocumentBuilder()
    .setTitle('Bhojan Connector API')
    .setDescription('Food-order aggregation and integration platform API')
    .setVersion('1.0')
    .addBearerAuth()
    .addTag('Health', 'Health check endpoints')
    .addTag('Auth', 'Authentication endpoints')
    .addTag('Users', 'User management')
    .addTag('Restaurants', 'Restaurant management')
    .addTag('Integrations', 'Platform integrations')
    .addTag('Orders', 'Order management')
    .addTag('Webhooks', 'Webhook management')
    .build();

  const documentFactory = () => {
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    // Add the docs route to the document itself
    document.paths['/docs-json'] = {
      get: {
        summary: 'OpenAPI JSON document',
        responses: { '200': { description: 'The OpenAPI document' } },
      },
    };
    return document;
  };

  SwaggerModule.setup('docs', app, documentFactory, {
    jsonDocumentUrl: 'docs-json',
    swaggerOptions: {
      persistAuthorization: true,
    },
  });

  // Keep-alive timeout longer than load balancer (AWS ALB: 60s)
  const server = app.getHttpServer();
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;

  const port = configService.get<number>('PORT') ?? 4000;
  await app.listen(port, '0.0.0.0');

  console.log(`🚀 Bhojan Connector API running on http://localhost:${port}/${apiPrefix}`);
  console.log(`📚 Swagger docs available at http://localhost:${port}/docs`);
  console.log(`❤️  Health check at http://localhost:${port}/health`);
  console.log(`🔍 Readiness check at http://localhost:${port}/ready`);
}

bootstrap();