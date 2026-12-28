import { ApiProperty } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsString,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { RoleCode as Role } from '../../../generated/prisma/enums.js';

export class CreateUserDto {
  @ApiProperty({ type: 'integer', minimum: 1, maximum: 2147483647 })
  @IsInt()
  @Min(1)
  @Max(2147483647)
  departmentId!: number;

  @ApiProperty({ example: 'employee01', pattern: '^[a-zA-Z0-9._-]{3,64}$' })
  @IsString()
  @Matches(/^[a-zA-Z0-9._-]{3,64}$/)
  username!: string;

  @ApiProperty({
    writeOnly: true,
    minLength: 8,
    maxLength: 72,
    pattern: '^[a-zA-Z0-9]{8,72}$',
    description: 'От 8 до 72 символов: только латинские буквы и цифры.',
  })
  @IsString()
  @Matches(/^[a-zA-Z0-9]{8,72}$/, {
    message:
      'Пароль должен содержать от 8 до 72 символов: только латинские буквы и цифры',
  })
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
