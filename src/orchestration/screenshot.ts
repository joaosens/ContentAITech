import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

export async function captureDarkScreenshot(
  targetUrl: string,
  outputPath = 'assets/screenshot.png',
): Promise<string> {
  const resolvedOutput = path.resolve(process.cwd(), outputPath);
  fs.mkdirSync(path.dirname(resolvedOutput), { recursive: true });

  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({
      colorScheme: 'dark',
      viewport: { width: 1080, height: 1350 },
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();

    await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 20000 });
    try {
      await page.waitForLoadState('networkidle', { timeout: 5000 });
    } catch {
      // Páginas com analytics/streams contínuos podem não atingir networkidle em 5s; seguir após DOM carregado.
    }

    await page.screenshot({ path: resolvedOutput, fullPage: false });
    await context.close();
    return resolvedOutput;
  } finally {
    await browser.close();
  }
}
