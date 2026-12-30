import { Module } from '@nestjs/common';
import { DatabaseModule } from '../prisma/database.module.js';
import { DomainsController } from './domains.controller.js';
import { DomainsService } from './domains.service.js';
@Module({
  imports: [DatabaseModule],
  controllers: [DomainsController],
  providers: [DomainsService],
  exports: [DomainsService],
})
export class DomainsModule {}
