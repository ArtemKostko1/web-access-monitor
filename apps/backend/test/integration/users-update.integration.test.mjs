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
  };
}

async function login(username = 'admin', password = 'password123') {
  const result = await request('/auth/login', {
    method: 'POST',
    body: { username, password },
  });
  assert.equal(result.status, 200);
  return result.body;
}

function createDepartment(name) {
  return Number(
    sql(`INSERT INTO departments (name) VALUES ('${name}') RETURNING id;`),
  );
}

function createAccount({
  username,
  fullName = 'Тестовый Сотрудник',
  role = 'EMPLOYEE',
  departmentId = 1,
  blocked = false,
}) {
  return Number(
    sql(`INSERT INTO "User" ("fullName", "username", "passwordHash", "roleId", "departmentId", "blocked", "mustChangePassword", "updatedAt")
      SELECT '${fullName}', '${username}', '${passwordHash}', id, ${departmentId}, ${blocked}, false, now() FROM "Role" WHERE "code" = '${role}' RETURNING id;`),
  );
}

async function historyFor(employeeId, token) {
  const response = await request('/departments/transfers/history', { token });
  assert.equal(response.status, 200);
  return response.body.filter((entry) => entry.employee.id === employeeId);
}

describe('user update with PostgreSQL', { timeout: 120000 }, () => {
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
    adminToken = (await login()).accessToken;
    adminId = Number(sql(`SELECT id FROM "User" WHERE username = 'admin';`));
  });

  after(async () => {
    try {
      await app?.close();
    } finally {
      if (started) docker(['rm', '-f', container], { stdio: 'pipe' });
    }
  });

  it('enforces authentication, roles and positive integer id validation', async () => {
    const dept = createDepartment('Отдел проверки прав');
    const target = createAccount({
      username: 'target_auth',
      departmentId: dept,
    });
    const body = {
      fullName: 'Новое ФИО',
      departmentId: dept,
      role: 'EMPLOYEE',
    };
    assert.equal(
      (await request(`/users/${target}`, { method: 'PATCH', body })).status,
      401,
    );
    for (const role of ['ANALYST', 'EMPLOYEE']) {
      const username = `actor_${role.toLowerCase()}`;
      createAccount({ username, role, departmentId: dept });
      const { accessToken } = await login(username);
      const result = await request(`/users/${target}`, {
        method: 'PATCH',
        token: accessToken,
        body,
      });
      assert.equal(result.status, 403, role);
    }
    for (const id of ['0', '-1', 'abc', '2147483648']) {
      assert.equal(
        (
          await request(`/users/${id}`, {
            method: 'PATCH',
            token: adminToken,
            body,
          })
        ).status,
        400,
        id,
      );
    }
  });

  it('updates fullName, department and role and returns safe UserDto', async () => {
    const deptA = createDepartment('Отдел А редактирования');
    const deptB = createDepartment('Отдел Б редактирования');
    const target = createAccount({
      username: 'edit_target',
      fullName: 'Старое ФИО',
      departmentId: deptA,
      role: 'EMPLOYEE',
    });
    const result = await request(`/users/${target}`, {
      method: 'PATCH',
      token: adminToken,
      body: {
        fullName: '  Иванов Иван Иванович  ',
        departmentId: deptB,
        role: 'ANALYST',
      },
    });
    assert.equal(result.status, 200);
    assert.deepEqual(Object.keys(result.body).sort(), [
      'blocked',
      'fullName',
      'id',
      'role',
      'username',
    ]);
    assert.deepEqual(result.body, {
      id: target,
      fullName: 'Иванов Иван Иванович',
      username: 'edit_target',
      role: 'ANALYST',
      blocked: false,
    });
    const listed = await request(
      `/users?usernameExact=edit_target&departmentId=${deptB}&role=ANALYST`,
      { token: adminToken },
    );
    assert.equal(listed.status, 200);
    assert.equal(listed.body.total, 1);
    assert.equal(listed.body.items[0].fullName, 'Иванов Иван Иванович');
  });

  it('validates fullName rules and 150 limit on update and creation after trim', async () => {
    const dept = createDepartment('Отдел валидации ФИО');
    const target = createAccount({
      username: 'fname_target',
      departmentId: dept,
    });
    const baseBody = {
      fullName: 'Валидное ФИО',
      departmentId: dept,
      role: 'EMPLOYEE',
    };
    for (const fullName of [
      '',
      '   ',
      'Иван\nИванов',
      'Иван\n',
      '\nИван',
      'Иван\rИванов',
      'Иван\u0085Иванов',
      'Иван\u2028Иванов',
      'Иван\u2029Иванов',
      'а'.repeat(151),
      ` ${'а'.repeat(151)} `,
    ]) {
      assert.equal(
        (
          await request(`/users/${target}`, {
            method: 'PATCH',
            token: adminToken,
            body: { ...baseBody, fullName },
          })
        ).status,
        400,
        JSON.stringify(fullName),
      );
    }
    assert.equal(
      (
        await request('/users', {
          method: 'POST',
          token: adminToken,
          body: {
            username: 'long_name_user',
            fullName: 'б'.repeat(151),
            departmentId: dept,
            role: 'EMPLOYEE',
          },
        })
      ).status,
      400,
    );
    const boundary = await request(`/users/${target}`, {
      method: 'PATCH',
      token: adminToken,
      body: { ...baseBody, fullName: 'а'.repeat(150) },
    });
    assert.equal(boundary.status, 200);
    assert.equal(boundary.body.fullName, 'а'.repeat(150));

    const padded = `  ${'а'.repeat(150)}  `;
    const paddedPatch = await request(`/users/${target}`, {
      method: 'PATCH',
      token: adminToken,
      body: { ...baseBody, fullName: padded },
    });
    assert.equal(paddedPatch.status, 200);
    assert.equal(paddedPatch.body.fullName, 'а'.repeat(150));

    const paddedCreate = await request('/users', {
      method: 'POST',
      token: adminToken,
      body: {
        username: 'padded_name_user',
        fullName: `  ${'в'.repeat(150)}  `,
        departmentId: dept,
        role: 'EMPLOYEE',
      },
    });
    assert.equal(paddedCreate.status, 201);
    assert.equal(paddedCreate.body.fullName, 'в'.repeat(150));
  });

  it('rejects forbidden fields, invalid departments and roles, and missing or deleted employees', async () => {
    const dept = createDepartment('Отдел проверки полей');
    const deletedDept = createDepartment('Удалённый отдел проверки полей');
    sql(
      `UPDATE departments SET "deletedAt" = now() WHERE id = ${deletedDept};`,
    );
    const target = createAccount({
      username: 'fields_target',
      departmentId: dept,
    });
    const deletedUser = createAccount({
      username: 'deleted_target',
      departmentId: dept,
    });
    sql(`UPDATE "User" SET "deletedAt" = now() WHERE id = ${deletedUser};`);
    const valid = {
      fullName: 'Проверка Полей',
      departmentId: dept,
      role: 'EMPLOYEE',
    };

    for (const extra of [
      { username: 'other' },
      { password: 'secret' },
      { blocked: true },
    ]) {
      assert.equal(
        (
          await request(`/users/${target}`, {
            method: 'PATCH',
            token: adminToken,
            body: { ...valid, ...extra },
          })
        ).status,
        400,
      );
    }
    for (const patch of [
      { departmentId: 0 },
      { departmentId: 1.5 },
      { departmentId: 999999 },
      { departmentId: deletedDept },
      { role: 'UNKNOWN' },
      { role: undefined },
      { departmentId: undefined },
      { fullName: undefined },
    ]) {
      assert.equal(
        (
          await request(`/users/${target}`, {
            method: 'PATCH',
            token: adminToken,
            body: { ...valid, ...patch },
          })
        ).status,
        400,
        JSON.stringify(patch),
      );
    }
    const deletedDeptResult = await request(`/users/${target}`, {
      method: 'PATCH',
      token: adminToken,
      body: { ...valid, departmentId: deletedDept },
    });
    assert.equal(deletedDeptResult.body.message, 'Подразделение не найдено');

    for (const id of [999999, deletedUser]) {
      const result = await request(`/users/${id}`, {
        method: 'PATCH',
        token: adminToken,
        body: valid,
      });
      assert.equal(result.status, 404);
      assert.equal(result.body.message, 'Сотрудник не найден');
    }
    const unchanged = await request('/users?usernameExact=fields_target', {
      token: adminToken,
    });
    assert.equal(unchanged.body.items[0].username, 'fields_target');
    assert.equal(unchanged.body.items[0].fullName, 'Тестовый Сотрудник');
  });

  it('records transfer history only when department actually changes', async () => {
    const fromDept = createDepartment('Исходный отдел истории');
    const toDept = createDepartment('Целевой отдел истории');
    const target = createAccount({
      username: 'transfer_target',
      departmentId: fromDept,
    });

    const noMove = await request(`/users/${target}`, {
      method: 'PATCH',
      token: adminToken,
      body: {
        fullName: 'Смена ФИО Без Перевода',
        departmentId: fromDept,
        role: 'EMPLOYEE',
      },
    });
    assert.equal(noMove.status, 200);
    assert.equal((await historyFor(target, adminToken)).length, 0);

    const moved = await request(`/users/${target}`, {
      method: 'PATCH',
      token: adminToken,
      body: {
        fullName: 'Смена ФИО Без Перевода',
        departmentId: toDept,
        role: 'EMPLOYEE',
      },
    });
    assert.equal(moved.status, 200);
    const history = await historyFor(target, adminToken);
    assert.equal(history.length, 1);
    assert.equal(history[0].fromDepartment.id, fromDept);
    assert.equal(history[0].toDepartment.id, toDept);
    assert.equal(history[0].actor.id, adminId);
    assert.equal(history[0].employee.id, target);

    assert.equal(
      (
        await request(`/users/${target}`, {
          method: 'PATCH',
          token: adminToken,
          body: {
            fullName: 'Смена ФИО Без Перевода',
            departmentId: toDept,
            role: 'ANALYST',
          },
        })
      ).status,
      200,
    );
    assert.equal((await historyFor(target, adminToken)).length, 1);
  });

  it('applies role changes to subsequent API requests immediately', async () => {
    const employeeId = createAccount({
      username: 'promoted_emp',
      role: 'EMPLOYEE',
    });
    const { accessToken } = await login('promoted_emp');
    assert.equal((await request('/users', { token: accessToken })).status, 403);
    assert.equal(
      (
        await request(`/users/${employeeId}`, {
          method: 'PATCH',
          token: adminToken,
          body: {
            fullName: 'Тестовый Сотрудник',
            departmentId: 1,
            role: 'ANALYST',
          },
        })
      ).status,
      200,
    );
    assert.equal((await request('/users', { token: accessToken })).status, 200);
  });

  it('protects the last active admin from demotion even when other admins are blocked or deleted', async () => {
    const peer = createAccount({ username: 'guard_peer', role: 'ADMIN' });
    sql(`UPDATE "User" SET "roleId" = (SELECT id FROM "Role" WHERE code = 'EMPLOYEE')
      WHERE "roleId" = (SELECT id FROM "Role" WHERE code = 'ADMIN') AND id NOT IN (${adminId}, ${peer});`);

    sql(`UPDATE "User" SET blocked = true WHERE id = ${peer};`);
    const blockedPeer = await request(`/users/${adminId}`, {
      method: 'PATCH',
      token: adminToken,
      body: { fullName: 'admin', departmentId: 1, role: 'EMPLOYEE' },
    });
    assert.equal(blockedPeer.status, 409);
    assert.equal(blockedPeer.body.message, LAST_ADMIN_MESSAGE);

    sql(
      `UPDATE "User" SET blocked = false, "deletedAt" = now() WHERE id = ${peer};`,
    );
    const deletedPeer = await request(`/users/${adminId}`, {
      method: 'PATCH',
      token: adminToken,
      body: { fullName: 'admin', departmentId: 1, role: 'EMPLOYEE' },
    });
    assert.equal(deletedPeer.status, 409);
    assert.equal(deletedPeer.body.message, LAST_ADMIN_MESSAGE);
  });

  it('allows demotion when another active admin remains', async () => {
    const peer = createAccount({
      username: 'second_active_admin',
      role: 'ADMIN',
    });
    const result = await request(`/users/${peer}`, {
      method: 'PATCH',
      token: adminToken,
      body: {
        fullName: 'Тестовый Сотрудник',
        departmentId: 1,
        role: 'EMPLOYEE',
      },
    });
    assert.equal(result.status, 200);
    assert.equal(result.body.role, 'EMPLOYEE');
  });

  it('serializes concurrent demotions of the last two active admins to one success and one 409', async () => {
    const first = createAccount({ username: 'conc_admin_a', role: 'ADMIN' });
    const second = createAccount({ username: 'conc_admin_b', role: 'ADMIN' });
    sql(`UPDATE "User" SET "roleId" = (SELECT id FROM "Role" WHERE code = 'EMPLOYEE')
      WHERE "roleId" = (SELECT id FROM "Role" WHERE code = 'ADMIN') AND id NOT IN (${first}, ${second});`);
    const firstToken = (await login('conc_admin_a')).accessToken;
    const secondToken = (await login('conc_admin_b')).accessToken;

    const results = await Promise.all([
      request(`/users/${first}`, {
        method: 'PATCH',
        token: firstToken,
        body: {
          fullName: 'Тестовый Сотрудник',
          departmentId: 1,
          role: 'EMPLOYEE',
        },
      }),
      request(`/users/${second}`, {
        method: 'PATCH',
        token: secondToken,
        body: {
          fullName: 'Тестовый Сотрудник',
          departmentId: 1,
          role: 'EMPLOYEE',
        },
      }),
    ]);
    const activeAdmins = Number(
      sql(`SELECT count(*) FROM "User" u JOIN "Role" r ON r.id = u."roleId"
        WHERE r.code = 'ADMIN' AND u.blocked = false AND u."deletedAt" IS NULL;`),
    );
    sql(
      `UPDATE "User" SET "roleId" = (SELECT id FROM "Role" WHERE code = 'ADMIN') WHERE id = ${adminId};`,
    );
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
    const rejected = results.find((r) => r.status === 409);
    assert.equal(rejected.body.message, LAST_ADMIN_MESSAGE);
    assert.equal(activeAdmins, 1);
  });
});
