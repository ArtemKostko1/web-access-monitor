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
import { RoleCode } from '../../generated/prisma/enums.js';
import { Roles } from '../auth/guards/auth.guard.js';
import { UsersService } from './users.service.js';

class RoleDto {
  @ApiProperty({ enum: RoleCode, enumName: 'Role' }) code!: RoleCode;
  @ApiProperty() title!: string;
}
@ApiTags('Роли')
@ApiBearerAuth('access-token')
@ApiUnauthorizedResponse()
@ApiForbiddenResponse()
@Roles(RoleCode.ADMIN, RoleCode.ANALYST)
@Controller('roles')
export class RolesController {
  constructor(private readonly users: UsersService) {}
  /** Lists available roles and their display names. */
  @Get()
  @ApiOperation({
    summary: 'Получить список ролей',
    description: 'Требуется роль ADMIN или ANALYST.',
  })
  @ApiOkResponse({ type: RoleDto, isArray: true })
  list() {
    return this.users.listRoles();
  }
}
