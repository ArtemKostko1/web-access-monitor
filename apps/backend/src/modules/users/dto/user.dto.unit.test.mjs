import 'reflect-metadata';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ValidationPipe } from '@nestjs/common';
import { CreateUserDto } from '../../../../dist/modules/users/dto/user.dto.js';

const pipe = new ValidationPipe({ transform: true });
const validate = (password) =>
  pipe.transform(
    { username: 'account', password, role: 'ANALYST', departmentId: 1 },
    { type: 'body', metatype: CreateUserDto },
  );

describe('account creation password policy', () => {
  it('accepts 8 through 72 Latin letters and digits', async () => {
    for (const password of ['aB012345', 'A'.repeat(72), '12345678']) {
      assert.equal((await validate(password)).password, password);
    }
  });

  it('rejects invalid lengths, whitespace, Cyrillic and special characters with the rule', async () => {
    for (const password of [
      '',
      'a'.repeat(7),
      'a'.repeat(73),
      'pass word',
      'пароль123',
      'password!',
      'password\n',
    ]) {
      await assert.rejects(
        validate(password),
        (error) => {
          assert.ok(
            error
              .getResponse()
              .message.some(
                (message) =>
                  message.includes('от 8 до 72') && message.includes('латин'),
              ),
          );
          return true;
        },
        JSON.stringify(password),
      );
    }
  });
});
