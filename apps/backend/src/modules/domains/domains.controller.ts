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
  /** Returns a page of domains to administrators and analysts. */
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
  /** Creates a domain for an administrator, defaulting to the system category. */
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
  /** Replaces an active domain name and category for an administrator. */
  @Patch(':id')
  @ApiOperation({ summary: 'Изменить домен', description: 'Требуется ADMIN.' })
  @ApiParam({
    name: 'id',
    schema: { type: 'integer', minimum: 1, maximum: 2147483647 },
  })
  @ApiOkResponse({ type: DomainDto })
  @ApiBadRequestResponse()
  @ApiNotFoundResponse()
  @ApiConflictResponse()
  update(
    @Param('id', ParseIntPipe, PositiveIntIdPipe) id: number,
    @Body() dto: SaveDomainDto,
  ) {
    return this.domains.save(dto, id);
  }
  /** Soft-deletes an active domain for an administrator. */
  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Удалить домен',
    description: 'Требуется ADMIN. Удаление мягкое.',
  })
  @ApiParam({
    name: 'id',
    schema: { type: 'integer', minimum: 1, maximum: 2147483647 },
  })
  @ApiNoContentResponse()
  @ApiBadRequestResponse()
  @ApiNotFoundResponse()
  remove(@Param('id', ParseIntPipe, PositiveIntIdPipe) id: number) {
    return this.domains.remove(id);
  }
}
