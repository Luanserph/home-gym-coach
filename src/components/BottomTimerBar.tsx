import {
  Clock,
  FastForward,
  Minus,
  Pause,
  Play,
  Plus,
  Sun,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatClock } from '../utils/format';

interface BottomTimerBarProps {
  restSecondsLeft: number;
  restTargetSeconds: number;
  restRunning: boolean;
  sessionSeconds: number;
  sessionActive: boolean;
  muted: boolean;
  keepAwake: boolean;
  onToggleRestRunning: () => void;
  onAdjustRest: (deltaSeconds: number) => void;
  onSelectPreset: (seconds: number) => void;
  onSkipRest: () => void;
  onToggleMuted: () => void;
  onToggleKeepAwake: () => void;
}

const REST_PRESETS = [60, 90, 120, 150];

export function BottomTimerBar({
  restSecondsLeft,
  restTargetSeconds,
  restRunning,
  sessionSeconds,
  sessionActive,
  muted,
  keepAwake,
  onToggleRestRunning,
  onAdjustRest,
  onSelectPreset,
  onSkipRest,
  onToggleMuted,
  onToggleKeepAwake,
}: BottomTimerBarProps) {
  const sessionMinutes = sessionSeconds / 60;
  const isOver60 = sessionMinutes >= 60;
  const isOver50 = sessionMinutes >= 50 && !isOver60;

  // Linha de progresso animada de 3px acompanhando o tempo restante do descanso (100% -> 0%)
  const remainingPercent =
    restTargetSeconds > 0 && restSecondsLeft > 0
      ? Math.min(100, Math.max(0, (restSecondsLeft / restTargetSeconds) * 100))
      : 0;

  const sessionBadgeClasses = isOver60
    ? 'border-red-500/50 bg-red-500/15 text-red-300'
    : isOver50
      ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
      : 'border-slate-700/80 bg-slate-900/90 text-slate-300';

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-800/90 bg-[#0B1120]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md"
      role="region"
      aria-label="Barra de cronômetro de descanso e sessão"
    >
      {/* Linha de progresso animada de 3px no topo da barra */}
      <div className="h-[3px] w-full overflow-hidden bg-slate-900">
        <div
          className={`h-full transition-[width] duration-500 ease-linear ${
            restRunning
              ? restSecondsLeft <= 10
                ? 'bg-amber-400'
                : 'bg-emerald-500'
              : 'bg-slate-600'
          }`}
          style={{ width: `${remainingPercent}%` }}
        />
      </div>

      <div className="mx-auto max-w-2xl px-3 pb-2 pt-2">
        {/* Linha principal: descanso + controles */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <div
              className={`hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl border min-[380px]:flex ${
                restRunning
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                  : 'border-slate-800 bg-[#111827] text-slate-400'
              }`}
            >
              <Timer className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-baseline gap-1.5">
                <span
                  className={`font-mono text-lg font-bold leading-none tabular-nums ${
                    restRunning
                      ? 'text-emerald-400'
                      : restSecondsLeft > 0
                        ? 'text-white'
                        : 'text-slate-400'
                  }`}
                >
                  {formatClock(restSecondsLeft)}
                </span>
                <span className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
                  Descanso
                </span>
              </div>
              {/* Presets rápidos compactos */}
              <div className="mt-1 flex items-center gap-1">
                {REST_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => onSelectPreset(preset)}
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold transition ${
                      restTargetSeconds === preset && restSecondsLeft > 0
                        ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                        : 'bg-slate-800/80 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                    }`}
                  >
                    {preset}s
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Controles de descanso */}
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => onAdjustRest(-15)}
              aria-label="Diminuir 15 segundos"
              className="flex h-8 items-center gap-0.5 rounded-lg border border-slate-800 bg-[#111827] px-1.5 text-xs font-semibold text-slate-300 active:scale-95 hover:border-slate-700 sm:px-2"
            >
              <Minus className="h-3 w-3" />
              15s
            </button>

            <button
              type="button"
              onClick={onToggleRestRunning}
              aria-label={restRunning ? 'Pausar descanso' : 'Iniciar descanso'}
              className={`flex h-8 w-9 items-center justify-center rounded-lg font-semibold active:scale-95 ${
                restRunning
                  ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                  : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
              }`}
            >
              {restRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => onAdjustRest(15)}
              aria-label="Adicionar 15 segundos"
              className="flex h-8 items-center gap-0.5 rounded-lg border border-slate-800 bg-[#111827] px-1.5 text-xs font-semibold text-slate-300 active:scale-95 hover:border-slate-700 sm:px-2"
            >
              <Plus className="h-3 w-3" />
              15s
            </button>

            <button
              type="button"
              onClick={onSkipRest}
              aria-label="Pular descanso"
              title="Pular descanso"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-[#111827] text-slate-400 active:scale-95 hover:border-slate-700 hover:text-white"
            >
              <FastForward className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Rodapé ultra-compacto: contador 60m + Toggle Tela Acesa + Som */}
        <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-slate-800/70 pt-1.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <span
              className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${sessionBadgeClasses}`}
            >
              <Clock className="h-3 w-3" />
              {formatClock(sessionSeconds)} / 60m
            </span>
            {isOver60 && (
              <span className="truncate text-[11px] font-semibold text-red-400">60m+</span>
            )}
            {isOver50 && (
              <span className="truncate text-[11px] font-semibold text-amber-400">50m+</span>
            )}
            {!isOver50 && !isOver60 && (
              <span className="hidden truncate text-[11px] text-slate-500 min-[400px]:inline">
                {sessionActive ? 'Sessão ativa' : 'Pronto'}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleKeepAwake}
              aria-pressed={keepAwake}
              aria-label={keepAwake ? 'Desativar manter tela acesa' : 'Ativar manter tela acesa'}
              title="Manter tela acesa durante o treino"
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold transition active:scale-95 ${
                keepAwake
                  ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300'
                  : 'border-slate-800 bg-[#111827] text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sun className={`h-3 w-3 ${keepAwake ? 'text-emerald-400' : 'text-slate-500'}`} />
              <span>Tela Acesa</span>
            </button>

            <button
              type="button"
              onClick={onToggleMuted}
              aria-label={muted ? 'Ativar alerta sonoro' : 'Silenciar alerta sonoro'}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-slate-400 hover:bg-slate-800 hover:text-slate-200"
            >
              {muted ? (
                <VolumeX className="h-3.5 w-3.5 text-slate-500" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
              )}
              <span>{muted ? 'Mudo' : 'Som'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
