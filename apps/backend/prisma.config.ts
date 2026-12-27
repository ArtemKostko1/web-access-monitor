import { defineConfig } from 'prisma/config';
import { databaseUrl } from './src/common/config/environment.js';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: { url: databaseUrl() },
});
