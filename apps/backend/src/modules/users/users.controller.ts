import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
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
  ApiNoContentResponse,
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

  /** Lists active employees for ADMIN or ANALYST, pinning the actor's own row first on every existing page when it matches the filters and pageSize >= 2. */
  @Get()
  @ApiOperation({
    summary: 'Получить список учётных записей',
    description:
      'Требуется роль ADMIN или ANALYST. При pageSize от 2 строка текущего сотрудника выводится первой на каждой существующей странице, если подходит под фильтры; при pageSize=1 применяется обычная сортировка и пагинация.',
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

  /** Updates an employee's full name, department and role for ADMIN; actorId comes from the authenticated admin. Rejects demoting the last active admin with 409. */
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
    description:
      'Нельзя удалить, заблокировать или понизить роль последнего активного администратора',
  })
  update(
    @Param('id', ParseIntPipe, UserIdPipe) id: number,
    @Body() dto: UpdateUserDto,
    @Req() request: { user: { id: number } },
  ) {
    return this.users.updateUser(id, dto, request.user.id);
  }

  /** Changes employee block state for ADMIN, revoking refresh sessions when blocking. Rejects self-block, last active admin block (409) and soft-deleted or missing targets (404). */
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
      'Нельзя заблокировать собственную учётную запись или нельзя удалить, заблокировать или понизить роль последнего активного администратора',
  })
  setBlocked(
    @Param('id', ParseIntPipe, UserIdPipe) id: number,
    @Body() dto: SetBlockedDto,
    @Req() request: { user: { id: number } },
  ) {
    return this.users.setBlocked(id, dto.blocked, request.user.id);
  }

  /** Soft-deletes an employee for ADMIN, revoking refresh sessions and preserving history and username. Rejects self-delete and removing the last active admin with 409. */
  @Delete(':id')
  @HttpCode(204)
  @ApiParam({
    name: 'id',
    schema: { type: 'integer', minimum: 1, maximum: 2147483647 },
  })
  @ApiOperation({
    summary: 'Удалить сотрудника',
    description:
      'Требуется роль ADMIN. Мягко удаляет сотрудника: исключает из списка действующих и прекращает доступ к системе с сохранением исторических и аналитических данных. Логин остаётся занятым. Самоудаление и удаление последнего активного администратора запрещены.',
  })
  @ApiNoContentResponse({ description: 'Сотрудник удалён' })
  @ApiBadRequestResponse({
    description: 'Некорректный идентификатор сотрудника',
  })
  @ApiNotFoundResponse({ description: 'Сотрудник не найден' })
  @ApiConflictResponse({
    description:
      'Нельзя удалить собственную учётную запись или нельзя удалить, заблокировать или понизить роль последнего активного администратора',
  })
  delete(
    @Param('id', ParseIntPipe, UserIdPipe) id: number,
    @Req() request: { user: { id: number } },
  ) {
    return this.users.deleteUser(id, request.user.id);
  }
}
