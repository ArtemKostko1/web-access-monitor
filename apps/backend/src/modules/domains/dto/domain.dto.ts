import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { CategoryDto } from '../../categories/dto/category.dto.js';
export class DomainDto {
  @ApiProperty({ type: 'integer' }) id!: number;
  @ApiProperty() name!: string;
  @ApiProperty({ type: CategoryDto }) category!: CategoryDto;
}
export class DomainListDto {
  @ApiProperty({ type: [DomainDto] }) items!: DomainDto[];
  @ApiProperty({ type: 'integer' }) total!: number;
}
export class SaveDomainDto {
  @ApiProperty({ description: 'Домен или URL HTTP/HTTPS' })
  @IsString()
  name!: string;
  @ApiPropertyOptional({ type: 'integer', minimum: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(2147483647)
  categoryId?: number;
}
export class DomainQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() search?: string;
  @ApiPropertyOptional({ type: 'integer', minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2147483647)
  categoryId?: number;
  @ApiPropertyOptional({ enum: ['name', 'category', 'id'], default: 'name' })
  @IsOptional()
  @IsIn(['name', 'category', 'id'])
  sort?: 'name' | 'category' | 'id';
  @ApiPropertyOptional({ enum: ['asc', 'desc'], default: 'asc' })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  direction?: 'asc' | 'desc';
  @ApiPropertyOptional({ type: 'integer', minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2147483647)
  page?: number;
  @ApiPropertyOptional({ enum: [10, 15, 25, 50], default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsIn([10, 15, 25, 50])
  limit?: number;
}
