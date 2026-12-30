import type { Role } from './role';

export interface LoginCredentials {
  username: string;
  password: string;
}
export interface AccessTokenResponse {
  accessToken: string;
  mustChangePassword: boolean;
}
export interface CurrentAccount {
  id: number;
  role: Role;
}
