import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
} from 'class-validator';

export class CategoryDto {
  @ApiProperty({ type: 'integer', minimum: 1 }) id!: number;
  @ApiProperty() name!: string;
  @ApiProperty() isSystem!: boolean;
}
export class CategoryNameDto {
  @ApiProperty({
    example: 'Новости',
    description: 'Непустое название в одну строку',
  })
  @IsString()
  @Matches(/\S/)
  @Matches(/^(?![\s\S]*[\r\n\u0085\u2028\u2029])/)
  name!: string;
}

export class DeleteCategoryDto {
  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    maximum: 2147483647,
    description: 'При отсутствии используется системная категория',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(2147483647)
  replacementCategoryId?: number;
}
