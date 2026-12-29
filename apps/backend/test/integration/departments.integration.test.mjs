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

describe('department management with PostgreSQL', { timeout: 120000 }, () => {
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

  it('enforces active department names case-insensitively under concurrent requests', async () => {
    const token = (await login()).body.accessToken;
    const create = (name) =>
      request('/departments', { method: 'POST', token, body: { name } });
    const results = await Promise.all([
      create('  Уникальный Отдел  '),
      create('уникальный отдел'),
    ]);
    assert.deepEqual(results.map((result) => result.status).sort(), [201, 409]);
    const created = results.find((result) => result.status === 201);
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
        input: "INSERT INTO departments (name) VALUES (E'\\tLegacy Name\\t');",
        stdio: 'pipe',
      },
    );
    assert.equal((await create('legacy name')).status, 409);
    const other = await create('Другой уникальный отдел');
    assert.equal(
      (
        await request(`/departments/${other.body.id}`, {
          method: 'PATCH',
          token,
          body: { name: ' уникальный отдел ' },
        })
      ).status,
      409,
    );
    assert.equal(
      (
        await request(`/departments/${created.body.id}`, {
          method: 'DELETE',
          token,
        })
      ).status,
      204,
    );
    const reused = await create('уникальный отдел');
    assert.equal(reused.status, 201);
    assert.notEqual(reused.body.id, created.body.id);
  });

  it('creates, renames and deletes departments through the API', async () => {
    const token = (await login()).body.accessToken;
    assert.equal(
      (
        await request('/departments', {
          method: 'POST',
          body: { name: 'Test' },
        })
      ).status,
      401,
    );
    for (const name of ['', '   ', 'first\nsecond']) {
      assert.equal(
        (
          await request('/departments', {
            method: 'POST',
            token,
            body: { name },
          })
        ).status,
        400,
      );
    }
    const created = await request('/departments', {
      method: 'POST',
      token,
      body: { name: '  Новый отдел  ' },
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.name, 'Новый отдел');
    const id = created.body.id;
    const updated = await request(`/departments/${id}`, {
      method: 'PATCH',
      token,
      body: { name: 'Новый отдел 2' },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.name, 'Новый отдел 2');
    assert.ok(
      (await request('/departments', { token })).body.some(
        (item) => item.id === id && item.name === 'Новый отдел 2',
      ),
    );
    assert.equal(
      (await request(`/departments/${id}`, { method: 'DELETE', token })).status,
      204,
    );
    assert.equal(
      (await request('/departments', { token })).body.some(
        (item) => item.id === id,
      ),
      false,
    );
    assert.equal(
      (
        await request('/users', {
          method: 'POST',
          token,
          body: {
            fullName: 'Test User',
            username: 'deleted-dept',
            role: 'EMPLOYEE',
            departmentId: id,
          },
        })
      ).status,
      400,
    );
    const stored = docker([
      'exec',
      container,
      'psql',
      '-U',
      'postgres',
      '-d',
      'auth_test',
      '-At',
      '-c',
      `SELECT ("deletedAt" IS NOT NULL)::text FROM departments WHERE id = ${id}`,
    ]).trim();
    assert.equal(stored, 'true');
    assert.equal(
      (await request(`/departments/${id}`, { method: 'DELETE', token })).status,
      404,
    );
    assert.equal(
      (
        await request(`/departments/${id}`, {
          method: 'PATCH',
          token,
          body: { name: 'X' },
        })
      ).status,
      404,
    );
    assert.equal(
      (await request('/departments/0', { method: 'DELETE', token })).status,
      400,
    );
    assert.equal(
      (await request('/departments/1', { method: 'DELETE', token })).status,
      409,
    );
  });
  it('filters, sorts and pages active employees and enforces roles', async () => {
    const passwordHash = hashSync('password123', 4);
    const sql = `INSERT INTO "User" ("fullName", "username", "passwordHash", "roleId", "departmentId", "updatedAt", "blocked", "deletedAt")
      SELECT v.name, v.username, '${passwordHash}', r.id, 1, now(), v.blocked, v.deleted
      FROM (VALUES ('Иван Зета', 'alpha', 'ANALYST', false, NULL::timestamp), ('Иван Альфа', 'beta', 'ANALYST', false, NULL::timestamp), ('Иван Удалён', 'deleted-user', 'ANALYST', false, now()), ('Работник', 'worker', 'EMPLOYEE', false, NULL::timestamp), ('Иван Блок', 'blocked-user', 'ANALYST', true, NULL::timestamp)) AS v(name, username, role, blocked, deleted)
      JOIN "Role" r ON r.code::text = v.role`;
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
      { input: sql, stdio: 'pipe' },
    );
    const token = (await login()).body.accessToken;
    const unsorted = await request(
      '/users?fullName=Иван&role=ANALYST&blocked=false',
      { token },
    );
    assert.equal(unsorted.body.items.length, 2);
    assert.ok(unsorted.body.items[0].id < unsorted.body.items[1].id);
    const params =
      'fullName=Иван&departmentId=1&role=ANALYST&blocked=false&sortBy=username&order=desc&pageSize=1';
    const first = await request(`/users?${params}&page=1`, { token });
    assert.equal(first.status, 200);
    assert.equal(first.body.total, 2);
    assert.equal(first.body.items[0].username, 'beta');
    assert.equal(first.body.items[0].departmentId, 1);
    assert.ok(first.body.items[0].department);
    assert.equal(first.body.items[0].roleTitle, 'Аналитик');
    assert.equal('passwordHash' in first.body.items[0], false);
    const second = await request(`/users?${params}&page=2`, { token });
    assert.equal(second.body.items[0].username, 'alpha');
    assert.equal(second.body.page, 2);
    assert.equal(
      (await request('/users?username=alpha', { token })).body.total,
      1,
    );
    const exact = await request('/users?usernameExact=alpha', { token });
    assert.equal(exact.status, 200);
    assert.deepEqual(
      exact.body.items.map((user) => user.username),
      ['alpha'],
    );
    const noPartial = await request('/users?usernameExact=alp', { token });
    assert.equal(noPartial.body.total, 0);
    assert.equal(
      (await request('/users?username=alp', { token })).body.total,
      1,
    );
    assert.equal(
      (await request('/users?username=ALP&usernameExact=alpha', { token })).body
        .total,
      1,
    );
    assert.equal(
      (await request('/users?username=alp&usernameExact=ALPHA', { token })).body
        .total,
      0,
    );
    assert.equal(
      (await request('/users?blocked=invalid', { token })).status,
      400,
    );
    assert.equal(
      (await request('/users?sortBy=invalid', { token })).status,
      400,
    );
    const adminRole = await request('/auth/me', { token });
    assert.deepEqual(adminRole.body, { role: 'ADMIN' });
    assert.equal((await request('/auth/me')).status, 401);
    const analyst = (await login('alpha')).body.accessToken;
    const employee = (await login('worker')).body.accessToken;
    assert.deepEqual((await request('/auth/me', { token: analyst })).body, {
      role: 'ANALYST',
    });
    assert.deepEqual((await request('/auth/me', { token: employee })).body, {
      role: 'EMPLOYEE',
    });
    assert.equal(
      (await request('/departments', { token: analyst })).status,
      200,
    );
    assert.equal(
      (await request('/departments', { token: employee })).status,
      403,
    );
    assert.equal(
      (
        await request('/departments', {
          method: 'POST',
          token: analyst,
          body: { name: 'Недопустимо' },
        })
      ).status,
      403,
    );
    for (const restrictedToken of [analyst, employee]) {
      assert.equal(
        (await request('/departments/1/employees', { token: restrictedToken }))
          .status,
        403,
      );
      assert.equal(
        (
          await request('/departments/1', {
            method: 'DELETE',
            token: restrictedToken,
            body: { transfers: [] },
          })
        ).status,
        403,
      );
      assert.equal(
        (
          await request('/departments', {
            method: 'POST',
            token: restrictedToken,
            body: { name: 'Недопустимый отдел' },
          })
        ).status,
        403,
      );
      assert.equal(
        (
          await request('/departments/1', {
            method: 'PATCH',
            token: restrictedToken,
            body: { name: 'Недопустимое название' },
          })
        ).status,
        403,
      );
    }
    const roles = await request('/roles', { token: analyst });
    assert.equal(roles.status, 200);
    assert.deepEqual(
      roles.body.map(({ code, title }) => [code, title]),
      [
        ['ADMIN', 'Администратор'],
        ['ANALYST', 'Аналитик'],
        ['EMPLOYEE', 'Сотрудник'],
      ],
    );
    assert.equal((await request('/roles', { token: employee })).status, 403);
    assert.equal((await request('/roles')).status, 401);
    assert.equal((await request('/users', { token: analyst })).status, 200);
    assert.equal((await request('/users', { token: employee })).status, 403);
    assert.equal((await request('/users')).status, 401);
  });
  it('moves active employees and retains deleted employees when deleting a department', async () => {
    const token = (await login()).body.accessToken;
    const source = (
      await request('/departments', {
        method: 'POST',
        token,
        body: { name: 'Переводы источник' },
      })
    ).body;
    const target = (
      await request('/departments', {
        method: 'POST',
        token,
        body: { name: 'Переводы цель' },
      })
    ).body;
    const employee = (
      await request('/users', {
        method: 'POST',
        token,
        body: {
          fullName: 'Переводимый сотрудник',
          username: 'transfer-test',
          role: 'EMPLOYEE',
          departmentId: source.id,
        },
      })
    ).body;
    docker([
      'exec',
      container,
      'psql',
      '-U',
      'postgres',
      '-d',
      'auth_test',
      '-c',
      `UPDATE "User" SET blocked = true WHERE id = ${employee.id}; INSERT INTO "User" ("fullName", "username", "passwordHash", "roleId", "departmentId", "updatedAt", "deletedAt") SELECT 'Удалённый', 'old-transfer', 'hash', id, ${source.id}, now(), now() FROM "Role" WHERE code = 'EMPLOYEE'`,
    ]);
    const employees = await request(`/departments/${source.id}/employees`, {
      token,
    });
    assert.equal(employees.status, 200);
    assert.equal(employees.body.length, 1);
    assert.equal(employees.body[0].id, employee.id);
    assert.equal(employees.body[0].roleTitle, 'Сотрудник');
    assert.equal(employees.body[0].blocked, true);
    assert.equal(
      (
        await request(`/departments/${source.id}`, {
          method: 'DELETE',
          token,
          body: { transfers: [] },
        })
      ).status,
      409,
    );
    assert.equal(
      (
        await request(`/departments/${source.id}`, {
          method: 'DELETE',
          token,
          body: {
            transfers: [{ employeeId: employee.id, departmentId: source.id }],
          },
        })
      ).status,
      409,
    );
    assert.equal(
      (await request(`/users?usernameExact=transfer-test`, { token })).body
        .items[0].departmentId,
      source.id,
    );
    docker([
      'exec',
      container,
      'psql',
      '-v',
      'ON_ERROR_STOP=1',
      '-U',
      'postgres',
      '-d',
      'auth_test',
      '-c',
      `CREATE FUNCTION reject_transfer_history() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'test rollback'; END; $$; CREATE TRIGGER reject_transfer BEFORE INSERT ON "DepartmentTransfer" FOR EACH ROW EXECUTE FUNCTION reject_transfer_history();`,
    ]);
    assert.equal(
      (
        await request(`/departments/${source.id}`, {
          method: 'DELETE',
          token,
          body: {
            transfers: [{ employeeId: employee.id, departmentId: target.id }],
          },
        })
      ).status,
      500,
    );
    assert.equal(
      (await request(`/users?usernameExact=transfer-test`, { token })).body
        .items[0].departmentId,
      source.id,
    );
    assert.ok(
      (await request('/departments', { token })).body.some(
        (item) => item.id === source.id,
      ),
    );
    docker([
      'exec',
      container,
      'psql',
      '-v',
      'ON_ERROR_STOP=1',
      '-U',
      'postgres',
      '-d',
      'auth_test',
      '-c',
      'DROP TRIGGER reject_transfer ON "DepartmentTransfer"; DROP FUNCTION reject_transfer_history();',
    ]);
    assert.equal(
      (
        await request(`/departments/${source.id}`, {
          method: 'DELETE',
          token,
          body: {
            transfers: [{ employeeId: employee.id, departmentId: target.id }],
          },
        })
      ).status,
      204,
    );
    const moved = await request(`/users?usernameExact=transfer-test`, {
      token,
    });
    assert.equal(moved.body.items[0].departmentId, target.id);
    const history = docker([
      'exec',
      container,
      'psql',
      '-U',
      'postgres',
      '-d',
      'auth_test',
      '-At',
      '-c',
      `SELECT "employeeId", "fromDepartmentId", "toDepartmentId", "actorId", ("transferredAt" IS NOT NULL)::text FROM "DepartmentTransfer" WHERE "employeeId" = ${employee.id}`,
    ]).trim();
    assert.equal(history, `${employee.id}|${source.id}|${target.id}|1|true`);
    const deletedDepartment = docker([
      'exec',
      container,
      'psql',
      '-U',
      'postgres',
      '-d',
      'auth_test',
      '-At',
      '-c',
      `SELECT "departmentId" FROM "User" WHERE username = 'old-transfer'`,
    ]).trim();
    assert.equal(deletedDepartment, String(source.id));
  });
  it('immediately transfers selected employees and records their history', async () => {
    const token = (await login()).body.accessToken;
    const source = (
      await request('/departments', {
        method: 'POST',
        token,
        body: { name: 'Немедленный перевод' },
      })
    ).body;
    const target = (
      await request('/departments', {
        method: 'POST',
        token,
        body: { name: 'Новое подразделение' },
      })
    ).body;
    const employee = (
      await request('/users', {
        method: 'POST',
        token,
        body: {
          fullName: 'Новый перевод',
          username: 'immediate-transfer',
          role: 'EMPLOYEE',
          departmentId: source.id,
        },
      })
    ).body;
    const path = `/departments/${source.id}/transfers`;
    const send = (body, currentToken = token) =>
      request(path, { method: 'POST', token: currentToken, body });
    assert.equal(
      (
        await send({
          employeeIds: [employee.id, employee.id],
          departmentId: target.id,
        })
      ).status,
      400,
    );
    assert.equal(
      (await send({ employeeIds: [employee.id], departmentId: source.id }))
        .status,
      409,
    );
    assert.equal(
      (
        await send(
          { employeeIds: [employee.id], departmentId: target.id },
          (await login('alpha')).body.accessToken,
        )
      ).status,
      403,
    );
    assert.equal(
      (await send({ employeeIds: [employee.id], departmentId: target.id }))
        .status,
      204,
    );
    assert.equal(
      (await request('/users?usernameExact=immediate-transfer', { token })).body
        .items[0].departmentId,
      target.id,
    );
    assert.deepEqual(
      (await request(`/departments/${source.id}/employees`, { token })).body,
      [],
    );
    const history = docker([
      'exec',
      container,
      'psql',
      '-U',
      'postgres',
      '-d',
      'auth_test',
      '-At',
      '-c',
      `SELECT "fromDepartmentId", "toDepartmentId", "actorId" FROM "DepartmentTransfer" WHERE "employeeId" = ${employee.id}`,
    ]).trim();
    assert.equal(history, `${source.id}|${target.id}|1`);
    assert.equal(
      (await send({ employeeIds: [employee.id], departmentId: target.id }))
        .status,
      409,
    );
    assert.equal(
      (
        await request(`/departments/${source.id}`, {
          method: 'DELETE',
          token,
          body: { transfers: [] },
        })
      ).status,
      204,
    );
    const historyResponse = await request('/departments/transfers/history', {
      token,
    });
    assert.equal(historyResponse.status, 200);
    const entry = historyResponse.body.find(
      (item) => item.employee.id === employee.id,
    );
    assert.deepEqual(entry.employee, {
      id: employee.id,
      fullName: 'Новый перевод',
      username: 'immediate-transfer',
    });
    assert.deepEqual(entry.fromDepartment, source);
    assert.deepEqual(entry.toDepartment, target);
    assert.equal(entry.actor.username, 'admin');
    assert.ok(!Number.isNaN(Date.parse(entry.transferredAt)));
    assert.equal((await request('/departments/transfers/history')).status, 401);
    assert.equal(
      (
        await request('/departments/transfers/history', {
          token: (await login('alpha')).body.accessToken,
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await request('/departments/transfers/history', {
          token: (await login('worker')).body.accessToken,
        })
      ).status,
      403,
    );
  });
  it('does not strand an employee when creation races department deletion', async () => {
    const token = (await login()).body.accessToken;
    const source = (
      await request('/departments', {
        method: 'POST',
        token,
        body: { name: 'Параллельное удаление' },
      })
    ).body;
    const [deletion, creation] = await Promise.all([
      request(`/departments/${source.id}`, {
        method: 'DELETE',
        token,
        body: { transfers: [] },
      }),
      request('/users', {
        method: 'POST',
        token,
        body: {
          fullName: 'Новый сотрудник',
          username: 'concurrent-user',
          role: 'EMPLOYEE',
          departmentId: source.id,
        },
      }),
    ]);
    assert.ok(
      (deletion.status === 204 && creation.status === 400) ||
        (deletion.status === 409 && creation.status === 201),
      `delete=${deletion.status}, create=${creation.status}`,
    );
    const listed = (await request('/departments', { token })).body.some(
      (item) => item.id === source.id,
    );
    assert.equal(listed, creation.status === 201);
  });
  it('creates and renames resource categories with normalized unique names', async () => {
    const token = (await login()).body.accessToken;
    const create = (name) =>
      request('/categories', { method: 'POST', token, body: { name } });
    const created = await create('  News  ');
    assert.equal(created.status, 201);
    assert.equal(created.body.name, 'News');
    assert.equal((await create('news')).status, 409);
    const renamed = await request(`/categories/${created.body.id}`, {
      method: 'PATCH',
      token,
      body: { name: ' Media ' },
    });
    assert.equal(renamed.status, 200);
    assert.equal(renamed.body.id, created.body.id);
    assert.equal(renamed.body.name, 'Media');
  });

  it('protects the system category and enforces category access', async () => {
    const token = (await login()).body.accessToken;
    const list = await request('/categories', { token });
    const system = list.body.find((item) => item.isSystem);
    assert.equal(
      system.name,
      '\u041d\u0435 \u043e\u043f\u0440\u0435\u0434\u0435\u043b\u0435\u043d\u043e',
    );
    assert.equal(
      (
        await request(`/categories/${system.id}`, {
          method: 'PATCH',
          token,
          body: { name: 'Changed' },
        })
      ).status,
      409,
    );
    assert.notEqual(
      (await request(`/categories/${system.id}`, { method: 'DELETE', token }))
        .status,
      204,
    );
    assert.equal((await request('/categories')).status, 401);
    for (const role of ['ANALYST', 'EMPLOYEE']) {
      const passwordHash = hashSync('password123', 4);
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
          input: `INSERT INTO "User" ("fullName", "username", "passwordHash", "roleId", "departmentId", "updatedAt") SELECT '${role}', 'category-${role}', '${passwordHash}', id, 1, now() FROM "Role" WHERE code = '${role}'`,
          stdio: 'pipe',
        },
      );
      const restricted = (await login(`category-${role}`)).body.accessToken;
      assert.equal(
        (await request('/categories', { token: restricted })).status,
        role === 'ANALYST' ? 200 : 403,
      );
      assert.equal(
        (
          await request('/categories', {
            method: 'POST',
            token: restricted,
            body: { name: 'Denied' },
          })
        ).status,
        403,
      );
      assert.equal(
        (
          await request(`/categories/${system.id}`, {
            method: 'PATCH',
            token: restricted,
            body: { name: 'Denied' },
          })
        ).status,
        403,
      );
    }
  });
  it('rejects concurrent duplicate category names and invalid input', async () => {
    const token = (await login()).body.accessToken;
    const create = (name) =>
      request('/categories', { method: 'POST', token, body: { name } });
    assert.deepEqual(
      (await Promise.all([create('Concurrent'), create(' concurrent ')]))
        .map((r) => r.status)
        .sort(),
      [201, 409],
    );
    assert.equal((await create('   ')).status, 400);
    assert.equal((await create('first\nsecond')).status, 400);
  });
});
