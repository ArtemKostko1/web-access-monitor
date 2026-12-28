import 'reflect-metadata';
import { before, after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { hashSync } from 'bcryptjs';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

const container = `wam-test-${randomBytes(8).toString('hex')}`;
const secret = 'integration-test-secret-at-least-32-characters';
let app;
let base;
let started = false;

function docker(args, options = {}) {
  return execFileSync('docker', args, { encoding: 'utf8', ...options });
}

async function request(
  path,
  { method = 'GET', body, token, cookie, csrf = true } = {},
) {
  const response = await fetch(base + path, {
    method,
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(cookie ? { cookie: cookie.split(';')[0] } : {}),
      ...(csrf ? { 'x-requested-with': 'XMLHttpRequest' } : {}),
    },
    body: body && JSON.stringify(body),
  });
  const text = await response.text();
  return {
    status: response.status,
    body: text && JSON.parse(text),
    cookie: response.headers.get('set-cookie'),
  };
}

async function login(username = 'admin', password = 'password123') {
  return request('/auth/login', {
    method: 'POST',
    body: { username, password },
  });
}

describe('authorization with PostgreSQL', { timeout: 120000 }, () => {
  before(async () => {
    docker(
      [
        'run',
        '--rm',
        '-d',
        '--name',
        container,
        '-p',
        '127.0.0.1::5432',
        '-e',
        'POSTGRES_PASSWORD=test_password',
        '-e',
        'POSTGRES_DB=auth_test',
        'postgres:17-bookworm',
      ],
      { stdio: 'pipe' },
    );
    started = true;
    for (let attempt = 0; ; attempt++) {
      try {
        docker(
          [
            'exec',
            container,
            'pg_isready',
            '-U',
            'postgres',
            '-d',
            'auth_test',
          ],
          { stdio: 'pipe' },
        );
        break;
      } catch (error) {
        if (attempt === 59) throw error;
        await delay(500);
      }
    }
    const port = docker(['port', container, '5432']).trim().split(':').at(-1);
    process.env.DATABASE_URL = `postgresql://postgres:test_password@127.0.0.1:${port}/auth_test`;
    process.env.JWT_SECRET = secret;
    for (let attempt = 0; ; attempt++) {
      try {
        execFileSync(
          process.execPath,
          [resolve('node_modules/prisma/build/index.js'), 'migrate', 'deploy'],
          {
            env: process.env,
            stdio: 'pipe',
          },
        );
        break;
      } catch (error) {
        if (attempt === 5) throw error;
        await delay(1000);
      }
    }
    const passwordHash = hashSync('password123', 4);
    const sql = `INSERT INTO "User" ("fullName", "username", "passwordHash", "roleId", "departmentId", "updatedAt")
      SELECT 'admin', 'admin', '${passwordHash}', "id", 1, now() FROM "Role" WHERE "code" = 'ADMIN';`;
    docker(
      [
        'exec',
        '-i',
        container,
        'psql',
        '-v',
        'ON_ERROR_STOP=1',
        '-U',
        'postgres',
        '-d',
        'auth_test',
      ],
      {
        input: sql,
        stdio: 'pipe',
      },
    );
    const { AppModule } = await import('../../dist/app.module.js');
    app = await NestFactory.create(AppModule, { logger: false });
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.listen(0, '127.0.0.1');
    base = `${await app.getUrl()}/api`;
  });

  after(async () => {
    try {
      await app?.close();
    } finally {
      if (started) docker(['rm', '-f', container], { stdio: 'pipe' });
    }
  });

  it('creates an account without accepting or exposing a password', async () => {
    const token = (await login()).body.accessToken;
    const result = await request('/users', {
      method: 'POST',
      token,
      body: {
        fullName: 'Иван Иванов',
        username: 'new-account',
        departmentId: 1,
        role: 'EMPLOYEE',
      },
    });
    assert.equal(result.status, 201);
    assert.equal(result.body.username, 'new-account');
    assert.equal(result.body.fullName, 'Иван Иванов');
    assert.equal(result.body.password, undefined);
    assert.equal(result.body.passwordHash, undefined);
  });

  it('requires a valid password change and revokes temporary sessions', async () => {
    const first = await login('new-account', 'Temp1234');
    const second = await login('new-account', 'Temp1234');
    assert.equal(first.status, 200);
    assert.equal(first.body.mustChangePassword, true);
    const token = first.body.accessToken;
    assert.equal((await request('/users', { token })).status, 403);
    const rotated = await request('/auth/refresh', {
      method: 'POST',
      cookie: first.cookie,
    });
    assert.equal(rotated.body.mustChangePassword, true);
    for (const password of [
      'a'.repeat(7),
      'a'.repeat(73),
      'пароль123',
      'password!',
    ]) {
      assert.equal(
        (
          await request('/auth/change-password', {
            method: 'POST',
            token,
            body: { password },
          })
        ).status,
        400,
      );
    }
    const unchanged = await request('/auth/change-password', {
      method: 'POST',
      token,
      body: { password: 'Temp1234' },
    });
    assert.equal(unchanged.status, 400);
    assert.equal(unchanged.body.code, 'PASSWORD_UNCHANGED');
    assert.equal(
      (await login('new-account', 'Temp1234')).body.mustChangePassword,
      true,
    );
    assert.equal((await request('/users', { token })).status, 403);
    assert.equal(
      (
        await request('/auth/change-password', {
          method: 'POST',
          token,
          body: { password: 'a'.repeat(8) },
        })
      ).status,
      204,
    );
    assert.equal(
      (
        await request('/auth/change-password', {
          method: 'POST',
          token,
          body: { password: 'another123' },
        })
      ).status,
      401,
    );
    assert.equal(
      (
        await request('/auth/refresh', {
          method: 'POST',
          cookie: rotated.cookie,
        })
      ).status,
      401,
    );
    assert.equal(
      (
        await request('/auth/refresh', {
          method: 'POST',
          cookie: second.cookie,
        })
      ).status,
      401,
    );
    assert.equal((await login('new-account', 'Temp1234')).status, 401);
    const renewed = await login('new-account', 'a'.repeat(8));
    assert.equal(renewed.status, 200);
    assert.equal(renewed.body.mustChangePassword, false);
    assert.equal(
      (await request('/users', { token: renewed.body.accessToken })).status,
      403,
    );
  });

  it('validates creation, enforces roles and reserves usernames', async () => {
    const token = (await login()).body.accessToken;
    const account = {
      fullName: 'Тестовый сотрудник',
      username: 'reserved-account',
      departmentId: 1,
      role: 'EMPLOYEE',
    };
    const create = (body, auth = token) =>
      request('/users', { method: 'POST', token: auth, body });
    for (const invalid of [
      { ...account, fullName: '  ' },
      { ...account, fullName: 'Иван\nИванов' },
      { ...account, fullName: 'Иван\n' },
      { ...account, fullName: 'Иван\rИванов' },
      { ...account, fullName: 'Иван\u2028Иванов' },
      { ...account, username: 'x' },
      { ...account, departmentId: 999999 },
      { ...account, role: 'OTHER' },
      { ...account, password: 'anything' },
    ])
      assert.equal((await create(invalid)).status, 400);
    assert.equal(
      (await request('/users', { method: 'POST', body: account })).status,
      401,
    );
    const hash = hashSync('password123', 4);
    for (const role of ['ANALYST', 'EMPLOYEE']) {
      const username = `role-${role.toLowerCase()}`;
      docker(
        [
          'exec',
          '-i',
          container,
          'psql',
          '-v',
          'ON_ERROR_STOP=1',
          '-U',
          'postgres',
          '-d',
          'auth_test',
        ],
        {
          input: `INSERT INTO "User" ("fullName", "username", "passwordHash", "roleId", "departmentId", "updatedAt") SELECT '${username}', '${username}', '${hash}', id, 1, now() FROM "Role" WHERE code = '${role}'`,
          stdio: 'pipe',
        },
      );
      assert.equal(
        (await create(account, (await login(username)).body.accessToken))
          .status,
        403,
      );
    }
    const responses = await Promise.all([create(account), create(account)]);
    assert.deepEqual(
      responses.map((result) => result.status).sort(),
      [201, 409],
    );
    const state = docker([
      'exec',
      container,
      'psql',
      '-U',
      'postgres',
      '-d',
      'auth_test',
      '-At',
      '-c',
      `SELECT "fullName" || '|' || "blocked" || '|' || "mustChangePassword" || '|' || ("passwordHash" <> 'Temp1234') FROM "User" WHERE username = 'reserved-account'`,
    ]).trim();
    assert.equal(state, 'Тестовый сотрудник|false|true|true');
    assert.equal(
      (await login('reserved-account', 'Temp1234')).body.mustChangePassword,
      true,
    );
    docker([
      'exec',
      container,
      'psql',
      '-U',
      'postgres',
      '-d',
      'auth_test',
      '-c',
      `UPDATE "User" SET "deletedAt" = now() WHERE username = 'reserved-account'`,
    ]);
    assert.equal((await create(account)).status, 409);
  });

  it('lets an administrator retrieve departments for account creation', async () => {
    const token = (await login()).body.accessToken;
    const result = await request('/departments', { token });
    assert.equal(result.status, 200);
    assert.deepEqual(
      result.body.map(({ name }) => name),
      [
        'Центр мониторинга и администрации',
        'Отдел маркетинга',
        'Бухгалтерия',
        'Отдел кадров',
        'Отдел закупок',
        'IT отдел',
        'Отдел поддержки',
        'Отдел безопасности',
        'Отдел качества',
      ],
    );
    const inserted = docker([
      'exec',
      container,
      'psql',
      '-U',
      'postgres',
      '-d',
      'auth_test',
      '-At',
      '-c',
      `INSERT INTO departments (name) VALUES ('Тестовое подразделение') RETURNING id`,
    ])
      .trim()
      .split('\n')[0];
    const updated = await request('/departments', { token });
    assert.equal(updated.status, 200);
    assert.deepEqual(updated.body.at(-1), {
      id: Number(inserted),
      name: 'Тестовое подразделение',
    });
    assert.equal(updated.body.length, result.body.length + 1);
    assert.equal((await request('/departments')).status, 401);
  });

  it('requires an existing department and preserves the account association', async () => {
    const token = (await login()).body.accessToken;
    const account = {
      username: 'department-test',
      fullName: 'Сотрудник',
      role: 'EMPLOYEE',
    };
    assert.equal(
      (await request('/users', { method: 'POST', token, body: account }))
        .status,
      400,
    );
    assert.equal(
      (
        await request('/users', {
          method: 'POST',
          token,
          body: { ...account, departmentId: 999999 },
        })
      ).status,
      400,
    );
    const created = await request('/users', {
      method: 'POST',
      token,
      body: { ...account, departmentId: 1 },
    });
    assert.equal(created.status, 201);
    const actual = docker([
      'exec',
      container,
      'psql',
      '-U',
      'postgres',
      '-d',
      'auth_test',
      '-At',
      '-c',
      `SELECT d.name FROM "User" u JOIN departments d ON d.id = u."departmentId" WHERE u.username = 'department-test'`,
    ]).trim();
    assert.equal(actual, 'Центр мониторинга и администрации');
    assert.equal(
      (
        await request('/users', {
          method: 'POST',
          token,
          body: { ...account, departmentId: 1 },
        })
      ).status,
      409,
    );
  });

  it('migrates existing accounts and enforces the database relationship', () => {
    docker(['exec', container, 'createdb', '-U', 'postgres', 'migration_test']);
    const sql = (input, db = 'migration_test') =>
      docker(
        [
          'exec',
          '-i',
          container,
          'psql',
          '-v',
          'ON_ERROR_STOP=1',
          '-U',
          'postgres',
          '-d',
          db,
          '-At',
        ],
        { input, stdio: 'pipe' },
      );
    for (const migration of [
      '20261224000000_auth',
      '20261224010000_numeric_user_roles',
      '20261227173033_session_inactivity',
    ]) {
      sql(
        readFileSync(
          resolve(`prisma/migrations/${migration}/migration.sql`),
          'utf8',
        ),
      );
    }
    sql(
      `INSERT INTO "User" ("username", "passwordHash", "roleId", "updatedAt") SELECT 'existing', 'legacy-hash', id, now() FROM "Role" WHERE code = 'ADMIN';`,
    );
    sql(
      readFileSync(
        resolve('prisma/migrations/20261228175111_departments/migration.sql'),
        'utf8',
      ),
    );
    assert.equal(
      sql(
        `SELECT u.username || '|' || u."passwordHash" || '|' || d.name FROM "User" u JOIN departments d ON d.id = u."departmentId";`,
      ).trim(),
      'existing|legacy-hash|Центр мониторинга и администрации',
    );
    sql(
      readFileSync(
        resolve(
          'prisma/migrations/20261229010000_add_role_title/migration.sql',
        ),
        'utf8',
      ),
    );
    assert.equal(
      sql(
        `SELECT r.title FROM "User" u JOIN "Role" r ON r.id = u."roleId" WHERE u.username = 'existing'`,
      ).trim(),
      'Администратор',
    );
    assert.equal(
      sql(`SELECT string_agg(title, '|' ORDER BY id) FROM "Role"`).trim(),
      'Администратор|Аналитик|Сотрудник',
    );
    assert.throws(() =>
      sql(`UPDATE "Role" SET title = NULL WHERE code = 'ADMIN'`),
    );
    assert.throws(() =>
      sql(
        `UPDATE "User" SET "departmentId" = NULL WHERE username = 'existing';`,
      ),
    );
    assert.throws(() =>
      sql(
        `UPDATE "User" SET "departmentId" = 999999 WHERE username = 'existing';`,
      ),
    );
    assert.throws(() =>
      sql(
        `INSERT INTO "User" ("fullName", "username", "passwordHash", "roleId", "departmentId", "updatedAt") SELECT 'existing', 'existing', 'hash', id, 1, now() FROM "Role" WHERE code = 'ADMIN';`,
      ),
    );
  });

  it('sets a persistent HttpOnly refresh cookie without exposing the token', async () => {
    const result = await login();
    assert.equal(result.status, 200);
    assert.ok(result.body.accessToken);
    assert.equal(result.body.refreshToken, undefined);
    assert.match(result.cookie, /HttpOnly/i);
    assert.match(result.cookie, /SameSite=Strict/i);
    assert.match(result.cookie, /Max-Age=34560000(?:;|$)/i);
    const refreshToken = result.cookie.split(';')[0].split('=')[1];
    const payload = new JwtService({ secret }).verify(refreshToken);
    assert.equal(payload.exp - payload.iat, 86400);
  });

  it('marks the refresh cookie secure in production', async () => {
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      assert.match((await login()).cookie, /(?:^|;\s*)Secure(?:;|$)/i);
    } finally {
      if (previous === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previous;
    }
  });

  it('rejects cookie-based actions without the CSRF header', async () => {
    const first = await login();
    assert.equal(
      (
        await request('/auth/login', {
          method: 'POST',
          body: { username: 'admin', password: 'password123' },
          csrf: false,
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await request('/auth/refresh', {
          method: 'POST',
          cookie: first.cookie,
          csrf: false,
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await request('/auth/logout', {
          method: 'POST',
          cookie: first.cookie,
          csrf: false,
        })
      ).status,
      403,
    );
    assert.equal(
      (await request('/auth/refresh', { method: 'POST', cookie: first.cookie }))
        .status,
      200,
    );
  });

  it('authenticates, validates credentials and restricts access tokens', async () => {
    assert.equal((await request('/users')).status, 401);
    assert.equal((await login('admin', 'wrong')).status, 401);
    assert.equal(
      (await request('/auth/login', { method: 'POST', body: {} })).status,
      400,
    );
    const result = await login();
    assert.equal(result.status, 200);
    assert.equal(
      (await request('/users', { token: result.body.accessToken })).status,
      200,
    );
    assert.equal(
      (
        await request('/users', {
          token: result.cookie.split(';')[0].split('=')[1],
        })
      ).status,
      401,
    );
    assert.equal((await request('/users', { token: 'invalid' })).status, 401);
    const jwt = new JwtService({ secret });
    const expired = jwt.sign({ sub: '1', type: 'access' }, { expiresIn: -1 });
    assert.equal((await request('/users', { token: expired })).status, 401);
  });

  it('continues to accept legacy passwords at login', async () => {
    const legacyHash = hashSync('старый!1', 4);
    docker(
      [
        'exec',
        '-i',
        container,
        'psql',
        '-v',
        'ON_ERROR_STOP=1',
        '-U',
        'postgres',
        '-d',
        'auth_test',
      ],
      {
        input: `INSERT INTO "User" ("fullName", "username", "passwordHash", "roleId", "departmentId", "updatedAt") SELECT 'legacy', 'legacy', '${legacyHash}', "id", 1, now() FROM "Role" WHERE "code" = 'ANALYST';`,
        stdio: 'pipe',
      },
    );
    assert.equal((await login('legacy', 'старый!1')).status, 200);
  });

  it('rotates refresh tokens only once and revokes them on logout', async () => {
    const first = await login();
    const rotated = await request('/auth/refresh', {
      method: 'POST',
      cookie: first.cookie,
    });
    assert.equal(rotated.status, 200);
    assert.ok(rotated.body.accessToken);
    assert.equal(rotated.body.refreshToken, undefined);
    assert.match(rotated.cookie, /HttpOnly/i);
    assert.match(rotated.cookie, /Max-Age=34560000(?:;|$)/i);
    assert.equal(
      (
        await request('/auth/refresh', {
          method: 'POST',
          cookie: first.cookie,
        })
      ).status,
      401,
    );
    const logout = await request('/auth/logout', {
      method: 'POST',
      cookie: rotated.cookie,
    });
    assert.equal(logout.status, 204);
    assert.match(logout.cookie, /Expires=Thu, 01 Jan 1970/i);
    assert.equal(
      (
        await request('/auth/refresh', {
          method: 'POST',
          cookie: rotated.cookie,
        })
      ).status,
      401,
    );
  });

  it('enforces roles and revokes access and refresh tokens when blocked', async () => {
    const { body: admin } = await login();
    const created = await request('/users', {
      method: 'POST',
      token: admin.accessToken,
      body: {
        username: 'analyst',
        fullName: 'Аналитик',
        role: 'ANALYST',
        departmentId: 1,
      },
    });
    assert.equal(created.status, 201);
    docker(
      ['exec', '-i', container, 'psql', '-U', 'postgres', '-d', 'auth_test'],
      {
        input: `UPDATE "User" SET "mustChangePassword" = false, "passwordHash" = '${hashSync('password123', 4)}' WHERE username = 'analyst'`,
        stdio: 'pipe',
      },
    );
    const analystLogin = await login('analyst');
    const analyst = analystLogin.body;
    assert.equal(
      (await request('/users', { token: analyst.accessToken })).status,
      200,
    );
    assert.equal(
      (
        await request(`/users/${created.body.id}/blocked`, {
          method: 'PATCH',
          token: admin.accessToken,
          body: { blocked: true },
        })
      ).status,
      200,
    );
    assert.equal(
      (await request('/users', { token: analyst.accessToken })).status,
      401,
    );
    assert.equal(
      (
        await request('/auth/refresh', {
          method: 'POST',
          cookie: analystLogin.cookie,
        })
      ).status,
      401,
    );
    const unknown = await login('missing-user', 'wrong');
    const wrongPassword = await login('analyst', 'wrong');
    assert.equal(unknown.status, 401);
    assert.deepEqual(wrongPassword.body, unknown.body);
    const blocked = await login('analyst');
    assert.equal(blocked.status, 403);
    assert.equal(blocked.body.code, 'ACCOUNT_BLOCKED');
    assert.equal(blocked.body.message, 'Учётная запись заблокирована');
  });

  it('rejects user IDs outside the documented integer range', async () => {
    const { body: admin } = await login();
    for (const id of ['0', '-1', '2147483648', '999999999999999999999']) {
      const result = await request(`/users/${id}/blocked`, {
        method: 'PATCH',
        token: admin.accessToken,
        body: { blocked: true },
      });
      assert.equal(result.status, 400, `id ${id}`);
    }
  });

  it('creates the initial administrator once with a generated ID', async () => {
    const sql = readFileSync(resolve('prisma/seeds/admin.sql'), 'utf8');
    const args = [
      'exec',
      '-i',
      container,
      'psql',
      '-v',
      'ON_ERROR_STOP=1',
      '-U',
      'postgres',
      '-d',
      'auth_test',
    ];
    docker(args, { input: sql, stdio: 'pipe' });
    docker(args, { input: sql, stdio: 'pipe' });
    const result = await login('ArtemKV', 'admin111');
    assert.equal(result.status, 200);
    const users = await request('/users', { token: result.body.accessToken });
    const admins = users.body.items.filter(
      (user) => user.username === 'ArtemKV',
    );
    assert.equal(admins.length, 1);
    assert.equal(admins[0].role, 'ADMIN');
    assert.ok(Number.isInteger(admins[0].id) && admins[0].id > 1);
  });
  it('expires a session after one hour without confirmed activity', async () => {
    const first = await login();
    const refresh = first.cookie.split(';')[0].split('=')[1];
    const { jti } = new JwtService({ secret }).verify(refresh);
    const age = (interval) =>
      docker(
        [
          'exec',
          '-i',
          container,
          'psql',
          '-v',
          'ON_ERROR_STOP=1',
          '-U',
          'postgres',
          '-d',
          'auth_test',
        ],
        {
          input: `UPDATE "RefreshSession" SET "lastActivityAt" = now() - interval '${interval}' WHERE "id" = '${jti}'`,
          stdio: 'pipe',
        },
      );
    age('59 minutes');
    const valid = await request('/auth/refresh', {
      method: 'POST',
      cookie: first.cookie,
    });
    assert.equal(valid.status, 200);
    const rotated = new JwtService({ secret }).verify(
      valid.cookie.split(';')[0].split('=')[1],
    );
    docker(
      [
        'exec',
        '-i',
        container,
        'psql',
        '-v',
        'ON_ERROR_STOP=1',
        '-U',
        'postgres',
        '-d',
        'auth_test',
      ],
      {
        input: `UPDATE "RefreshSession" SET "lastActivityAt" = now() - interval '61 minutes' WHERE "id" = '${rotated.jti}'`,
        stdio: 'pipe',
      },
    );
    const expired = await request('/auth/refresh', {
      method: 'POST',
      cookie: valid.cookie,
    });
    assert.equal(expired.status, 401);
    assert.equal(expired.body.code, 'SESSION_INACTIVE');
  });

  it('only confirmed activity extends the current session', async () => {
    const first = await login();
    const id = new JwtService({ secret }).verify(
      first.cookie.split(';')[0].split('=')[1],
    ).jti;
    const age = (interval) =>
      docker(
        [
          'exec',
          '-i',
          container,
          'psql',
          '-v',
          'ON_ERROR_STOP=1',
          '-U',
          'postgres',
          '-d',
          'auth_test',
        ],
        {
          input: `UPDATE "RefreshSession" SET "lastActivityAt" = now() - interval '${interval}' WHERE "id" = '${id}'`,
          stdio: 'pipe',
        },
      );
    age('59 minutes');
    assert.equal(
      (
        await request('/auth/activity', {
          method: 'POST',
          cookie: first.cookie,
          csrf: false,
        })
      ).status,
      403,
    );
    const active = await request('/auth/activity', {
      method: 'POST',
      cookie: first.cookie,
    });
    assert.equal(active.status, 200);
    docker(
      [
        'exec',
        '-i',
        container,
        'psql',
        '-v',
        'ON_ERROR_STOP=1',
        '-U',
        'postgres',
        '-d',
        'auth_test',
      ],
      {
        input: `UPDATE "RefreshSession" SET "lastActivityAt" = "lastActivityAt" - interval '2 minutes' WHERE "id" = '${id}'`,
        stdio: 'pipe',
      },
    );
    const current = await request('/auth/refresh', {
      method: 'POST',
      cookie: active.cookie,
    });
    assert.equal(current.status, 200);
    age('61 minutes');
    const expired = await request('/auth/activity', {
      method: 'POST',
      cookie: current.cookie,
    });
    assert.equal(expired.status, 401);
    assert.equal(expired.body.code, 'SESSION_INACTIVE');
  });
  it('does not extend a session when activity is rejected and the browser is closed', async () => {
    const first = await login();
    const id = new JwtService({ secret }).verify(
      first.cookie.split(';')[0].split('=')[1],
    ).jti;
    docker(
      [
        'exec',
        '-i',
        container,
        'psql',
        '-v',
        'ON_ERROR_STOP=1',
        '-U',
        'postgres',
        '-d',
        'auth_test',
      ],
      {
        input: `UPDATE "RefreshSession" SET "lastActivityAt" = now() - interval '59 minutes' WHERE "id" = '${id}'`,
        stdio: 'pipe',
      },
    );
    assert.equal(
      (
        await request('/auth/activity', {
          method: 'POST',
          cookie: first.cookie,
          csrf: false,
        })
      ).status,
      403,
    );
    docker(
      [
        'exec',
        '-i',
        container,
        'psql',
        '-v',
        'ON_ERROR_STOP=1',
        '-U',
        'postgres',
        '-d',
        'auth_test',
      ],
      {
        input: `UPDATE "RefreshSession" SET "lastActivityAt" = "lastActivityAt" - interval '1 minute' WHERE "id" = '${id}'`,
        stdio: 'pipe',
      },
    );
    const reopened = await request('/auth/refresh', {
      method: 'POST',
      cookie: first.cookie,
    });
    assert.equal(reopened.status, 401);
    assert.equal(reopened.body.code, 'SESSION_INACTIVE');
  });

  it('logout revokes only the current session', async () => {
    const first = await login();
    const second = await login();
    const logout = await request('/auth/logout', {
      method: 'POST',
      cookie: first.cookie,
    });
    assert.equal(logout.status, 204);
    assert.match(logout.cookie, /Expires=Thu, 01 Jan 1970/i);
    assert.equal(
      (await request('/users', { token: first.body.accessToken })).status,
      401,
    );
    assert.equal(
      (await request('/auth/refresh', { method: 'POST', cookie: first.cookie }))
        .status,
      401,
    );
    assert.equal(
      (
        await request('/auth/refresh', {
          method: 'POST',
          cookie: second.cookie,
        })
      ).status,
      200,
    );
  });
});
