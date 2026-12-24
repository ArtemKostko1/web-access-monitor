import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsString, Length, Matches } from 'class-validator';
import { RoleCode as Role } from '../../generated/prisma/enums.js';

export class LoginDto {
  @ApiProperty({ example: 'ArtemKV', minLength: 1, maxLength: 64 })
  @IsString()
  @Length(1, 64)
  username!: string;

  @ApiProperty({ writeOnly: true, minLength: 1, maxLength: 72 })
  @IsString()
  @Length(1, 72)
  password!: string;
}

export class RefreshDto {
  @ApiProperty({ writeOnly: true, minLength: 1, maxLength: 4096 })
  @IsString()
  @Length(1, 4096)
  refreshToken!: string;
}

export class TokenPairDto {
  @ApiProperty()
  accessToken!: string;

  @ApiProperty()
  refreshToken!: string;
}

export class CreateUserDto {
  @ApiProperty({ example: 'employee01', pattern: '^[a-zA-Z0-9._-]{3,64}$' })
  @IsString()
  @Matches(/^[a-zA-Z0-9._-]{3,64}$/)
  username!: string;

  @ApiProperty({
    writeOnly: true,
    minLength: 8,
    maxLength: 72,
    description: 'Не более 72 байт UTF-8',
  })
  @IsString()
  @Length(8, 72)
  password!: string;

  @ApiProperty({ enum: Role, enumName: 'Role' })
  @IsEnum(Role)
  role!: Role;
}

export class UserDto {
  @ApiProperty({ type: 'integer', minimum: 1 })
  id!: number;

  @ApiProperty()
  username!: string;

  @ApiProperty({ enum: Role, enumName: 'Role' })
  role!: Role;

  @ApiProperty()
  blocked!: boolean;
}

export class SetBlockedDto {
  @ApiProperty()
  @IsBoolean()
  blocked!: boolean;
}
