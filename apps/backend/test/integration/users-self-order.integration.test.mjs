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

async function request(path, { token } = {}) {
  const response = await fetch(base + path, {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
  return { status: response.status, body: await response.json() };
}

describe(
  'self account pinned on every users page with PostgreSQL',
  { timeout: 120000 },
  () => {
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
            [
              resolve('node_modules/prisma/build/index.js'),
              'migrate',
              'deploy',
            ],
            { env: process.env, stdio: 'pipe' },
          );
          break;
        } catch (error) {
          if (attempt === 5) throw error;
          await delay(1000);
        }
      }
      sql(`INSERT INTO "User" ("fullName", "username", "passwordHash", "roleId", "departmentId", "mustChangePassword", "updatedAt")
      SELECT 'Яснов Админ', 'self_admin', '${passwordHash}', id, 1, false, now() FROM "Role" WHERE "code" = 'ADMIN';`);
      adminId = Number(
        sql(`SELECT id FROM "User" WHERE username = 'self_admin';`),
      );
      for (let index = 1; index <= 6; index++) {
        sql(`INSERT INTO "User" ("fullName", "username", "passwordHash", "roleId", "departmentId", "mustChangePassword", "updatedAt")
        SELECT 'Альфа Сотрудник ${index}', 'worker_0${index}', '${passwordHash}', id, 1, false, now() FROM "Role" WHERE "code" = 'EMPLOYEE';`);
      }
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
      const login = await fetch(`${base}/auth/login`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-requested-with': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          username: 'self_admin',
          password: 'password123',
        }),
      });
      adminToken = (await login.json()).accessToken;
    });

    after(async () => {
      try {
        await app?.close();
      } finally {
        if (started) docker(['rm', '-f', container], { stdio: 'pipe' });
      }
    });

    it('puts own row first on every page even against sort order and fills remaining pageSize slots', async () => {
      const seenOthers = [];
      const page1 = await request(
        '/users?pageSize=3&sortBy=fullName&order=asc&page=1',
        { token: adminToken },
      );
      assert.equal(page1.status, 200);
      assert.equal(page1.body.total, 7);
      assert.equal(page1.body.pages, 3);
      assert.equal(page1.body.items.length, 3);
      assert.equal(page1.body.items[0].id, adminId);
      for (const item of page1.body.items.slice(1)) seenOthers.push(item.id);

      const page2 = await request(
        '/users?pageSize=3&sortBy=fullName&order=asc&page=2',
        { token: adminToken },
      );
      assert.equal(page2.body.items.length, 3);
      assert.equal(page2.body.items[0].id, adminId);
      for (const item of page2.body.items.slice(1)) seenOthers.push(item.id);

      const page3 = await request(
        '/users?pageSize=3&sortBy=fullName&order=asc&page=3',
        { token: adminToken },
      );
      assert.equal(page3.body.items[0].id, adminId);
      assert.equal(page3.body.items.length, 3);
      for (const item of page3.body.items.slice(1)) seenOthers.push(item.id);

      assert.equal(seenOthers.length, 6);
      assert.equal(new Set(seenOthers).size, 6);
    });

    it('omits pinned self row when it does not match current filters and paginates normally', async () => {
      const filtered = await request('/users?role=EMPLOYEE&pageSize=3&page=2', {
        token: adminToken,
      });
      assert.equal(filtered.status, 200);
      assert.equal(filtered.body.total, 6);
      assert.equal(filtered.body.pages, 2);
      assert.equal(filtered.body.items.length, 3);
      assert.ok(filtered.body.items.every((item) => item.id !== adminId));

      const selfMatch = await request(
        '/users?username=self_admin&pageSize=3&page=1',
        { token: adminToken },
      );
      assert.equal(selfMatch.body.total, 1);
      assert.equal(selfMatch.body.pages, 1);
      assert.deepEqual(
        selfMatch.body.items.map((item) => item.id),
        [adminId],
      );
    });

    it('keeps every page within pageSize=1 without losing rows and returns empty items past last page', async () => {
      const seen = [];
      for (let page = 1; page <= 7; page++) {
        const result = await request(
          `/users?pageSize=1&sortBy=fullName&order=asc&page=${page}`,
          { token: adminToken },
        );
        assert.equal(result.status, 200);
        assert.equal(result.body.total, 7);
        assert.equal(result.body.pages, 7);
        assert.equal(result.body.items.length, 1, `page ${page}`);
        seen.push(result.body.items[0].id);
      }
      assert.equal(new Set(seen).size, 7);
      assert.ok(seen.includes(adminId));

      const beyond = await request(
        '/users?pageSize=3&sortBy=fullName&order=asc&page=4',
        { token: adminToken },
      );
      assert.equal(beyond.body.pages, 3);
      assert.deepEqual(beyond.body.items, []);
    });
  },
);
