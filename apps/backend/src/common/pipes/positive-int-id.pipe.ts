import { BadRequestException, Injectable } from '@nestjs/common';
import type { PipeTransform } from '@nestjs/common';

@Injectable()
export class PositiveIntIdPipe implements PipeTransform<number, number> {
  /** Validates a database identifier in the range 1..2147483647 and returns it unchanged. */
  transform(value: number): number {
    if (!Number.isSafeInteger(value) || value < 1 || value > 2147483647) {
      throw new BadRequestException('Недопустимый идентификатор');
    }
    return value;
  }
}
