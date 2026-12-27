import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { INestApplication } from '@nestjs/common';

/** Builds the OpenAPI contract from the application's registered controllers. */
export function openApiDocument(app: INestApplication) {
  const config = new DocumentBuilder()
    .setTitle('Web Access Monitor API')
    .setDescription('Серверный API мониторинга и ограничения доступа')
    .setVersion('1.0.0')
    .addBearerAuth(
      { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      'access-token',
    )
    .addCookieAuth(
      'refreshToken',
      { type: 'apiKey', in: 'cookie' },
      'refresh-cookie',
    )
    .build();
  return SwaggerModule.createDocument(app, config);
}

/** Exposes the Swagger UI and JSON contract on the API routes. */
export function setupSwagger(app: INestApplication) {
  SwaggerModule.setup('api/swagger', app, openApiDocument(app), {
    jsonDocumentUrl: '/api/swagger-json',
  });
}
