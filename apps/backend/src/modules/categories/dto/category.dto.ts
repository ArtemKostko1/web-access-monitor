import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches } from 'class-validator';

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
