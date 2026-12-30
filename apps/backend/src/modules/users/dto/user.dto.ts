import { ApiProperty, PickType } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsString,
  Matches,
  Max,
  Min,
  Validate,
  ValidatorConstraint,
  type ValidatorConstraintInterface,
} from 'class-validator';
import { RoleCode as Role } from '../../../generated/prisma/enums.js';

@ValidatorConstraint({ name: 'maxTrimmedFullNameLength', async: false })
class MaxTrimmedFullNameLengthConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    return typeof value === 'string' && value.trim().length <= 150;
  }

  defaultMessage(): string {
    return 'ФИО не должно превышать 150 символов';
  }
}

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
    description:
      'Обязательное ФИО в одну строку; не более 150 символов после обрезки пробелов по краям (сервер сохраняет значение без пробелов по краям)',
  })
  @IsString()
  @Validate(MaxTrimmedFullNameLengthConstraint)
  @Matches(/\S/, { message: 'ФИО обязательно' })
  @Matches(/^(?![\s\S]*[\r\n\u0085\u2028\u2029])/, {
    message: 'ФИО должно быть одной строкой',
  })
  fullName!: string;

  @ApiProperty({ enum: Role, enumName: 'Role' })
  @IsEnum(Role)
  role!: Role;
}

export class UpdateUserDto extends PickType(CreateUserDto, [
  'fullName',
  'departmentId',
  'role',
] as const) {}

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
