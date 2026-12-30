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
import { PositiveIntIdPipe } from '../../common/pipes/positive-int-id.pipe.js';
import { RoleCode as Role } from '../../generated/prisma/enums.js';
import { Roles } from '../auth/guards/auth.guard.js';
import {
  DepartmentDto,
  DepartmentNameDto,
  DepartmentEmployeeDto,
  TransferDepartmentEmployeesDto,
  DepartmentTransferHistoryDto,
} from './dto/department.dto.js';
import { DepartmentsService } from './departments.service.js';

@ApiTags('Подразделения')
@ApiBearerAuth('access-token')
@ApiUnauthorizedResponse()
@ApiForbiddenResponse()
@Roles(Role.ADMIN)
@Controller('departments')
export class DepartmentsController {
  constructor(private readonly departments: DepartmentsService) {}

  /** Lists active departments for administrators and analysts. */
  @Get()
  @Roles(Role.ADMIN, Role.ANALYST)
  @ApiOperation({
    summary: 'Получить список подразделений',
    description: 'Требуется роль ADMIN или ANALYST.',
  })
  @ApiOkResponse({ type: DepartmentDto, isArray: true })
  list() {
    return this.departments.list();
  }

  /** Creates a department for an administrator. */
  @Post()
  @ApiOperation({
    summary: 'Создать подразделение',
    description: 'Требуется роль ADMIN.',
  })
  @ApiCreatedResponse({ type: DepartmentDto })
  @ApiConflictResponse({
    description: 'Подразделение с таким названием уже существует',
  })
  @ApiBadRequestResponse()
  create(@Body() dto: DepartmentNameDto) {
    return this.departments.create(dto.name);
  }

  /** Renames an active department for an administrator. */
  @Patch(':id')
  @ApiOperation({
    summary: 'Изменить название подразделения',
    description: 'Требуется роль ADMIN.',
  })
  @ApiParam({
    name: 'id',
    schema: { type: 'integer', minimum: 1, maximum: 2147483647 },
  })
  @ApiOkResponse({ type: DepartmentDto })
  @ApiConflictResponse({
    description: 'Подразделение с таким названием уже существует',
  })
  @ApiBadRequestResponse()
  @ApiNotFoundResponse()
  update(
    @Param('id', ParseIntPipe, PositiveIntIdPipe) id: number,
    @Body() dto: DepartmentNameDto,
  ) {
    return this.departments.update(id, dto.name);
  }

  /** Lists active employees of a department, including blocked accounts. */
  @Get(':id/employees')
  @ApiOperation({
    summary: 'Получить действующих сотрудников подразделения',
    description: 'Требуется роль ADMIN.',
  })
  @ApiParam({
    name: 'id',
    schema: { type: 'integer', minimum: 1, maximum: 2147483647 },
  })
  @ApiOkResponse({ type: DepartmentEmployeeDto, isArray: true })
  @ApiBadRequestResponse()
  @ApiNotFoundResponse()
  employees(@Param('id', ParseIntPipe, PositiveIntIdPipe) id: number) {
    return this.departments.employees(id);
  }

  /** Returns department transfer history, including deleted entities. */
  @Get('transfers/history')
  @ApiOperation({
    summary: 'Получить историю переводов сотрудников',
    description:
      'Требуется роль ADMIN. Включает записи удалённых сотрудников и подразделений.',
  })
  @ApiOkResponse({ type: DepartmentTransferHistoryDto, isArray: true })
  transferHistory() {
    return this.departments.transferHistory();
  }

  /** Immediately transfers selected active employees and persists their history. */
  @Post(':id/transfers')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Перевести сотрудников в другое подразделение',
    description: 'Требуется роль ADMIN. Переводы сохраняются сразу.',
  })
  @ApiParam({
    name: 'id',
    schema: { type: 'integer', minimum: 1, maximum: 2147483647 },
  })
  @ApiNoContentResponse()
  @ApiBadRequestResponse()
  @ApiNotFoundResponse()
  @ApiConflictResponse({
    description: 'Состав или целевое подразделение изменились',
  })
  transfer(
    @Param('id', ParseIntPipe, PositiveIntIdPipe) id: number,
    @Body() dto: TransferDepartmentEmployeesDto,
    @Req() request: { user: { id: number } },
  ) {
    return this.departments.transfer(
      id,
      dto.employeeIds,
      dto.departmentId,
      request.user.id,
    );
  }

  /** Soft-deletes an empty department in a separate transaction without transferring employees. */
  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Удалить пустое подразделение',
    description:
      'Требуется роль ADMIN. Удаление пустого подразделения выполняется отдельной транзакцией без перевода сотрудников. Если в подразделении остались сотрудники, возвращается конфликт.',
  })
  @ApiParam({
    name: 'id',
    schema: { type: 'integer', minimum: 1, maximum: 2147483647 },
  })
  @ApiNoContentResponse()
  @ApiBadRequestResponse()
  @ApiNotFoundResponse()
  @ApiConflictResponse({
    description: 'В подразделении остались сотрудники или состав изменился',
  })
  delete(@Param('id', ParseIntPipe, PositiveIntIdPipe) id: number) {
    return this.departments.delete(id);
  }
}
