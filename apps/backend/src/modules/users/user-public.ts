import type { UserDto } from './dto/user.dto.js';

export const publicUser = {
  id: true,
  fullName: true,
  username: true,
  role: { select: { code: true } },
  blocked: true,
} as const;

export function toUserDto(user: {
  id: number;
  fullName: string;
  username: string;
  role: { code: UserDto['role'] };
  blocked: boolean;
}): UserDto {
  return {
    id: user.id,
    fullName: user.fullName,
    username: user.username,
    role: user.role.code,
    blocked: user.blocked,
  };
}
