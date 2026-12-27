import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { LoginDto, RefreshDto, TokenPairDto } from './dto/auth.dto.js';
import { Public } from './guards/auth.guard.js';
import { AuthService } from './auth.service.js';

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
