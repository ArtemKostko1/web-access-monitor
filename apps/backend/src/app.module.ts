import { Module } from '@nestjs/common';
import { UsersModule } from './modules/users/users.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { DatabaseModule } from './modules/prisma/database.module.js';

@Module({ imports: [DatabaseModule, AuthModule, UsersModule] })
export class AppModule {}
