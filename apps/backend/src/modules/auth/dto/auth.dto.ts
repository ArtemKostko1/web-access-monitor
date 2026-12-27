import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';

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
