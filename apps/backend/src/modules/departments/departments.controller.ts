import { Controller, Get } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { RoleCode as Role } from '../../generated/prisma/enums.js';
import { Roles } from '../auth/guards/auth.guard.js';
import { DatabaseService } from '../prisma/database.service.js';

class DepartmentDto {
  @ApiProperty({ type: 'integer', minimum: 1 })
  id!: number;

  @ApiProperty()
  name!: string;
}

@ApiTags('Подразделения')
@ApiBearerAuth('access-token')
@ApiUnauthorizedResponse()
@ApiForbiddenResponse()
@Roles(Role.ADMIN)
@Controller('departments')
export class DepartmentsController {
  constructor(private readonly db: DatabaseService) {}

  @Get()
  @ApiOperation({
    summary: 'Получить список подразделений',
    description: 'Требуется роль ADMIN.',
  })
  @ApiOkResponse({ type: DepartmentDto, isArray: true })
  list() {
    return this.db.department.findMany({
      select: { id: true, name: true },
      orderBy: { id: 'asc' },
    });
  }
}
