import { BadRequestException, Injectable } from '@nestjs/common';
import type { PipeTransform } from '@nestjs/common';

@Injectable()
export class UserIdPipe implements PipeTransform<number, number> {
  /** Rejects IDs outside the range supported by the database. */
  transform(value: number): number {
    if (!Number.isSafeInteger(value) || value < 1 || value > 2147483647) {
      throw new BadRequestException('Недопустимый идентификатор пользователя');
    }
    return value;
  }
}
