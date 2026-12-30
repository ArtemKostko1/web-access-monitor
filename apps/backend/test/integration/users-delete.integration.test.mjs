import 'reflect-metadata';
import { before, after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { hashSync } from 'bcryptjs';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';

const container = `wam-test-${randomBytes(8).toString('hex')}`;
const secret = 'integration-test-secret-at-least-32-characters';
const passwordHash = hashSync('password123', 4);
const SELF_DELETE_MESSAGE = 'Нельзя удалить собственную учётную запись';
const LAST_ADMIN_MESSAGE =
  'Нельзя удалить, заблокировать или понизить роль последнего активного администратора';
let app;
let base;
let started = false;

function docker(args, options = {}) {
  return execFileSync('docker', args, { encoding: 'utf8', ...options });
}

function sql(query) {
  return docker(
    [
      'exec',
      '-i',
      container,
      'psql',
      '-q',
      '-v',
      'ON_ERROR_STOP=1',
      '-t',
      '-A',
      '-U',
      'postgres',
      '-d',
      'auth_test',
    ],
    { input: query, stdio: ['pipe', 'pipe', 'pipe'] },
  ).trim();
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
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  return {
    status: response.status,
    body: text ? JSON.parse(text) : undefined,
    cookie: response.headers.get('set-cookie'),
  };
}

async function login(username = 'admin', password = 'password123') {
  return request('/auth/login', {
    method: 'POST',
    body: { username, password },
  });
}

function createAccount({
  username,
  fullName = 'Тестовый Сотрудник',
  role = 'EMPLOYEE',
  departmentId = 1,
}) {
  return Number(
    sql(`INSERT INTO "User" ("fullName", "username", "passwordHash", "roleId", "departmentId", "blocked", "mustChangePassword", "updatedAt")
      SELECT '${fullName}', '${username}', '${passwordHash}', id, ${departmentId}, false, false, now() FROM "Role" WHERE "code" = '${role}' RETURNING id;`),
  );
}

describe('user soft deletion with PostgreSQL', { timeout: 120000 }, () => {
  let adminToken;
  let adminId;
  let secondDepartmentId;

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
          { env: process.env, stdio: 'pipe' },
        );
        break;
      } catch (error) {
        if (attempt === 5) throw error;
        await delay(1000);
      }
    }
    sql(`INSERT INTO "User" ("fullName", "username", "passwordHash", "roleId", "departmentId", "updatedAt")
      SELECT 'admin', 'admin', '${passwordHash}', id, 1, now() FROM "Role" WHERE "code" = 'ADMIN';`);
    sql(
      `INSERT INTO departments ("name") VALUES ('Отдел тестирования удаления') RETURNING id;`,
    );
    secondDepartmentId = Number(
      sql(
        `SELECT id FROM departments WHERE name = 'Отдел тестирования удаления';`,
      ),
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
    const session = await login();
    adminToken = session.body.accessToken;
    adminId = Number(sql(`SELECT id FROM "User" WHERE username = 'admin';`));
  });

  after(async () => {
    try {
      await app?.close();
    } finally {
      if (started) docker(['rm', '-f', container], { stdio: 'pipe' });
    }
  });

  it('enforces authentication, ADMIN role and positive integer id', async () => {
    const target = createAccount({ username: 'del_auth_target' });
    assert.equal(
      (await request(`/users/${target}`, { method: 'DELETE' })).status,
      401,
    );
    for (const role of ['ANALYST', 'EMPLOYEE']) {
      const username = `del_forbidden_${role.toLowerCase()}`;
      createAccount({ username, role });
      const { accessToken } = (await login(username)).body;
      assert.equal(
        (
          await request(`/users/${target}`, {
            method: 'DELETE',
            token: accessToken,
          })
        ).status,
        403,
      );
    }
    for (const badId of ['0', '-1', 'abc', '2147483648']) {
      assert.equal(
        (
          await request(`/users/${badId}`, {
            method: 'DELETE',
            token: adminToken,
          })
        ).status,
        400,
      );
    }
    assert.equal(
      (
        await request(`/users/${target}`, {
          method: 'DELETE',
          token: adminToken,
        })
      ).status,
      204,
    );
  });

  it('soft-deletes preserving row, username, blocked flag and transfer history while ending access', async () => {
    const username = 'del_full_cycle';
    const id = createAccount({
      username,
      fullName: 'Удаляемый Сотрудник',
      role: 'EMPLOYEE',
      departmentId: 1,
    });
    const update = await request(`/users/${id}`, {
      method: 'PATCH',
      token: adminToken,
      body: {
        fullName: 'Удаляемый Сотрудник',
        departmentId: secondDepartmentId,
        role: 'EMPLOYEE',
      },
    });
    assert.equal(update.status, 200);

    const session = await login(username);
    assert.equal(session.status, 200);
    const { accessToken } = session.body;
    const refreshCookie = session.cookie;
    assert.equal(
      (await request('/auth/me', { token: accessToken })).status,
      200,
    );

    const deleted = await request(`/users/${id}`, {
      method: 'DELETE',
      token: adminToken,
    });
    assert.equal(deleted.status, 204);
    assert.equal(deleted.body, undefined);

    const row = sql(
      `SELECT "username", blocked, "deletedAt" IS NOT NULL FROM "User" WHERE id = ${id};`,
    );
    assert.equal(row, `${username}|f|t`);
    assert.equal(
      Number(
        sql(`SELECT count(*) FROM "RefreshSession" WHERE "userId" = ${id};`),
      ),
      0,
    );
    assert.equal(
      Number(
        sql(
          `SELECT count(*) FROM "DepartmentTransfer" WHERE "employeeId" = ${id};`,
        ),
      ),
      1,
    );

    assert.equal(
      (await request(`/users/${id}`, { method: 'DELETE', token: adminToken }))
        .status,
      404,
    );
    assert.equal(
      (
        await request('/users/99999999', {
          method: 'DELETE',
          token: adminToken,
        })
      ).status,
      404,
    );

    for (const query of [
      `usernameExact=${username}`,
      `username=del_full`,
      'fullName=Удаляемый',
      `departmentId=${secondDepartmentId}`,
      'role=EMPLOYEE',
      'blocked=false',
      'sortBy=fullName&order=desc',
      'sortBy=department&order=asc',
    ]) {
      const list = await request(`/users?${query}`, { token: adminToken });
      assert.equal(list.status, 200);
      assert.equal(
        list.body.items.some((item) => item.id === id),
        false,
        `deleted user leaked into list for ${query}`,
      );
    }

    const recreate = await request('/users', {
      method: 'POST',
      token: adminToken,
      body: {
        username,
        fullName: 'Новый Сотрудник',
        departmentId: 1,
        role: 'EMPLOYEE',
      },
    });
    assert.equal(recreate.status, 409);

    assert.equal(
      (await request('/auth/me', { token: accessToken })).status,
      401,
    );
    assert.equal(
      (
        await request('/auth/refresh', {
          method: 'POST',
          cookie: refreshCookie,
        })
      ).status,
      401,
    );
    assert.equal((await login(username)).status, 401);

    const history = await request('/departments/transfers/history', {
      token: adminToken,
    });
    assert.equal(history.status, 200);
    const transfer = history.body.find((entry) => entry.employee.id === id);
    assert.ok(transfer);
    assert.equal(transfer.employee.username, username);
    assert.equal(transfer.fromDepartment.id, 1);
    assert.equal(transfer.toDepartment.id, secondDepartmentId);
  });

  it('keeps already blocked flag unchanged on delete', async () => {
    const username = 'del_blocked_user';
    const id = createAccount({ username });
    const blocked = await request(`/users/${id}/blocked`, {
      method: 'PATCH',
      token: adminToken,
      body: { blocked: true },
    });
    assert.equal(blocked.status, 200);
    const deleted = await request(`/users/${id}`, {
      method: 'DELETE',
      token: adminToken,
    });
    assert.equal(deleted.status, 204);
    assert.equal(
      sql(
        `SELECT "username", blocked, "deletedAt" IS NOT NULL FROM "User" WHERE id = ${id};`,
      ),
      `${username}|t|t`,
    );
  });

  it('rejects self-delete with 409 while allowing deletion of other admins when an active admin remains', async () => {
    const self = await request(`/users/${adminId}`, {
      method: 'DELETE',
      token: adminToken,
    });
    assert.equal(self.status, 409);
    assert.equal(self.body.message, SELF_DELETE_MESSAGE);
    assert.equal(
      sql(`SELECT "deletedAt" IS NULL FROM "User" WHERE id = ${adminId};`),
      't',
    );

    const extraAdmin = createAccount({
      username: 'delete_extra_admin',
      role: 'ADMIN',
    });
    assert.equal(
      (
        await request(`/users/${extraAdmin}`, {
          method: 'DELETE',
          token: adminToken,
        })
      ).status,
      204,
    );
    assert.equal(
      sql(
        `SELECT "deletedAt" IS NOT NULL FROM "User" WHERE id = ${extraAdmin};`,
      ),
      't',
    );
  });

  it('serializes parallel deletes of the last two active admins leaving at least one active', async () => {
    const adminA = createAccount({ username: 'race_admin_a', role: 'ADMIN' });
    const adminB = createAccount({ username: 'race_admin_b', role: 'ADMIN' });
    const demoteMain = await request(`/users/${adminId}`, {
      method: 'PATCH',
      token: adminToken,
      body: { fullName: 'admin', departmentId: 1, role: 'EMPLOYEE' },
    });
    assert.equal(demoteMain.status, 200);
    const tokenA = (await login('race_admin_a')).body.accessToken;
    const tokenB = (await login('race_admin_b')).body.accessToken;

    const results = await Promise.all([
      request(`/users/${adminB}`, { method: 'DELETE', token: tokenA }),
      request(`/users/${adminA}`, { method: 'DELETE', token: tokenB }),
    ]);
    const statuses = results.map((r) => r.status).sort();
    assert.deepEqual(statuses, [204, 409]);
    const conflict = results.find((r) => r.status === 409);
    assert.equal(conflict.body.message, LAST_ADMIN_MESSAGE);

    const activeAdminsLeft = Number(
      sql(
        `SELECT count(*) FROM "User" u JOIN "Role" r ON r.id = u."roleId" WHERE r.code = 'ADMIN' AND u.blocked = false AND u."deletedAt" IS NULL AND u.id IN (${adminA}, ${adminB});`,
      ),
    );
    assert.equal(activeAdminsLeft, 1);
  });
});
