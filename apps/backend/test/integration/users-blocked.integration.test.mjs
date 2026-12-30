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
const SELF_BLOCK_MESSAGE = 'Нельзя заблокировать собственную учётную запись';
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

describe('user blocking with PostgreSQL', { timeout: 120000 }, () => {
  let adminToken;
  let adminId;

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

  it('returns { id, role } from GET /auth/me', async () => {
    const adminMe = await request('/auth/me', { token: adminToken });
    assert.equal(adminMe.status, 200);
    assert.deepEqual(adminMe.body, { id: adminId, role: 'ADMIN' });

    for (const role of ['ANALYST', 'EMPLOYEE']) {
      const username = `me_${role.toLowerCase()}`;
      const id = createAccount({ username, role });
      const { accessToken } = (await login(username)).body;
      const me = await request('/auth/me', { token: accessToken });
      assert.equal(me.status, 200);
      assert.deepEqual(me.body, { id, role });
    }
  });

  it('enforces authentication and ADMIN-only access on PATCH /users/:id/blocked', async () => {
    const target = createAccount({ username: 'block_auth_target' });
    assert.equal(
      (
        await request(`/users/${target}/blocked`, {
          method: 'PATCH',
          body: { blocked: true },
        })
      ).status,
      401,
    );
    for (const role of ['ANALYST', 'EMPLOYEE']) {
      const username = `block_actor_${role.toLowerCase()}`;
      createAccount({ username, role });
      const { accessToken } = (await login(username)).body;
      const result = await request(`/users/${target}/blocked`, {
        method: 'PATCH',
        token: accessToken,
        body: { blocked: true },
      });
      assert.equal(result.status, 403, role);
    }
    const untouched = await request('/users?usernameExact=block_auth_target', {
      token: adminToken,
    });
    assert.equal(untouched.body.items[0].blocked, false);
  });

  it('blocks access and refresh sessions immediately, keeps row in list and restores access on unblock', async () => {
    const username = 'cycle_employee';
    const id = createAccount({ username, role: 'EMPLOYEE' });
    const session = await login(username);
    assert.equal(session.status, 200);
    const { accessToken } = session.body;
    const refreshCookie = session.cookie;
    assert.equal(
      (await request('/auth/me', { token: accessToken })).status,
      200,
    );

    const blocked = await request(`/users/${id}/blocked`, {
      method: 'PATCH',
      token: adminToken,
      body: { blocked: true },
    });
    assert.equal(blocked.status, 200);
    assert.deepEqual(blocked.body, {
      id,
      fullName: 'Тестовый Сотрудник',
      username,
      role: 'EMPLOYEE',
      blocked: true,
    });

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
    const relogin = await login(username);
    assert.equal(relogin.status, 403);
    assert.equal(relogin.body.code, 'ACCOUNT_BLOCKED');

    const inList = await request(
      `/users?usernameExact=${username}&blocked=true`,
      { token: adminToken },
    );
    assert.equal(inList.body.total, 1);
    assert.equal(inList.body.items[0].blocked, true);
    assert.equal(
      (
        await request(`/users?usernameExact=${username}&blocked=false`, {
          token: adminToken,
        })
      ).body.total,
      0,
    );

    assert.equal(
      (
        await request(`/users/${id}/blocked`, {
          method: 'PATCH',
          token: adminToken,
          body: { blocked: true },
        })
      ).status,
      200,
    );

    const unblocked = await request(`/users/${id}/blocked`, {
      method: 'PATCH',
      token: adminToken,
      body: { blocked: false },
    });
    assert.equal(unblocked.status, 200);
    assert.equal(unblocked.body.blocked, false);

    const secondSession = await login(username);
    assert.equal(secondSession.status, 200);
    assert.equal(
      (
        await request('/auth/refresh', {
          method: 'POST',
          cookie: secondSession.cookie,
        })
      ).status,
      200,
    );
    assert.equal(
      Number(
        sql(`SELECT count(*) FROM "RefreshSession" WHERE "userId" = ${id};`),
      ),
      1,
    );
  });

  it('rejects self-block with 409 without changing account or sessions', async () => {
    const beforeSessions = Number(
      sql(`SELECT count(*) FROM "RefreshSession" WHERE "userId" = ${adminId};`),
    );
    const result = await request(`/users/${adminId}/blocked`, {
      method: 'PATCH',
      token: adminToken,
      body: { blocked: true },
    });
    assert.equal(result.status, 409);
    assert.equal(result.body.message, SELF_BLOCK_MESSAGE);
    assert.equal(sql(`SELECT blocked FROM "User" WHERE id = ${adminId};`), 'f');
    assert.equal(
      Number(
        sql(
          `SELECT count(*) FROM "RefreshSession" WHERE "userId" = ${adminId};`,
        ),
      ),
      beforeSessions,
    );
    assert.equal(
      (await request('/auth/me', { token: adminToken })).status,
      200,
    );
  });

  it('returns 404 «Сотрудник не найден» for missing or soft-deleted accounts and does not reset deletedAt', async () => {
    const missing = await request('/users/999999/blocked', {
      method: 'PATCH',
      token: adminToken,
      body: { blocked: true },
    });
    assert.equal(missing.status, 404);
    assert.equal(missing.body.message, 'Сотрудник не найден');

    const deletedId = createAccount({ username: 'deleted_block_target' });
    sql(`UPDATE "User" SET "deletedAt" = now() WHERE id = ${deletedId};`);
    for (const blocked of [true, false]) {
      const result = await request(`/users/${deletedId}/blocked`, {
        method: 'PATCH',
        token: adminToken,
        body: { blocked },
      });
      assert.equal(result.status, 404);
      assert.equal(result.body.message, 'Сотрудник не найден');
    }
    assert.equal(
      sql(
        `SELECT ("deletedAt" IS NOT NULL) FROM "User" WHERE id = ${deletedId};`,
      ),
      't',
    );
  });

  it('serializes concurrent blocks of the last two active admins to one success and one 409', async () => {
    const first = createAccount({ username: 'block_conc_a', role: 'ADMIN' });
    const second = createAccount({ username: 'block_conc_b', role: 'ADMIN' });
    sql(`UPDATE "User" SET "roleId" = (SELECT id FROM "Role" WHERE code = 'EMPLOYEE')
      WHERE "roleId" = (SELECT id FROM "Role" WHERE code = 'ADMIN') AND id NOT IN (${first}, ${second});`);
    try {
      const firstToken = (await login('block_conc_a')).body.accessToken;
      const secondToken = (await login('block_conc_b')).body.accessToken;

      const results = await Promise.all([
        request(`/users/${second}/blocked`, {
          method: 'PATCH',
          token: firstToken,
          body: { blocked: true },
        }),
        request(`/users/${first}/blocked`, {
          method: 'PATCH',
          token: secondToken,
          body: { blocked: true },
        }),
      ]);
      const activeAdmins = Number(
        sql(`SELECT count(*) FROM "User" u JOIN "Role" r ON r.id = u."roleId"
          WHERE r.code = 'ADMIN' AND u.blocked = false AND u."deletedAt" IS NULL;`),
      );
      assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
      const rejected = results.find((r) => r.status === 409);
      assert.equal(rejected.body.message, LAST_ADMIN_MESSAGE);
      assert.equal(activeAdmins, 1);
    } finally {
      sql(
        `UPDATE "User" SET blocked = false, "roleId" = (SELECT id FROM "Role" WHERE code = 'ADMIN') WHERE id = ${adminId};`,
      );
      sql(
        `UPDATE "User" SET "roleId" = (SELECT id FROM "Role" WHERE code = 'EMPLOYEE') WHERE id IN (${first}, ${second});`,
      );
    }
  });
});
