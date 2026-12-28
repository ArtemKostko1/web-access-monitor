import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { RoleCode as Role } from '../../generated/prisma/enums.js';
import { CreateUserDto, SetBlockedDto, UserDto } from './dto/user.dto.js';
import { Roles } from '../auth/guards/auth.guard.js';
import { UserIdPipe } from '../auth/pipes/user-id.pipe.js';
import { ListUsersQuery, UsersPageDto } from './dto/list-users.dto.js';
import { UsersService } from './users.service.js';

@ApiTags('Пользователи')
@ApiBearerAuth('access-token')
@ApiUnauthorizedResponse()
@ApiForbiddenResponse()
@Roles(Role.ADMIN)
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @ApiOperation({
    summary: 'Получить список учётных записей',
    description: 'Требуется роль ADMIN или ANALYST.',
  })
  @Roles(Role.ADMIN, Role.ANALYST)
  @ApiOkResponse({ type: UsersPageDto })
  @ApiBadRequestResponse()
  list(@Query() query: ListUsersQuery) {
    return this.users.listUsers(query);
  }

  @Post()
  @ApiOperation({
    summary: 'Создать учётную запись',
    description: 'Требуется роль ADMIN.',
  })
  @ApiCreatedResponse({ type: UserDto })
  @ApiBadRequestResponse()
  @ApiConflictResponse()
  create(@Body() dto: CreateUserDto) {
    return this.users.createUser(dto);
  }

  @Patch(':id/blocked')
  @ApiParam({
    name: 'id',
    schema: { type: 'integer', minimum: 1, maximum: 2147483647 },
  })
  @ApiOperation({
    summary: 'Заблокировать или возобновить доступ',
    description:
      'Требуется роль ADMIN. Блокировка отзывает refresh token пользователя.',
  })
  @ApiOkResponse({ type: UserDto })
  @ApiBadRequestResponse()
  @ApiNotFoundResponse()
  setBlocked(
    @Param('id', ParseIntPipe, UserIdPipe) id: number,
    @Body() dto: SetBlockedDto,
  ) {
    return this.users.setBlocked(id, dto.blocked);
  }
}
