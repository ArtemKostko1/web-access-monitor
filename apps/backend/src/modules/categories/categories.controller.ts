import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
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
import { Roles } from '../auth/guards/auth.guard.js';
import { CategoryDto, CategoryNameDto } from './dto/category.dto.js';
import { CategoriesService } from './categories.service.js';

@ApiTags('Категории ресурсов')
@ApiBearerAuth('access-token')
@ApiUnauthorizedResponse()
@ApiForbiddenResponse()
@Roles(Role.ADMIN)
@Controller('categories')
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}
  @Get()
  @Roles(Role.ADMIN, Role.ANALYST)
  @ApiOperation({
    summary: 'Получить действующие категории',
    description: 'Требуется роль ADMIN или ANALYST.',
  })
  @ApiOkResponse({ type: CategoryDto, isArray: true })
  list() {
    return this.categories.list();
  }
  @Post()
  @ApiOperation({
    summary: 'Создать категорию',
    description: 'Требуется роль ADMIN.',
  })
  @ApiCreatedResponse({ type: CategoryDto })
  @ApiBadRequestResponse()
  @ApiConflictResponse({
    description: 'Категория с таким названием уже существует',
  })
  create(@Body() dto: CategoryNameDto) {
    return this.categories.create(dto.name);
  }
  @Patch(':id')
  @ApiOperation({
    summary: 'Переименовать категорию',
    description:
      'Требуется роль ADMIN. Системную категорию переименовать нельзя.',
  })
  @ApiParam({
    name: 'id',
    schema: { type: 'integer', minimum: 1, maximum: 2147483647 },
  })
  @ApiOkResponse({ type: CategoryDto })
  @ApiBadRequestResponse()
  @ApiNotFoundResponse()
  @ApiConflictResponse({
    description: 'Дубликат названия или системная категория',
  })
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: CategoryNameDto) {
    if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647)
      throw new BadRequestException('Недопустимый идентификатор категории');
    return this.categories.update(id, dto.name);
  }
}
