import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, '..', '..', 'dist');

const MIME_MAP: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

let server: http.Server;
let baseUrl = '';

test.beforeAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server = http.createServer((req, res) => {
      const parsed = new URL(req.url || '/', 'http://127.0.0.1');
      const rel = parsed.pathname === '/' ? '/index.html' : decodeURIComponent(parsed.pathname);
      const filePath = path.join(distDir, rel);
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_MAP[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

test.afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

test.describe('GALVANIC Multi-Viewport & Zero-Error Verification', () => {
  test('Desktop 1920x1080: 15-second onboarding, surgical defibrillation & chaos requiem', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto(baseUrl);

    await expect(page.getByRole('heading', { name: 'GALVANIC' })).toBeVisible();
    await expect(page.getByTestId('organ-viewport')).toBeVisible();
    await expect(page.getByTestId('metric-vitality')).toBeVisible();

    await page.getByTestId('specimen-specimen-02-monolith').click();
    await page.getByTestId('btn-ignite-pulse').click();

    await page.getByTestId('btn-surgical-compare').click();
    await expect(page.getByTestId('surgical-split-arena')).toBeVisible();

    await page.getByTestId('btn-surgical-compare').click();
    await page.getByTestId('mode-requiem').click();
    await expect(page.getByTestId('chaos-control-console')).toBeVisible();
    await page.getByTestId('toggle-resilience-wards').click();

    expect(consoleErrors).toEqual([]);
  });

  test('Canvas2D copperplate fallback (`?renderer=canvas2d`) & 1440x900 desktop', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${baseUrl}/?renderer=canvas2d`);

    const viewport = page.getByTestId('organ-viewport');
    await expect(viewport).toBeVisible();
    await expect(viewport).toHaveAttribute('data-renderer', 'canvas2d');
    expect(consoleErrors).toEqual([]);
  });

  test('Mobile 390x844 responsive layout without horizontal overflow', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(baseUrl);

    await expect(page.getByRole('heading', { name: 'GALVANIC' })).toBeVisible();
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
    );
    expect(hasOverflow).toBe(false);
    expect(consoleErrors).toEqual([]);
  });
});
