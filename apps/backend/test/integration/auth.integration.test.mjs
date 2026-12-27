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

async function request(path, { method = 'GET', body, token } = {}) {
  const response = await fetch(base + path, {
    method,
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body && JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: text && JSON.parse(text) };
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
    const sql = `INSERT INTO "User" ("username", "passwordHash", "roleId", "updatedAt")
      SELECT 'admin', '${passwordHash}', "id", now() FROM "Role" WHERE "code" = 'ADMIN';`;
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
      (await request('/users', { token: result.body.refreshToken })).status,
      401,
    );
    assert.equal((await request('/users', { token: 'invalid' })).status, 401);
    const jwt = new JwtService({ secret });
    const expired = jwt.sign({ sub: '1', type: 'access' }, { expiresIn: -1 });
    assert.equal((await request('/users', { token: expired })).status, 401);
  });

  it('rotates refresh tokens only once and revokes them on logout', async () => {
    const { body: first } = await login();
    const rotated = await request('/auth/refresh', {
      method: 'POST',
      body: { refreshToken: first.refreshToken },
    });
    assert.equal(rotated.status, 200);
    assert.equal(
      (
        await request('/auth/refresh', {
          method: 'POST',
          body: { refreshToken: first.refreshToken },
        })
      ).status,
      401,
    );
    assert.equal(
      (
        await request('/auth/logout', {
          method: 'POST',
          body: { refreshToken: rotated.body.refreshToken },
        })
      ).status,
      204,
    );
    assert.equal(
      (
        await request('/auth/refresh', {
          method: 'POST',
          body: { refreshToken: rotated.body.refreshToken },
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
      body: { username: 'analyst', password: 'password123', role: 'ANALYST' },
    });
    assert.equal(created.status, 201);
    const { body: analyst } = await login('analyst');
    assert.equal(
      (await request('/users', { token: analyst.accessToken })).status,
      403,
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
          body: { refreshToken: analyst.refreshToken },
        })
      ).status,
      401,
    );
    const unknown = await login('missing-user', 'wrong');
    const wrongPassword = await login('analyst', 'wrong');
    assert.equal(unknown.status, 401);
    assert.deepEqual(wrongPassword, unknown);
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
    const admins = users.body.filter((user) => user.username === 'ArtemKV');
    assert.equal(admins.length, 1);
    assert.equal(admins[0].role, 'ADMIN');
    assert.ok(Number.isInteger(admins[0].id) && admins[0].id > 1);
  });
});
