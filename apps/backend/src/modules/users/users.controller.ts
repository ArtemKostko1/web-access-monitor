import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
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
import {
  CreateUserDto,
  SetBlockedDto,
  UpdateUserDto,
  UserDto,
} from './dto/user.dto.js';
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
    description:
      'Требуется роль ADMIN или ANALYST. Строка текущего сотрудника выводится первой на каждой странице, если подходит под фильтры.',
  })
  @Roles(Role.ADMIN, Role.ANALYST)
  @ApiOkResponse({ type: UsersPageDto })
  @ApiBadRequestResponse()
  list(
    @Query() query: ListUsersQuery,
    @Req() request: { user: { id: number } },
  ) {
    return this.users.listUsers(query, request.user.id);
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

  @Patch(':id')
  @ApiParam({
    name: 'id',
    schema: { type: 'integer', minimum: 1, maximum: 2147483647 },
  })
  @ApiOperation({
    summary: 'Изменить сотрудника',
    description:
      'Требуется роль ADMIN. Изменение подразделения сохраняется как перевод сотрудника. Логин не изменяется.',
  })
  @ApiOkResponse({ type: UserDto })
  @ApiBadRequestResponse({
    description: 'Некорректные данные или подразделение не найдено',
  })
  @ApiNotFoundResponse({ description: 'Сотрудник не найден' })
  @ApiConflictResponse({
    description: 'Нельзя понизить роль последнего активного администратора',
  })
  /** Updates an employee's full name, department and role; actorId comes from the authenticated admin. */
  update(
    @Param('id', ParseIntPipe, UserIdPipe) id: number,
    @Body() dto: UpdateUserDto,
    @Req() request: { user: { id: number } },
  ) {
    return this.users.updateUser(id, dto, request.user.id);
  }

  @Patch(':id/blocked')
  @ApiParam({
    name: 'id',
    schema: { type: 'integer', minimum: 1, maximum: 2147483647 },
  })
  @ApiOperation({
    summary: 'Заблокировать или разблокировать сотрудника',
    description:
      'Требуется роль ADMIN. Блокировка прекращает доступ учётной записи и отзывает её refresh-сессии. Самоблокировка и блокировка последнего активного администратора запрещены.',
  })
  @ApiOkResponse({ type: UserDto })
  @ApiBadRequestResponse()
  @ApiNotFoundResponse({ description: 'Сотрудник не найден' })
  @ApiConflictResponse({
    description:
      'Самоблокировка или блокировка последнего активного администратора запрещены',
  })
  setBlocked(
    @Param('id', ParseIntPipe, UserIdPipe) id: number,
    @Body() dto: SetBlockedDto,
    @Req() request: { user: { id: number } },
  ) {
    return this.users.setBlocked(id, dto.blocked, request.user.id);
  }
}
