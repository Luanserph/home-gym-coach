import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';
import packageJson from '../../package.json';

export const APP_VERSION: string = packageJson.version;

export const GITHUB_LATEST_RELEASE_URL =
  'https://api.github.com/repos/Luanserph/home-gym-coach/releases/latest';

export interface GitHubReleaseAsset {
  name: string;
  browser_download_url: string;
  size?: number;
}

export interface GitHubReleaseResponse {
  tag_name?: string;
  name?: string;
  body?: string;
  html_url?: string;
  published_at?: string;
  assets?: GitHubReleaseAsset[];
}

export type UpdateCheckStatus = 'update_available' | 'up_to_date' | 'offline_or_error';

export interface AppUpdateCheckResult {
  status: UpdateCheckStatus;
  currentVersion: string;
  latestVersion?: string;
  releaseNotes?: string;
  downloadUrl?: string;
  releaseUrl?: string;
  publishedAt?: string;
  hasOtaBundle: boolean;
  errorMessage?: string;
}

export function normalizeSemver(version: string): string {
  return version.trim().replace(/^v/i, '').split('-')[0].split('+')[0];
}

/**
 * Compara duas versões SemVer (ex.: "1.2.10" vs "1.2.2").
 * Retorna > 0 se `a > b`, < 0 se `a < b`, ou 0 se iguais.
 */
export function compareSemver(a: string, b: string): number {
  const partsA = normalizeSemver(a)
    .split('.')
    .map((n) => Number.parseInt(n, 10) || 0);
  const partsB = normalizeSemver(b)
    .split('.')
    .map((n) => Number.parseInt(n, 10) || 0);

  const maxLen = Math.max(partsA.length, partsB.length, 3);
  for (let i = 0; i < maxLen; i++) {
    const numA = partsA[i] ?? 0;
    const numB = partsB[i] ?? 0;
    if (numA !== numB) {
      return numA - numB;
    }
  }
  return 0;
}

/**
 * Deve ser chamado na inicialização do app para confirmar ao CapacitorUpdater
 * que o bundle atual iniciou com sucesso (evitando rollback automático).
 * Executa apenas em plataforma nativa (Android/iOS).
 */
export async function notifyNativeAppReady(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await CapacitorUpdater.notifyAppReady();
  } catch {
    // Falha silenciosa em ambientes onde o plugin não está pronto
  }
}

/**
 * Obtém a versão efetiva em execução: se um bundle OTA já foi aplicado no Android,
 * usa a versão do bundle ativo quando válida; caso contrário, usa `APP_VERSION` do package.json.
 */
export async function getEffectiveAppVersion(): Promise<string> {
  if (!Capacitor.isNativePlatform()) {
    return APP_VERSION;
  }

  try {
    const current = await CapacitorUpdater.current();
    const bundleVersion = current?.bundle?.version;
    if (
      bundleVersion &&
      bundleVersion !== 'builtin' &&
      /^\d+\.\d+\.\d+/.test(normalizeSemver(bundleVersion))
    ) {
      return normalizeSemver(bundleVersion);
    }
  } catch {
    // Usa APP_VERSION padrão
  }

  return APP_VERSION;
}

/**
 * Consulta a última release no GitHub (timeout curto e falha silenciosa se offline)
 * procurando pelo asset `dist.zip`.
 */
export async function checkForAppUpdate(options?: {
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}): Promise<AppUpdateCheckResult> {
  const currentVersion = await getEffectiveAppVersion();
  const timeoutMs = options?.timeoutMs ?? 5000;
  const fetchFn = options?.fetchImpl ?? fetch;

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      status: 'offline_or_error',
      currentVersion,
      hasOtaBundle: false,
      errorMessage: 'Dispositivo offline.',
    };
  }

  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchFn(GITHUB_LATEST_RELEASE_URL, {
      headers: {
        Accept: 'application/vnd.github+json',
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      return {
        status: 'offline_or_error',
        currentVersion,
        hasOtaBundle: false,
        errorMessage: `Não foi possível consultar atualizações (HTTP ${response.status}).`,
      };
    }

    const release = (await response.json()) as GitHubReleaseResponse;
    const rawTag = release.tag_name ?? release.name ?? '';
    const latestVersion = normalizeSemver(rawTag);

    if (!latestVersion || !/^\d+/.test(latestVersion)) {
      return {
        status: 'up_to_date',
        currentVersion,
        hasOtaBundle: false,
      };
    }

    const distAsset = (release.assets ?? []).find(
      (asset) => asset.name.toLowerCase() === 'dist.zip',
    );

    const isNewer = compareSemver(latestVersion, currentVersion) > 0;

    if (isNewer && distAsset?.browser_download_url) {
      return {
        status: 'update_available',
        currentVersion,
        latestVersion,
        releaseNotes: release.body?.trim() || 'Melhorias de desempenho e correções.',
        downloadUrl: distAsset.browser_download_url,
        releaseUrl: release.html_url,
        publishedAt: release.published_at,
        hasOtaBundle: true,
      };
    }

    return {
      status: 'up_to_date',
      currentVersion,
      latestVersion,
      releaseUrl: release.html_url,
      hasOtaBundle: Boolean(distAsset),
    };
  } catch {
    return {
      status: 'offline_or_error',
      currentVersion,
      hasOtaBundle: false,
      errorMessage: 'Sem conexão com a internet ou tempo limite atingido.',
    };
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export interface ApplyOtaUpdateOptions {
  url: string;
  version: string;
  releaseUrl?: string;
  onProgress?: (percent: number) => void;
}

/**
 * Baixa o bundle `dist.zip` via CapacitorUpdater e aplica imediatamente com `set(bundle)`,
 * preservando integralmente os dados locais do IndexedDB (Dexie).
 */
export async function applyOtaUpdate({
  url,
  version,
  releaseUrl,
  onProgress,
}: ApplyOtaUpdateOptions): Promise<{ applied: boolean; message: string }> {
  if (!Capacitor.isNativePlatform()) {
    if (releaseUrl && typeof window !== 'undefined') {
      window.open(releaseUrl, '_blank', 'noopener,noreferrer');
    }
    return {
      applied: false,
      message: 'Atualização OTA automática disponível no app Android instalado. Na Web, a versão mais recente é carregada ao atualizar a página.',
    };
  }

  let listener: PluginListenerHandle | null = null;
  try {
    onProgress?.(5);
    listener = await CapacitorUpdater.addListener('updaterEvent', (event) => {
      if (event.type === 'download') {
        const pct = Math.max(5, Math.min(95, Math.round(event.data.percent)));
        onProgress?.(pct);
      }
    });

    const bundle = await CapacitorUpdater.download({
      url,
      version: normalizeSemver(version),
    });

    onProgress?.(98);
    await CapacitorUpdater.set(bundle);
    onProgress?.(100);

    return {
      applied: true,
      message: `Versão v${normalizeSemver(version)} aplicada com sucesso!`,
    };
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Falha ao baixar ou aplicar atualização.';
    throw new Error(detail);
  } finally {
    if (listener) {
      await listener.remove().catch(() => undefined);
    }
  }
}
