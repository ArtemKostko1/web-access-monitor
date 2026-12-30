import { ApiProperty } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsString,
  Matches,
  Max,
  MaxLength,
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
    example: 'Иван Иванов',
    pattern: '^(?![\\s\\S]*[\\r\\n\\u0085\\u2028\\u2029])',
    maxLength: 150,
  })
  @IsString()
  @MaxLength(150, { message: 'ФИО не должно превышать 150 символов' })
  @Matches(/\S/, { message: 'ФИО обязательно' })
  @Matches(/^(?![\s\S]*[\r\n\u0085\u2028\u2029])/, {
    message: 'ФИО должно быть одной строкой',
  })
  fullName!: string;

  @ApiProperty({ enum: Role, enumName: 'Role' })
  @IsEnum(Role)
  role!: Role;
}

export class UpdateUserDto {
  @ApiProperty({
    example: 'Иван Иванов',
    pattern: '^(?![\\s\\S]*[\\r\\n\\u0085\\u2028\\u2029])',
    maxLength: 150,
  })
  @IsString()
  @MaxLength(150, { message: 'ФИО не должно превышать 150 символов' })
  @Matches(/\S/, { message: 'ФИО обязательно' })
  @Matches(/^(?![\s\S]*[\r\n\u0085\u2028\u2029])/, {
    message: 'ФИО должно быть одной строкой',
  })
  fullName!: string;

  @ApiProperty({ type: 'integer', minimum: 1, maximum: 2147483647 })
  @IsInt()
  @Min(1)
  @Max(2147483647)
  departmentId!: number;

  @ApiProperty({ enum: Role, enumName: 'Role' })
  @IsEnum(Role)
  role!: Role;
}

export class UserDto {
  @ApiProperty({ type: 'integer', minimum: 1 })
  id!: number;

  @ApiProperty()
  fullName!: string;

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
