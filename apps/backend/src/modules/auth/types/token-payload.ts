export interface TokenIdentity {
  sub: string;
  type: 'access' | 'refresh';
  jti?: string;
}

export interface AccessTokenPayload {
  sub: string;
  type: string;
  sid?: string;
}
