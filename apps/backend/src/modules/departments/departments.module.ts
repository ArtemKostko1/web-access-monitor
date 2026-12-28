import { Module } from '@nestjs/common';
import { DatabaseModule } from '../prisma/database.module.js';
import { DepartmentsController } from './departments.controller.js';

@Module({ imports: [DatabaseModule], controllers: [DepartmentsController] })
export class DepartmentsModule {}
