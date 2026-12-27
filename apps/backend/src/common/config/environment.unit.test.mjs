import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { jwtSecret } from '../../../dist/common/config/environment.js';

const originalSecret = process.env.JWT_SECRET;

afterEach(() => {
  if (originalSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = originalSecret;
});

describe('jwtSecret', () => {
  it('rejects a missing or empty secret', () => {
    delete process.env.JWT_SECRET;
    assert.throws(jwtSecret, /JWT_SECRET must be set/);
    process.env.JWT_SECRET = '';
    assert.throws(jwtSecret, /JWT_SECRET must be set/);
  });

  it('accepts a nonempty secret without a minimum length', () => {
    process.env.JWT_SECRET = 'short';
    assert.equal(jwtSecret(), 'short');
  });

  it('loads the repository .env when started from the backend directory', () => {
    const root = mkdtempSync(join(process.cwd(), '.env-test-'));
    try {
      const backend = join(root, 'apps', 'backend');
      const configDir = join(backend, 'dist', 'common', 'config');
      mkdirSync(configDir, { recursive: true });
      writeFileSync(join(root, '.env'), 'JWT_SECRET=test-value\n');
      writeFileSync(join(root, 'package.json'), '{"type":"module"}');
      const configFile = join(configDir, 'environment.js');
      copyFileSync(resolve('dist/common/config/environment.js'), configFile);

      const env = { ...process.env };
      delete env.JWT_SECRET;
      const result = spawnSync(
        process.execPath,
        [
          '--input-type=module',
          '-e',
          `import { jwtSecret } from ${JSON.stringify(pathToFileURL(configFile).href)}; if (jwtSecret() !== 'test-value') process.exit(1);`,
        ],
        { cwd: backend, env, encoding: 'utf8' },
      );
      assert.equal(result.status, 0, result.stderr);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
