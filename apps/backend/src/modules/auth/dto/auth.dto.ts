import { ApiProperty } from '@nestjs/swagger';
import { RoleCode } from '../../../generated/prisma/enums.js';
import { IsString, Length, Matches } from 'class-validator';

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

export class AccessTokenDto {
  @ApiProperty()
  accessToken!: string;

  @ApiProperty()
  mustChangePassword!: boolean;
}

export class ChangePasswordDto {
  @ApiProperty({
    writeOnly: true,
    minLength: 8,
    maxLength: 72,
    pattern: '^[A-Za-z0-9]{8,72}$',
  })
  @IsString()
  @Matches(/^[A-Za-z0-9]{8,72}$/)
  password!: string;
}

export class CurrentAccountDto {
  @ApiProperty({ type: 'integer', minimum: 1 })
  id!: number;

  @ApiProperty({ enum: RoleCode, enumName: 'Role' })
  role!: RoleCode;
}
