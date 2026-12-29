import { ApiProperty } from '@nestjs/swagger';
import {
  IsString,
  Matches,
  IsInt,
  Min,
  Max,
  IsArray,
  ValidateNested,
  IsOptional,
  ArrayMinSize,
  ArrayUnique,
} from 'class-validator';
import { Type } from 'class-transformer';

export class DepartmentDto {
  @ApiProperty({ type: 'integer', minimum: 1 })
  id!: number;

  @ApiProperty()
  name!: string;
}

export class DepartmentNameDto {
  @ApiProperty({
    example: 'Отдел маркетинга',
    description: 'Непустое название в одну строку',
  })
  @IsString()
  @Matches(/\S/)
  @Matches(/^(?![\s\S]*[\r\n\u0085\u2028\u2029])/)
  name!: string;
}

export class DepartmentEmployeeDto {
  @ApiProperty({ type: 'integer' }) id!: number;
  @ApiProperty() fullName!: string;
  @ApiProperty() username!: string;
  @ApiProperty() roleTitle!: string;
  @ApiProperty() blocked!: boolean;
}

export class TransferPersonDto {
  @ApiProperty({ type: 'integer', minimum: 1 }) id!: number;
  @ApiProperty() fullName!: string;
  @ApiProperty() username!: string;
}

export class DepartmentTransferHistoryDto {
  @ApiProperty({ type: 'integer', minimum: 1 }) id!: number;
  @ApiProperty({ type: TransferPersonDto }) employee!: TransferPersonDto;
  @ApiProperty({ type: DepartmentDto }) fromDepartment!: DepartmentDto;
  @ApiProperty({ type: DepartmentDto }) toDepartment!: DepartmentDto;
  @ApiProperty({ type: TransferPersonDto }) actor!: TransferPersonDto;
  @ApiProperty({ type: 'string', format: 'date-time' }) transferredAt!: Date;
}

export class DepartmentTransferDto {
  @ApiProperty({ type: 'integer', minimum: 1, maximum: 2147483647 })
  @IsInt()
  @Min(1)
  @Max(2147483647)
  employeeId!: number;
  @ApiProperty({ type: 'integer', minimum: 1, maximum: 2147483647 })
  @IsInt()
  @Min(1)
  @Max(2147483647)
  departmentId!: number;
}

export class DeleteDepartmentDto {
  @ApiProperty({ type: [DepartmentTransferDto], required: false })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DepartmentTransferDto)
  transfers!: DepartmentTransferDto[];
}

export class TransferDepartmentEmployeesDto {
  @ApiProperty({ type: [Number], minItems: 1, uniqueItems: true })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(2147483647, { each: true })
  employeeIds!: number[];

  @ApiProperty({ type: 'integer', minimum: 1, maximum: 2147483647 })
  @IsInt()
  @Min(1)
  @Max(2147483647)
  departmentId!: number;
}
