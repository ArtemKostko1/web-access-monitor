// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { MantineProvider } from '@mantine/core';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { Navbar } from './Navbar';
import styles from './Navbar.module.css';

const cssText = readFileSync(
  resolve(import.meta.dirname, 'Navbar.module.css'),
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

function ruleBody(selector: string): string {
  for (const match of cssText.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selectors = match[1].split(',').map((s) => s.trim());
    if (selectors.includes(selector)) return match[2];
  }
  throw new Error(`CSS rule ${selector} must exist`);
}

function declaration(body: string, property: string): string | undefined {
  const match = body.match(
    new RegExp(`(?:^|;)\\s*${property}\\s*:\\s*([^;]+)`),
  );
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

it('запускает анимацию выделения заново при повторном клике по активному пункту', async () => {
  render(
    <MantineProvider>
      <MemoryRouter initialEntries={['/departments']}>
        <Navbar opened={false} onClose={vi.fn()} role="ADMIN" />
      </MemoryRouter>
    </MantineProvider>,
  );

  const departments = screen.getByRole('link', { name: 'Подразделения' });
  const firstPulse = within(departments).getByTestId('nav-selection-pulse');

  await userEvent.click(departments);

  expect(within(departments).getByTestId('nav-selection-pulse')).not.toBe(
    firstPulse,
  );
});

it('задаёт выделение на всю ширину без внешних отступов и отличающийся фон при наведении', () => {
  const desktop = ruleBody('.desktop');
  expect(declaration(desktop, 'padding')).toBe('0');

  const link = ruleBody('.link');
  expect(declaration(link, 'border-radius')).toBe('0');

  const hoverBg = declaration(ruleBody('.link:hover'), 'background-color');
  const activeBg = declaration(ruleBody('.active'), 'background-color');
  expect(hoverBg).toBeTruthy();
  expect(activeBg).toBeTruthy();
  expect(hoverBg).not.toBe(activeBg);
  expect(hoverBg).toContain('blue');
  expect(activeBg).toContain('blue');
});

it('анимирует выделение и смену заливки', () => {
  expect(declaration(ruleBody('.link'), 'transition')).toContain(
    'background-color',
  );
  expect(declaration(ruleBody('.pulse'), 'animation')).toBeTruthy();
  expect(cssText).toContain('@keyframes');
});

it('оставляет индикатор выделения прозрачным после завершения анимации и без анимаций', () => {
  const pulse = ruleBody('.pulse');
  expect(declaration(pulse, 'opacity')).toBe('0');
  expect(declaration(pulse, 'animation')).not.toContain('forwards');
  expect(declaration(pulse, 'animation-fill-mode') ?? 'none').not.toBe(
    'forwards',
  );

  const endFrame = cssText.match(/\bto\s*\{([^}]*)\}/);
  expect(endFrame).not.toBeNull();
  expect(declaration(endFrame?.[1] ?? '', 'opacity')).toBe('0');
});

it('сохраняет анимацию выделения и не отключает её при reduced motion', () => {
  expect(declaration(ruleBody('.pulse'), 'animation')).toContain('nav-select');
  expect(cssText).not.toMatch(/\.pulse\s*\{[^}]*animation\s*:\s*none/);
});
