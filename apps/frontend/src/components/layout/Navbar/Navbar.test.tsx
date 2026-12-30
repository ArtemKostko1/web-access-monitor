// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { MantineProvider } from '@mantine/core';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { Navbar } from './Navbar';
import styles from './Navbar.module.css';

const cssText = readFileSync(
  resolve(process.cwd(), 'src/components/layout/Navbar/Navbar.module.css'),
  'utf8',
);

Object.defineProperty(window, 'matchMedia', {
  value: () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }),
  writable: true,
});

afterEach(cleanup);

function ruleBody(className: string, pseudo = ''): string {
  const pattern = new RegExp(
    `(?:^|\\n)\\s*\\.${className}${pseudo}\\s*\\{([^}]*)\\}`,
  );
  const match = cssText.match(pattern);
  expect(match, `CSS rule .${className}${pseudo} must exist`).not.toBeNull();
  return match?.[1] ?? '';
}

function declaration(body: string, property: string): string | undefined {
  const match = body.match(new RegExp(`(?:^|;)\\s*${property}\\s*:\\s*([^;]+)`));
  return match?.[1].trim();
}

it('переносит выделение на пункт меню при клике', async () => {
  render(
    <MantineProvider>
      <MemoryRouter initialEntries={['/departments']}>
        <Navbar opened={false} onClose={vi.fn()} role="ADMIN" />
      </MemoryRouter>
    </MantineProvider>,
  );

  const departments = screen.getByRole('link', { name: 'Подразделения' });
  const domains = screen.getByRole('link', { name: 'Домены' });
  expect(departments).toHaveAttribute('aria-current', 'page');
  expect(domains).not.toHaveAttribute('aria-current', 'page');

  await userEvent.click(domains);

  expect(domains).toHaveAttribute('aria-current', 'page');
  expect(domains).toHaveClass(styles.active!);
  expect(departments).not.toHaveAttribute('aria-current', 'page');
});

it('задаёт выделение на всю ширину без внешних отступов и отличающийся фон при наведении', () => {
  const desktop = ruleBody('desktop');
  expect(declaration(desktop, 'padding') ?? '0').toBe('0');

  const link = ruleBody('link');
  expect(declaration(link, 'border-radius') ?? '0').toBe('0');

  const hoverBg = declaration(ruleBody('link', ':hover'), 'background-color');
  const activeBg = declaration(ruleBody('active'), 'background-color');
  expect(hoverBg).toBeTruthy();
  expect(activeBg).toBeTruthy();
  expect(hoverBg).not.toBe(activeBg);
  expect(hoverBg).toContain('blue');
  expect(activeBg).toContain('blue');
});

it('анимирует выделение и смену заливки', () => {
  expect(declaration(ruleBody('link'), 'transition')).toContain(
    'background-color',
  );
  expect(declaration(ruleBody('active'), 'animation')).toBeTruthy();
  expect(cssText).toContain('@keyframes');
});
