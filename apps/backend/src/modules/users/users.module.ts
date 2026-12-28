import { Module } from '@nestjs/common';
import { DatabaseModule } from '../prisma/database.module.js';
import { RolesController } from './roles.controller.js';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';

@Module({
  imports: [DatabaseModule],
  controllers: [UsersController, RolesController],
  providers: [UsersService],
})
export class UsersModule {}
