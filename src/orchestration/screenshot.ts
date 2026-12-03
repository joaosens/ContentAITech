import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildFallbackHtml(targetUrl: string): string {
  const safeUrl = escapeHtml(targetUrl);
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="utf-8" /></head>
<body style="margin: 0; padding: 0; background-color: #18181B;">
  <div style="background-color: #18181B; color: #FF79C6; font-family: monospace; padding: 48px; height: 100vh; box-sizing: border-box; display: flex; flex-direction: column; justify-content: center; font-size: 32px; line-height: 1.5; border: 4px solid #44475A;">
    <span>&gt; ERRO DE CONEXÃO: 404 / DNS_PROBE_FINISHED_NXDOMAIN</span>
    <span style="color: #6272A4; margin-top: 20px; word-break: break-all;">&gt; URL: INACESSÍVEL (${safeUrl})</span>
    <span style="color: #50FA7B; margin-top: 20px;">&gt; SISTEMA: AGUARDANDO RECONEXÃO...</span>
  </div>
</body>
</html>`;
}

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
    let activePage = await context.newPage();
    await activePage.emulateMedia({ colorScheme: 'dark' });

    try {
      await activePage.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 10000 });
      try {
        await activePage.waitForLoadState('networkidle', { timeout: 5000 });
      } catch {
        // Páginas com analytics/streams contínuos podem não atingir networkidle em 5s; seguir após DOM carregado.
      }

      // Blindagem de Dark Mode Absoluto (evita flashbang branco em sites/GitHub)
      await activePage.evaluate(() => {
        document.documentElement.setAttribute('data-color-mode', 'dark');
        document.documentElement.setAttribute('data-dark-theme', 'dark');
        document.documentElement.style.colorScheme = 'dark';
      });
      await activePage.addStyleTag({
        content:
          'html, body { background-color: #18181B !important; color: #fff !important; color-scheme: dark !important; }',
      });
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      console.warn(
        `[screenshot] Falha ao acessar "${targetUrl}" (${reason}). Gerando screenshot de fallback Developer Brutalism.`,
      );
      await activePage.close().catch(() => {});
      activePage = await context.newPage();
      await activePage.emulateMedia({ colorScheme: 'dark' });
      await activePage.setContent(buildFallbackHtml(targetUrl), { waitUntil: 'load' });
    }

    await activePage.screenshot({ path: resolvedOutput, fullPage: false });
    await context.close();
    return resolvedOutput;
  } finally {
    await browser.close();
  }
}
