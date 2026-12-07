import { describe, expect, it } from 'vitest';
import { APP_VERSION, checkForAppUpdate, compareSemver } from './appUpdater';

describe('appUpdater — SemVer e checagem OTA via GitHub Releases', () => {
  it('compara versões SemVer corretamente com ou sem prefixo v', () => {
    expect(compareSemver('v1.2.0', '1.1.9')).toBeGreaterThan(0);
    expect(compareSemver('1.10.0', '1.2.0')).toBeGreaterThan(0);
    expect(compareSemver('v1.0.0', '1.0.0')).toBe(0);
    expect(compareSemver('0.9.5', '1.0.0')).toBeLessThan(0);
  });

  it('identifica atualização disponível quando release mais nova contém asset dist.zip', async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          tag_name: 'v9.9.9',
          body: 'Novo Modo Foco e detector de PR!',
          html_url: 'https://github.com/Luanserph/home-gym-coach/releases/tag/v9.9.9',
          assets: [
            {
              name: 'app-debug.apk',
              browser_download_url: 'https://example.com/app-debug.apk',
            },
            {
              name: 'dist.zip',
              browser_download_url: 'https://example.com/dist.zip',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );

    const result = await checkForAppUpdate({ fetchImpl: mockFetch });
    expect(result.status).toBe('update_available');
    expect(result.currentVersion).toBe(APP_VERSION);
    expect(result.latestVersion).toBe('9.9.9');
    expect(result.downloadUrl).toBe('https://example.com/dist.zip');
    expect(result.hasOtaBundle).toBe(true);
  });

  it('retorna up_to_date quando versão remota é igual ou inferior', async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          tag_name: `v${APP_VERSION}`,
          assets: [{ name: 'dist.zip', browser_download_url: 'https://example.com/dist.zip' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );

    const result = await checkForAppUpdate({ fetchImpl: mockFetch });
    expect(result.status).toBe('up_to_date');
  });

  it('falha silenciosamente sem lançar erro quando offline ou erro de rede', async () => {
    const mockFetch: typeof fetch = async () => {
      throw new Error('Network unreachable');
    };

    const result = await checkForAppUpdate({ fetchImpl: mockFetch });
    expect(result.status).toBe('offline_or_error');
    expect(result.hasOtaBundle).toBe(false);
  });
});
