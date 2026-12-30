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

describe('domain management with PostgreSQL', { timeout: 120000 }, () => {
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
  it('normalizes domains and rejects concurrent duplicates', async () => {
    const token = (await login()).body.accessToken;
    const create = (name) =>
      request('/domains', { method: 'POST', token, body: { name } });
    const results = await Promise.all([
      create('https://www.Example.com:443/path?q=1'),
      create('example.com'),
    ]);
    assert.deepEqual(results.map((result) => result.status).sort(), [201, 409]);
    const list = await request('/domains', { token });
    assert.equal(list.status, 200);
    assert.equal(list.body.items[0].name, 'example.com');
  });
  it('validates, filters, edits and soft deletes domains', async () => {
    const token = (await login()).body.accessToken;
    const create = (name, categoryId) =>
      request('/domains', {
        method: 'POST',
        token,
        body: { name, ...(categoryId && { categoryId }) },
      });
    for (const name of [
      'localhost',
      '127.0.0.1',
      'ftp://example.com',
      'https://bad host',
      'https:///example.com',
      'http:////example.com',
      'http://[::1]',
    ])
      assert.equal((await create(name)).status, 400, name);
    const category = await request('/categories', {
      method: 'POST',
      token,
      body: { name: 'Новости' },
    });
    const created = await create('https://www.пример.рф/a', category.body.id);
    assert.equal(created.status, 201);
    assert.equal(created.body.name, 'пример.рф');
    assert.equal(created.body.category.name, 'Новости');
    const duplicate = await create('xn--e1afmkfd.xn--p1ai');
    assert.equal(duplicate.status, 409);
    assert.match(duplicate.body.message, /Новости/);
    const filtered = await request(
      `/domains?categoryId=${category.body.id}&search=рим`,
      { token },
    );
    assert.equal(filtered.body.total, 1);
    const changed = await request(`/domains/${created.body.id}`, {
      method: 'PATCH',
      token,
      body: { name: 'new.example', categoryId: category.body.id },
    });
    assert.equal(changed.body.name, 'new.example');
    assert.equal(
      (
        await request(`/domains/${created.body.id}`, {
          method: 'DELETE',
          token,
        })
      ).status,
      204,
    );
    const recreated = await create('new.example');
    assert.equal(recreated.status, 201);
    assert.notEqual(recreated.body.id, created.body.id);
    assert.equal(recreated.body.category.name, 'Не определено');
  });
  it('sorts and paginates domains on the server', async () => {
    const token = (await login()).body.accessToken;
    await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        request('/domains', {
          method: 'POST',
          token,
          body: { name: `page${String(i).padStart(2, '0')}.example` },
        }),
      ),
    );
    const first = await request(
      '/domains?search=page&sort=name&direction=desc&page=1&limit=10',
      { token },
    );
    const second = await request(
      '/domains?search=page&sort=name&direction=desc&page=2&limit=10',
      { token },
    );
    assert.equal(first.body.total, 12);
    assert.equal(first.body.items.length, 10);
    assert.equal(first.body.items[0].name, 'page11.example');
    assert.deepEqual(
      second.body.items.map((item) => item.name),
      ['page01.example', 'page00.example'],
    );
    assert.equal((await request('/domains?limit=20', { token })).status, 400);
  });
  it('supports 15 domains per page without changing the existing API default', async () => {
    const token = (await login()).body.accessToken;
    await Promise.all(
      Array.from({ length: 17 }, (_, index) =>
        request('/domains', {
          method: 'POST',
          token,
          body: { name: `rowsize${String(index).padStart(2, '0')}.example` },
        }),
      ),
    );
    const first = await request('/domains?search=rowsize&limit=15&page=1', {
      token,
    });
    const second = await request('/domains?search=rowsize&limit=15&page=2', {
      token,
    });
    const defaultPage = await request('/domains?search=rowsize', { token });
    assert.equal(first.status, 200);
    assert.equal(first.body.total, 17);
    assert.equal(first.body.items.length, 15);
    assert.equal(second.status, 200);
    assert.equal(second.body.items.length, 2);
    assert.equal(defaultPage.body.items.length, 10);
    for (const limit of [10, 25, 50]) {
      assert.equal(
        (await request(`/domains?search=rowsize&limit=${limit}`, { token }))
          .status,
        200,
      );
    }
  });
  it('enforces access for analysts and employees', async () => {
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
        input: `INSERT INTO "User" ("fullName", "username", "passwordHash", "roleId", "departmentId", "updatedAt") SELECT code::text, lower(code::text), '${passwordHash}', id, 1, now() FROM "Role" WHERE code IN ('ANALYST', 'EMPLOYEE');`,
        stdio: 'pipe',
      },
    );
    const analyst = (await login('analyst')).body.accessToken;
    const employee = (await login('employee')).body.accessToken;
    assert.equal((await request('/domains', { token: analyst })).status, 200);
    assert.equal((await request('/domains', { token: employee })).status, 403);
    for (const token of [analyst, employee])
      assert.equal(
        (
          await request('/domains', {
            method: 'POST',
            token,
            body: { name: 'role.example' },
          })
        ).status,
        403,
      );
  });
  it('reassigns active domains when deleting a category', async () => {
    const token = (await login()).body.accessToken;
    const createCategory = async (name) =>
      (await request('/categories', { method: 'POST', token, body: { name } }))
        .body;
    const source = await createCategory('Удаляемая категория');
    const replacement = await createCategory('Новая категория');
    await request('/domains', {
      method: 'POST',
      token,
      body: { name: 'reassigned.example', categoryId: source.id },
    });
    assert.equal(
      (
        await request(`/categories/${source.id}`, {
          method: 'DELETE',
          token,
          body: { replacementCategoryId: replacement.id },
        })
      ).status,
      204,
    );
    const domains = await request('/domains?search=reassigned', { token });
    assert.equal(domains.body.items[0].category.id, replacement.id);
    assert.equal(
      (await request('/categories', { token })).body.some(
        (item) => item.id === source.id,
      ),
      false,
    );
  });

  it('defaults the replacement and protects categories and roles', async () => {
    const token = (await login()).body.accessToken;
    const source = (
      await request('/categories', {
        method: 'POST',
        token,
        body: { name: 'По умолчанию' },
      })
    ).body;
    await request('/domains', {
      method: 'POST',
      token,
      body: { name: 'default-category.example', categoryId: source.id },
    });
    const system = (await request('/categories', { token })).body.find(
      (item) => item.isSystem,
    );
    assert.equal(
      (await request(`/categories/${system.id}`, { method: 'DELETE', token }))
        .status,
      409,
    );
    assert.equal(
      (
        await request(`/categories/${source.id}`, {
          method: 'DELETE',
          token,
          body: { replacementCategoryId: source.id },
        })
      ).status,
      400,
    );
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
        input: `INSERT INTO "User" ("fullName", "username", "passwordHash", "roleId", "departmentId", "updatedAt") SELECT code::text, lower(code::text), '${passwordHash}', id, 1, now() FROM "Role" WHERE code IN ('ANALYST', 'EMPLOYEE') ON CONFLICT ("username") DO NOTHING;`,
        stdio: 'pipe',
      },
    );
    for (const role of ['analyst', 'employee']) {
      const roleToken = (await login(role)).body.accessToken;
      assert.equal(
        (
          await request(`/categories/${source.id}`, {
            method: 'DELETE',
            token: roleToken,
          })
        ).status,
        403,
      );
    }
    assert.equal(
      (await request(`/categories/${source.id}`, { method: 'DELETE', token }))
        .status,
      204,
    );
    assert.equal(
      (await request('/domains?search=default-category', { token })).body
        .items[0].category.id,
      system.id,
    );
  });
  it('rolls back domain reassignment if deletion fails', async () => {
    const token = (await login()).body.accessToken;
    const source = (
      await request('/categories', {
        method: 'POST',
        token,
        body: { name: 'Проверка транзакции' },
      })
    ).body;
    await request('/domains', {
      method: 'POST',
      token,
      body: { name: 'rollback.example', categoryId: source.id },
    });
    const sql = (statement) =>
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
        { input: statement, stdio: 'pipe' },
      );
    sql(
      `CREATE FUNCTION reject_category_delete() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.id = ${source.id} AND NEW."deletedAt" IS NOT NULL THEN RAISE EXCEPTION 'test rollback'; END IF; RETURN NEW; END $$; CREATE TRIGGER reject_category_delete BEFORE UPDATE ON resource_categories FOR EACH ROW EXECUTE FUNCTION reject_category_delete();`,
    );
    try {
      assert.equal(
        (await request(`/categories/${source.id}`, { method: 'DELETE', token }))
          .status,
        500,
      );
      assert.equal(
        (await request('/domains?search=rollback', { token })).body.items[0]
          .category.id,
        source.id,
      );
      assert.ok(
        (await request('/categories', { token })).body.some(
          (item) => item.id === source.id,
        ),
      );
    } finally {
      sql(
        'DROP TRIGGER reject_category_delete ON resource_categories; DROP FUNCTION reject_category_delete();',
      );
    }
  });
  it('classifies addresses using the nearest active domain and creates unknown domains concurrently', async () => {
    const { DomainsService } =
      await import('../../dist/modules/domains/domains.service.js');
    const domains = app.get(DomainsService);
    const token = (await login()).body.accessToken;
    const category = (
      await request('/categories', {
        method: 'POST',
        token,
        body: { name: 'Классификация' },
      })
    ).body;
    await request('/domains', {
      method: 'POST',
      token,
      body: { name: 'parent.example', categoryId: category.id },
    });
    const system = (await request('/categories', { token })).body.find(
      (item) => item.isSystem,
    );
    await request('/domains', {
      method: 'POST',
      token,
      body: { name: 'child.parent.example' },
    });
    assert.deepEqual(
      await domains.classify('https://other.parent.example/path'),
      { id: category.id, name: category.name },
    );
    assert.deepEqual(await domains.classify('child.parent.example'), {
      id: system.id,
      name: system.name,
    });
    assert.deepEqual(await domains.classify('not a domain'), {
      id: system.id,
      name: system.name,
    });
    const results = await Promise.all(
      Array.from({ length: 8 }, () =>
        domains.classify('https://new.example/path'),
      ),
    );
    assert.ok(results.every((result) => result.id === system.id));
    assert.equal(
      (await request('/domains?search=new.example', { token })).body.total,
      1,
    );
    assert.equal(
      (await request('/domains?search=other.parent.example', { token })).body
        .total,
      0,
    );
    const removable = (
      await request('/domains', {
        method: 'POST',
        token,
        body: { name: 'recreate.example' },
      })
    ).body;
    await request(`/domains/${removable.id}`, { method: 'DELETE', token });
    assert.deepEqual(await domains.classify('recreate.example'), {
      id: system.id,
      name: system.name,
    });
    const recreated = (
      await request('/domains?search=recreate.example', { token })
    ).body;
    assert.equal(recreated.total, 1);
    assert.notEqual(recreated.items[0].id, removable.id);
    const snapshot = await domains.classify('parent.example');
    await request(`/categories/${category.id}`, {
      method: 'PATCH',
      token,
      body: { name: 'Новое название' },
    });
    assert.equal(snapshot.name, 'Классификация');
  });
  it('returns domains in identifier order when sorting is cleared', async () => {
    const token = (await login()).body.accessToken;
    for (const name of ['zsort.example', 'asort.example'])
      await request('/domains', { method: 'POST', token, body: { name } });
    const result = await request('/domains?search=sort.example&sort=id', {
      token,
    });
    assert.deepEqual(
      result.body.items.map((item) => item.name),
      ['zsort.example', 'asort.example'],
    );
  });
});
