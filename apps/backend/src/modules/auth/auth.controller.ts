import {
  Body,
  Controller,
  Get,
  HttpCode,
  Patch,
  Post,
  Param,
  ParseIntPipe,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiParam,
  ApiOkResponse,
  ApiCreatedResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { RoleCode as Role } from '../../generated/prisma/enums.js';
import {
  CreateUserDto,
  LoginDto,
  RefreshDto,
  SetBlockedDto,
  TokenPairDto,
  UserDto,
} from './auth.dto.js';
import { Public, Roles } from './auth.guard.js';
import { AuthService } from './auth.service.js';
import { UserIdPipe } from './user-id.pipe.js';

@ApiTags('Авторизация')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  @ApiOperation({ summary: 'Вход по имени пользователя и паролю' })
  @ApiOkResponse({ type: TokenPairDto })
  @ApiBadRequestResponse()
  @ApiUnauthorizedResponse()
  @ApiForbiddenResponse({
    description: 'Учётная запись заблокирована после проверки учётных данных.',
    schema: {
      type: 'object',
      required: ['statusCode', 'code', 'message'],
      properties: {
        statusCode: { type: 'integer', example: 403 },
        code: { type: 'string', example: 'ACCOUNT_BLOCKED' },
        message: { type: 'string', example: 'Учётная запись заблокирована' },
      },
    },
  })
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto);
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Обновить пару токенов',
    description: 'Предыдущий refresh token становится недействительным.',
  })
  @ApiOkResponse({ type: TokenPairDto })
  @ApiBadRequestResponse()
  @ApiUnauthorizedResponse()
  refresh(@Body() dto: RefreshDto) {
    return this.auth.refresh(dto.refreshToken);
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Отозвать refresh token',
    description: 'Выданный access token действует до истечения срока.',
  })
  @ApiNoContentResponse()
  @ApiBadRequestResponse()
  @ApiUnauthorizedResponse()
  logout(@Body() dto: RefreshDto) {
    return this.auth.logout(dto.refreshToken);
  }
}

@ApiTags('Пользователи')
@ApiBearerAuth('access-token')
@ApiUnauthorizedResponse()
@ApiForbiddenResponse()
@Roles(Role.ADMIN)
@Controller('users')
export class UsersController {
  constructor(private readonly auth: AuthService) {}

  @Get()
  @ApiOperation({
    summary: 'Получить список учётных записей',
    description: 'Требуется роль ADMIN.',
  })
  @ApiOkResponse({ type: UserDto, isArray: true })
  list() {
    return this.auth.listUsers();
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
    return this.auth.createUser(dto);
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
    return this.auth.setBlocked(id, dto.blocked);
  }
}
