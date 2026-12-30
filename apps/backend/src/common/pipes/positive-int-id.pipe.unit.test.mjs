import 'reflect-metadata';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BadRequestException } from '@nestjs/common';
import { PositiveIntIdPipe } from '../../../dist/common/pipes/positive-int-id.pipe.js';

describe('PositiveIntIdPipe', () => {
  it('accepts integers from 1 to the PostgreSQL int4 maximum', () => {
    const pipe = new PositiveIntIdPipe();
    assert.equal(pipe.transform(1), 1);
    assert.equal(pipe.transform(2147483647), 2147483647);
  });

  it('rejects zero, negative, fractional and out-of-range values with 400', () => {
    const pipe = new PositiveIntIdPipe();
    for (const value of [0, -1, 1.5, 2147483648, NaN, Infinity]) {
      assert.throws(() => pipe.transform(value), BadRequestException);
    }
  });
});
