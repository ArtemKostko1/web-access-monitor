import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { jwtSecret } from '../../../common/config/environment.js';
import { AuthService } from '../auth.service.js';

import type { AccessTokenPayload } from '../types/token-payload.js';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(private readonly auth: AuthService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: jwtSecret(),
      algorithms: ['HS256'],
      ignoreExpiration: false,
    });
  }

  async validate(payload: AccessTokenPayload) {
    if (
      payload.type !== 'access' ||
      typeof payload.sid !== 'string' ||
      typeof payload.sub !== 'string' ||
      !/^[1-9]\d{0,9}$/.test(payload.sub) ||
      Number(payload.sub) > 2147483647
    ) {
      throw new UnauthorizedException();
    }
    return this.auth.findActiveUser(Number(payload.sub), payload.sid);
  }
}
