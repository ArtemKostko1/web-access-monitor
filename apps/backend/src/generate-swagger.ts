import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { stringify } from 'yaml';
import { AppModule } from './app.module.js';
import { openApiDocument } from './swagger.js';

async function generate() {
  process.env.JWT_SECRET ||= randomBytes(32).toString('hex');
  const app = await NestFactory.create(AppModule, { logger: false });
  try {
    app.setGlobalPrefix('api');
    const document = openApiDocument(app);
    const directory = resolve(process.cwd(), '../../docs/swagger');
    await mkdir(directory, { recursive: true });
    await writeFile(
      resolve(directory, 'openapi.json'),
      JSON.stringify(document, null, 2) + '\n',
    );
    await writeFile(resolve(directory, 'openapi.yaml'), stringify(document));
  } finally {
    await app.close();
  }
}

generate().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
