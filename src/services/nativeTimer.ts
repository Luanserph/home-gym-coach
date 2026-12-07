import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { LocalNotifications } from '@capacitor/local-notifications';
import { KeepAwake } from '@capacitor-community/keep-awake';
import { playRestCompleteAlert, playSessionMilestoneAlert } from '../utils/sound';

const REST_NOTIFICATION_ID = 1001;
const REST_CHANNEL_ID = 'home-gym-rest-timer';

let channelInitialized = false;
let webWakeLockSentinel: WakeLockSentinel | null = null;

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

/**
 * Garante permissões e canal de notificação de alta prioridade no Android
 * (som + vibração mesmo com a tela bloqueada).
 */
export async function ensureNativeTimerPermissions(): Promise<boolean> {
  if (!isNativeApp()) return false;

  try {
    const status = await LocalNotifications.checkPermissions();
    if (status.display !== 'granted') {
      const requested = await LocalNotifications.requestPermissions();
      if (requested.display !== 'granted') {
        return false;
      }
    }

    if (!channelInitialized && Capacitor.getPlatform() === 'android') {
      await LocalNotifications.createChannel({
        id: REST_CHANNEL_ID,
        name: 'Cronômetro de Descanso',
        description: 'Alertas exatos de fim de descanso com som e vibração',
        importance: 5,
        visibility: 1,
        vibration: true,
      });
      channelInitialized = true;
    }

    return true;
  } catch {
    return false;
  }
}

/**
 * Cancela qualquer notificação de descanso pendente no Android nativo.
 */
export async function cancelRestNotification(): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await LocalNotifications.cancel({
      notifications: [{ id: REST_NOTIFICATION_ID }],
    });
  } catch {
    // Ignora caso não exista notificação agendada
  }
}

/**
 * Agenda uma LocalNotification exata no Android nativo ao iniciar/ajustar o descanso.
 * Na Web não agenda notificação nativa (o timer usa fallback de Web Audio API + vibrate).
 */
export async function scheduleRestNotification(
  secondsFromNow: number,
  exerciseName?: string,
): Promise<void> {
  if (!isNativeApp()) return;
  const safeSeconds = Math.max(1, Math.round(secondsFromNow));

  try {
    await cancelRestNotification();
    const granted = await ensureNativeTimerPermissions();
    if (!granted) return;

    const fireAt = new Date(Date.now() + safeSeconds * 1000);
    await LocalNotifications.schedule({
      notifications: [
        {
          id: REST_NOTIFICATION_ID,
          title: 'Descanso concluído!',
          body: exerciseName
            ? `Hora da próxima série de ${exerciseName}.`
            : 'Hora da próxima série no Home Gym Coach.',
          channelId: REST_CHANNEL_ID,
          schedule: {
            at: fireAt,
            allowWhileIdle: true,
          },
        },
      ],
    });
  } catch {
    // Fallback silencioso se o OS bloquear alarmes exatos
  }
}

/**
 * Feedback tátil ao concluir uma série:
 * - Android nativo: Capacitor Haptics (ImpactStyle.Medium)
 * - Web: navigator.vibrate
 */
export async function triggerSetCompleteHaptic(): Promise<void> {
  if (isNativeApp()) {
    try {
      await Haptics.impact({ style: ImpactStyle.Medium });
      return;
    } catch {
      // Fallback para vibrate
    }
  }

  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(45);
    } catch {
      // Ignora
    }
  }
}

/**
 * Alerta completo de fim de descanso:
 * - Android nativo: Haptics NotificationType.Success + áudio se em foreground
 * - Web: Web Audio API + navigator.vibrate
 */
export async function triggerRestCompleteAlert(muted = false): Promise<void> {
  if (isNativeApp()) {
    try {
      await Haptics.notification({ type: NotificationType.Success });
    } catch {
      // Ignora
    }
  }
  playRestCompleteAlert(muted);
}

/**
 * Alerta de marco da sessão (50m / 60m):
 * - Android nativo: Haptics NotificationType.Warning + áudio
 * - Web: Web Audio API + navigator.vibrate
 */
export async function triggerSessionMilestoneAlert(muted = false): Promise<void> {
  if (isNativeApp()) {
    try {
      await Haptics.notification({ type: NotificationType.Warning });
    } catch {
      // Ignora
    }
  }
  playSessionMilestoneAlert(muted);
}

/**
 * Ativa ou desativa o modo "Manter tela acesa":
 * - Android nativo: @capacitor-community/keep-awake
 * - Web: Screen Wake Lock API (navigator.wakeLock) com fallback seguro
 */
export async function setKeepAwake(enabled: boolean): Promise<boolean> {
  if (isNativeApp()) {
    try {
      if (enabled) {
        await KeepAwake.keepAwake();
      } else {
        await KeepAwake.allowSleep();
      }
      return enabled;
    } catch {
      return false;
    }
  }

  // Fallback Web via Screen Wake Lock API
  try {
    if (enabled) {
      if (typeof navigator !== 'undefined' && 'wakeLock' in navigator) {
        webWakeLockSentinel = await navigator.wakeLock.request('screen');
        return true;
      }
      return enabled;
    } else {
      if (webWakeLockSentinel) {
        await webWakeLockSentinel.release();
        webWakeLockSentinel = null;
      }
      return false;
    }
  } catch {
    return false;
  }
}
