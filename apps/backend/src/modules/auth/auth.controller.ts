import {
  Body,
  Controller,
  ForbiddenException,
  Headers,
  Get,
  HttpCode,
  Post,
  Res,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiHeader,
  ApiCookieAuth,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  LoginDto,
  AccessTokenDto,
  ChangePasswordDto,
  CurrentAccountDto,
} from './dto/auth.dto.js';
import { Public, AllowPasswordChange } from './guards/auth.guard.js';
import { AuthService } from './auth.service.js';

type CookieOptions = {
  httpOnly: boolean;
  secure: boolean;
  sameSite: 'strict';
  path: string;
  maxAge?: number;
};
type CookieResponse = {
  cookie(name: string, value: string, options: CookieOptions): void;
  clearCookie(name: string, options: CookieOptions): void;
};

@ApiTags('Авторизация')
@ApiHeader({
  name: 'x-requested-with',
  required: true,
  description: 'Защита от CSRF; значение: XMLHttpRequest',
})
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /** Returns the authenticated account's identifier and current role. */
  @Get('me')
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Получить идентификатор и роль текущей учётной записи',
  })
  @ApiOkResponse({ type: CurrentAccountDto })
  @ApiUnauthorizedResponse()
  @ApiForbiddenResponse()
  currentAccount(
    @Req() request: { user: { id: number; role: CurrentAccountDto['role'] } },
  ): CurrentAccountDto {
    return { id: request.user.id, role: request.user.role };
  }

  /** Authenticates credentials and returns an access token while setting a refresh cookie. */
  @Public()
  @Post('login')
  @HttpCode(200)
  @ApiOperation({ summary: 'Вход по имени пользователя и паролю' })
  @ApiOkResponse({
    type: AccessTokenDto,
    description: 'Refresh token устанавливается в HttpOnly cookie.',
    headers: { 'Set-Cookie': { schema: { type: 'string' } } },
  })
  @ApiBadRequestResponse()
  @ApiUnauthorizedResponse()
  @ApiForbiddenResponse({
    description:
      'Учётная запись заблокирована после проверки учётных данных либо отсутствует заголовок защиты от CSRF.',
    schema: {
      anyOf: [
        {
          type: 'object',
          required: ['statusCode', 'code', 'message'],
          properties: {
            statusCode: { type: 'integer', example: 403 },
            code: { type: 'string', example: 'ACCOUNT_BLOCKED' },
            message: {
              type: 'string',
              example: 'Учётная запись заблокирована',
            },
          },
        },
        {
          type: 'object',
          required: ['statusCode', 'message'],
          properties: {
            statusCode: { type: 'integer', example: 403 },
            message: { type: 'string', example: 'Forbidden' },
          },
        },
      ],
    },
  })
  async login(
    @Body() dto: LoginDto,
    @Headers() headers: Record<string, string | undefined>,
    @Res({ passthrough: true }) response: CookieResponse,
  ) {
    this.checkCsrf(headers['x-requested-with']);
    return this.setCookie(response, await this.auth.login(dto));
  }

  /** Rotates a valid refresh cookie and returns its new access token. */
  @Public()
  @Post('refresh')
  @ApiCookieAuth('refresh-cookie')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Обновить пару токенов',
    description: 'Предыдущий refresh token становится недействительным.',
  })
  @ApiOkResponse({
    type: AccessTokenDto,
    description: 'Обновлённый refresh token устанавливается в HttpOnly cookie.',
    headers: { 'Set-Cookie': { schema: { type: 'string' } } },
  })
  @ApiForbiddenResponse({
    description: 'Отсутствует заголовок защиты от CSRF.',
  })
  @ApiUnauthorizedResponse()
  async refresh(
    @Headers() headers: Record<string, string | undefined>,
    @Res({ passthrough: true }) response: CookieResponse,
  ) {
    this.checkCsrf(headers['x-requested-with']);
    return this.setCookie(
      response,
      await this.auth.refresh(this.refreshToken(headers.cookie)),
    );
  }

  /** Confirms recent user activity and rotates the current refresh cookie. */
  @Public()
  @Post('activity')
  @ApiCookieAuth('refresh-cookie')
  @HttpCode(200)
  @ApiOperation({ summary: 'Подтвердить активность пользователя' })
  @ApiOkResponse({
    type: AccessTokenDto,
    description: 'Обновлённый refresh token устанавливается в HttpOnly cookie.',
  })
  @ApiUnauthorizedResponse({
    description:
      'Сессия недействительна или истекла из-за неактивности (код SESSION_INACTIVE).',
  })
  @ApiForbiddenResponse({
    description: 'Отсутствует заголовок защиты от CSRF.',
  })
  async activity(
    @Headers() headers: Record<string, string | undefined>,
    @Res({ passthrough: true }) response: CookieResponse,
  ) {
    this.checkCsrf(headers['x-requested-with']);
    const token = this.refreshToken(headers.cookie);
    return this.setCookie(response, await this.auth.refresh(token, true));
  }

  /** Revokes the refresh session and clears its cookie. */
  @Public()
  @Post('logout')
  @ApiCookieAuth('refresh-cookie')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Отозвать refresh token',
    description: 'Access token этой сессии перестаёт предоставлять доступ.',
  })
  @ApiNoContentResponse()
  @ApiForbiddenResponse({
    description: 'Отсутствует заголовок защиты от CSRF.',
  })
  @ApiUnauthorizedResponse()
  async logout(
    @Headers() headers: Record<string, string | undefined>,
    @Res({ passthrough: true }) response: CookieResponse,
  ) {
    this.checkCsrf(headers['x-requested-with']);
    await this.auth.logout(this.refreshToken(headers.cookie));
    response.clearCookie('refreshToken', this.cookieOptions());
  }

  @AllowPasswordChange()
  @Post('change-password')
  @HttpCode(204)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Заменить временный пароль и завершить все сессии' })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({
    description:
      'Некорректный пароль или пароль совпадает с текущим (код PASSWORD_UNCHANGED).',
  })
  @ApiUnauthorizedResponse()
  @ApiForbiddenResponse()
  async changePassword(
    @Body() dto: ChangePasswordDto,
    @Headers() headers: Record<string, string | undefined>,
    @Req() request: { user: { id: number; sessionId: string } },
    @Res({ passthrough: true }) response: CookieResponse,
  ) {
    this.checkCsrf(headers['x-requested-with']);
    await this.auth.changePassword(
      request.user.id,
      request.user.sessionId,
      dto.password,
    );
    response.clearCookie('refreshToken', this.cookieOptions());
  }

  private checkCsrf(value: string | undefined) {
    if (value !== 'XMLHttpRequest') throw new ForbiddenException();
  }

  private refreshToken(cookie: string | undefined): string {
    const token = cookie
      ?.split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith('refreshToken='))
      ?.slice('refreshToken='.length);
    if (!token || token.length > 4096) throw new UnauthorizedException();
    return token;
  }

  private cookieOptions() {
    return {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict' as const,
      path: '/api/auth',
    };
  }

  private setCookie(
    response: CookieResponse,
    tokens: {
      accessToken: string;
      refreshToken: string;
      mustChangePassword: boolean;
    },
  ) {
    response.cookie('refreshToken', tokens.refreshToken, {
      ...this.cookieOptions(),
      maxAge: 400 * 24 * 60 * 60 * 1000,
    });
    return {
      accessToken: tokens.accessToken,
      mustChangePassword: tokens.mustChangePassword,
    };
  }
}
