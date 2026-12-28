export interface LoginCredentials {
  username: string;
  password: string;
}
export interface AccessTokenResponse {
  accessToken: string;
  mustChangePassword: boolean;
}
