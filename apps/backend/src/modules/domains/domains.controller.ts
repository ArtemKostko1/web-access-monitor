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
  Query,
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
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { RoleCode as Role } from '../../generated/prisma/enums.js';
import { Roles } from '../auth/guards/auth.guard.js';
import {
  DomainDto,
  DomainListDto,
  DomainQueryDto,
  SaveDomainDto,
} from './dto/domain.dto.js';
import { DomainsService } from './domains.service.js';
@ApiTags('Домены')
@ApiBearerAuth('access-token')
@ApiUnauthorizedResponse()
@ApiForbiddenResponse()
@Roles(Role.ADMIN)
@Controller('domains')
export class DomainsController {
  constructor(private readonly domains: DomainsService) {}
  @Get()
  @Roles(Role.ADMIN, Role.ANALYST)
  @ApiOperation({
    summary: 'Получить домены',
    description: 'Требуется ADMIN или ANALYST.',
  })
  @ApiOkResponse({ type: DomainListDto })
  @ApiBadRequestResponse()
  list(@Query() query: DomainQueryDto) {
    return this.domains.list(query);
  }
  @Post()
  @ApiOperation({ summary: 'Создать домен', description: 'Требуется ADMIN.' })
  @ApiCreatedResponse({ type: DomainDto })
  @ApiBadRequestResponse()
  @ApiConflictResponse({
    description: 'Домен уже существует; сообщение содержит категорию',
  })
  create(@Body() dto: SaveDomainDto) {
    return this.domains.save(dto);
  }
  @Patch(':id')
  @ApiOperation({ summary: 'Изменить домен', description: 'Требуется ADMIN.' })
  @ApiOkResponse({ type: DomainDto })
  @ApiBadRequestResponse()
  @ApiNotFoundResponse()
  @ApiConflictResponse()
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: SaveDomainDto) {
    this.validateId(id);
    return this.domains.save(dto, id);
  }
  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Удалить домен',
    description: 'Требуется ADMIN. Удаление мягкое.',
  })
  @ApiNoContentResponse()
  @ApiBadRequestResponse()
  @ApiNotFoundResponse()
  remove(@Param('id', ParseIntPipe) id: number) {
    this.validateId(id);
    return this.domains.remove(id);
  }
  private validateId(id: number) {
    if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647)
      throw new BadRequestException('Недопустимый идентификатор домена');
  }
}
