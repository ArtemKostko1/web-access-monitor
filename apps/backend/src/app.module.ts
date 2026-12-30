import { DomainsModule } from './modules/domains/domains.module.js';
import { CategoriesModule } from './modules/categories/categories.module.js';
import { DepartmentsModule } from './modules/departments/departments.module.js';
import { Module } from '@nestjs/common';
import { UsersModule } from './modules/users/users.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { DatabaseModule } from './modules/prisma/database.module.js';

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    UsersModule,
    DepartmentsModule,
    CategoriesModule,
    DomainsModule,
  ],
})
export class AppModule {}
