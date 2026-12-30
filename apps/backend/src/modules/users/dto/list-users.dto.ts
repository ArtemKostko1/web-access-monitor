import { Type, Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { RoleCode } from '../../../generated/prisma/enums.js';
import { UserDto } from './user.dto.js';

export class ListUsersQuery {
  @ApiPropertyOptional({ type: 'integer', default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;
  @ApiPropertyOptional({
    type: 'integer',
    default: 20,
    minimum: 1,
    maximum: 100,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize = 20;
  @ApiPropertyOptional() @IsOptional() @IsString() fullName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() username?: string;
  @ApiPropertyOptional({
    description: 'Точное совпадение логина с учётом регистра',
  })
  @IsOptional()
  @IsString()
  usernameExact?: string;
  @ApiPropertyOptional({ minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  departmentId?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  department?: string;
  @ApiPropertyOptional({ enum: RoleCode, enumName: 'Role' })
  @IsOptional()
  @IsEnum(RoleCode)
  role?: RoleCode;
  @ApiPropertyOptional({ type: Boolean })
  @IsOptional()
  @Transform(({ value }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  blocked?: boolean;
  @ApiPropertyOptional({
    enum: ['fullName', 'username', 'department', 'role', 'createdAt'],
  })
  @IsOptional()
  @IsIn(['fullName', 'username', 'department', 'role', 'createdAt'])
  sortBy?: 'fullName' | 'username' | 'department' | 'role' | 'createdAt';
  @ApiPropertyOptional({ enum: ['asc', 'desc'], default: 'asc' })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  order: 'asc' | 'desc' = 'asc';
}
export class ListedUserDto extends UserDto {
  @ApiProperty({ type: 'integer' }) departmentId!: number;
  @ApiProperty() department!: string;
  @ApiProperty() roleTitle!: string;
  @ApiProperty({ format: 'date-time' }) createdAt!: Date;
}
export class UsersPageDto {
  @ApiProperty({ type: [ListedUserDto] }) items!: ListedUserDto[];
  @ApiProperty() total!: number;
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
  @ApiProperty({ type: 'integer', minimum: 1 }) pages!: number;
}
