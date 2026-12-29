import {
  BadRequestException,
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
import { RoleCode as Role } from '../../generated/prisma/enums.js';
import { Roles } from '../auth/guards/auth.guard.js';
import {
  DepartmentDto,
  DepartmentNameDto,
  DepartmentEmployeeDto,
  DeleteDepartmentDto,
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
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: DepartmentNameDto,
  ) {
    this.validateId(id);
    return this.departments.update(id, dto.name);
  }

  @Get(':id/employees')
  @ApiOperation({
    summary: 'Получить действующих сотрудников подразделения',
    description: 'Требуется роль ADMIN.',
  })
  @ApiOkResponse({ type: DepartmentEmployeeDto, isArray: true })
  @ApiNotFoundResponse()
  employees(@Param('id', ParseIntPipe) id: number) {
    this.validateId(id);
    return this.departments.employees(id);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Удалить подразделение с переводом сотрудников',
    description: 'Требуется роль ADMIN.',
  })
  @ApiParam({
    name: 'id',
    schema: { type: 'integer', minimum: 1, maximum: 2147483647 },
  })
  @ApiNoContentResponse()
  @ApiBadRequestResponse()
  @ApiNotFoundResponse()
  @ApiConflictResponse({
    description:
      'Состав подразделения изменился или целевое подразделение недоступно',
  })
  delete(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: DeleteDepartmentDto,
    @Req() request: { user: { id: number } },
  ) {
    this.validateId(id);
    return this.departments.delete(id, dto?.transfers ?? [], request.user.id);
  }

  private validateId(id: number) {
    if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647)
      throw new BadRequestException('Недопустимый идентификатор подразделения');
  }
}
