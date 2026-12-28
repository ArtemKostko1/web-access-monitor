import type { ExecutionContext } from '@nestjs/common';
import { ForbiddenException, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard as PassportAuthGuard } from '@nestjs/passport';
import type { RoleCode as Role } from '../../../generated/prisma/enums.js';
import type { UserDto } from '../../users/dto/user.dto.js';

/** Marks a route as available without a bearer token. */
export const Public = () => SetMetadata('public', true);
/** Restricts a route to the supplied roles. */
export const AllowPasswordChange = () =>
  SetMetadata('allowPasswordChange', true);
export const Roles = (...roles: Role[]) => SetMetadata('roles', roles);

@Injectable()
export class AuthGuard extends PassportAuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  override async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>('public', targets))
      return true;
    await super.canActivate(context);
    const request = context
      .switchToHttp()
      .getRequest<{ user: UserDto & { mustChangePassword: boolean } }>();
    if (
      request.user.mustChangePassword &&
      !this.reflector.getAllAndOverride<boolean>('allowPasswordChange', targets)
    )
      throw new ForbiddenException({
        statusCode: 403,
        code: 'PASSWORD_CHANGE_REQUIRED',
        message: 'Необходимо сменить пароль',
      });
    const roles = this.reflector.getAllAndOverride<Role[]>('roles', targets);
    if (roles && !roles.includes(request.user.role))
      throw new ForbiddenException();
    return true;
  }
}
