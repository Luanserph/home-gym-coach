import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Download,
  History,
  RefreshCw,
  Settings,
  Trash2,
  TrendingUp,
  Upload,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { EXERCISE_GUIDES, MUSCLE_LABELS_PT } from '../data/exerciseGuides';
import { WORKOUT_TEMPLATES } from '../data/workouts';
import { detectPlateau } from '../engine/coachEngine';
import type { AppUpdateCheckResult } from '../services/appUpdater';
import { exportDatabaseToJson, importDatabaseFromJson } from '../storage/db';
import type { MuscleGroupId, PlateInventory, WorkoutSession } from '../types';
import { formatKg, formatShortDate } from '../utils/format';

interface ProgressChartsModalProps {
  isOpen: boolean;
  sessions: WorkoutSession[];
  inventory: PlateInventory;
  appVersion: string;
  updateInfo: AppUpdateCheckResult | null;
  checkingUpdate: boolean;
  updatingOta: boolean;
  updateProgress: number;
  updateFeedback: string | null;
  onCheckForUpdate: () => Promise<void>;
  onApplyUpdate: () => Promise<void>;
  onDeleteSession: (sessionId: number) => Promise<void>;
  onBackupImported: () => Promise<void>;
  onClose: () => void;
}

interface ExerciseOption {
  id: string;
  name: string;
}

export function ProgressChartsModal({
  isOpen,
  sessions,
  inventory,
  appVersion,
  updateInfo,
  checkingUpdate,
  updatingOta,
  updateProgress,
  updateFeedback,
  onCheckForUpdate,
  onApplyUpdate,
  onDeleteSession,
  onBackupImported,
  onClose,
}: ProgressChartsModalProps) {
  const [activeTab, setActiveTab] = useState<'charts' | 'history' | 'backup'>('charts');
  const [selectedExerciseId, setSelectedExerciseId] = useState<string>('floor-press-halteres');
  const [statusMessage, setStatusMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Lista única de exercícios (dos templates + histórico)
  const exerciseOptions = useMemo<ExerciseOption[]>(() => {
    const map = new Map<string, string>();
    for (const workout of WORKOUT_TEMPLATES) {
      for (const ex of workout.exercises) {
        if (!map.has(ex.id)) map.set(ex.id, ex.name);
      }
    }
    for (const session of sessions) {
      for (const ex of session.exercises) {
        if (!map.has(ex.exerciseId)) map.set(ex.exerciseId, ex.exerciseName);
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [sessions]);

  // Se o exercício selecionado não tem dados, mas outro tem, escolhe o primeiro com dados
  const effectiveExerciseId = useMemo(() => {
    const hasData = sessions.some((s) =>
      s.exercises.some(
        (e) => e.exerciseId === selectedExerciseId && e.sets.some((set) => set.completed),
      ),
    );
    if (hasData) return selectedExerciseId;
    for (const s of sessions) {
      const firstCompleted = s.exercises.find((e) => e.sets.some((set) => set.completed));
      if (firstCompleted) return firstCompleted.exerciseId;
    }
    return selectedExerciseId;
  }, [sessions, selectedExerciseId]);

  // 1) Evolução de carga do exercício selecionado
  const exerciseEvolution = useMemo(() => {
    const chronological = [...sessions].sort(
      (a, b) => new Date(a.completedAt).getTime() - new Date(b.completedAt).getTime(),
    );

    const points: Array<{
      date: string;
      maxWeight: number;
      totalReps: number;
      estimated1RM: number;
    }> = [];

    const historyForPlateau: Array<{
      sessionId?: number;
      completedAt: string;
      sets: WorkoutSession['exercises'][number]['sets'];
    }> = [];

    let lastMeta: WorkoutSession['exercises'][number] | null = null;

    for (const session of chronological) {
      const ex = session.exercises.find((e) => e.exerciseId === effectiveExerciseId);
      if (!ex) continue;
      const completed = ex.sets.filter((set) => set.completed);
      if (completed.length === 0) continue;

      lastMeta = ex;
      historyForPlateau.push({
        sessionId: session.id,
        completedAt: session.completedAt,
        sets: completed,
      });

      const maxWeight = Math.max(...completed.map((s) => s.weight));
      const totalReps = completed.reduce((acc, s) => acc + s.reps, 0);
      const best1RM = Math.max(
        ...completed.map((s) => Math.round(s.weight * (1 + s.reps / 30) * 10) / 10),
      );

      points.push({
        date: formatShortDate(session.completedAt),
        maxWeight,
        totalReps,
        estimated1RM: best1RM,
      });
    }

    const plateau = lastMeta
      ? detectPlateau({
          history: historyForPlateau,
          equipmentMode: lastMeta.equipmentMode,
          inventory,
          includeBarWeight: lastMeta.includeBarWeight,
          repMin: lastMeta.repMin,
          repMax: lastMeta.repMax,
        })
      : null;

    return { points, plateau };
  }, [sessions, effectiveExerciseId, inventory]);

  // 2) Tonnage por treino (últimas 12 sessões)
  const tonnageData = useMemo(() => {
    const chronological = [...sessions]
      .sort((a, b) => new Date(a.completedAt).getTime() - new Date(b.completedAt).getTime())
      .slice(-12);

    return chronological.map((session) => {
      let tonnage = 0;
      for (const ex of session.exercises) {
        const multiplier = ex.equipmentMode === 'dumbbell_pair' ? 2 : 1;
        for (const set of ex.sets) {
          if (!set.completed) continue;
          tonnage += set.weight * multiplier * set.reps;
        }
      }
      return {
        label: `${session.workoutName.replace('Upper ', 'U').replace('Lower ', 'L')} ${formatShortDate(session.completedAt)}`,
        tonnage: Math.round(tonnage),
      };
    });
  }, [sessions]);

  // 3) Volume semanal (últimos 7 dias) por grupo muscular primário
  const weeklyMuscleVolume = useMemo(() => {
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const counts = new Map<MuscleGroupId, number>();

    for (const session of sessions) {
      if (new Date(session.completedAt).getTime() < sevenDaysAgo) continue;
      for (const ex of session.exercises) {
        const completedCount = ex.sets.filter((s) => s.completed).length;
        if (completedCount === 0) continue;
        const guide = EXERCISE_GUIDES[ex.exerciseId];
        if (!guide) continue;
        for (const primaryMuscle of guide.primaryMuscles) {
          counts.set(primaryMuscle, (counts.get(primaryMuscle) ?? 0) + completedCount);
        }
      }
    }

    return Array.from(counts.entries())
      .map(([muscleId, sets]) => ({
        muscle: MUSCLE_LABELS_PT[muscleId].split(' ')[0],
        fullName: MUSCLE_LABELS_PT[muscleId],
        sets,
      }))
      .sort((a, b) => b.sets - a.sets);
  }, [sessions]);

  if (!isOpen) return null;

  const handleExportJson = async () => {
    try {
      const json = await exportDatabaseToJson();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const today = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `home-gym-coach-backup-${today}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setStatusMessage({ type: 'ok', text: 'Backup JSON exportado com sucesso!' });
    } catch {
      setStatusMessage({ type: 'err', text: 'Falha ao exportar backup JSON.' });
    }
  };

  const handleImportFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      await importDatabaseFromJson(text);
      await onBackupImported();
      setStatusMessage({ type: 'ok', text: 'Backup restaurado com sucesso!' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao importar backup JSON.';
      setStatusMessage({ type: 'err', text: msg });
    } finally {
      event.target.value = '';
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="progress-modal-title"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-slate-800 bg-[#111827] p-5 shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div>
              <h2 id="progress-modal-title" className="text-base font-bold text-white">
                Progresso, Volume e Backup
              </h2>
              <p className="text-xs text-slate-400">
                {sessions.length} sessão(ões) registradas offline no dispositivo
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar progresso e gráficos"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-800 bg-[#0B1120] text-slate-400 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Abas internas */}
        <div className="mb-4 grid grid-cols-3 gap-1.5 rounded-xl border border-slate-800 bg-[#0B1120] p-1">
          <button
            type="button"
            onClick={() => setActiveTab('charts')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
              activeTab === 'charts'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <TrendingUp className="h-3.5 w-3.5" />
            Gráficos
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
              activeTab === 'history'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            Sessões ({sessions.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('backup')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
              activeTab === 'backup'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Settings className="h-3.5 w-3.5" />
            Backup & App
          </button>
        </div>

        {activeTab === 'charts' && (
          <div className="space-y-4">
            {/* Gráfico 1: Evolução de Carga por Exercício */}
            <section className="rounded-2xl border border-slate-800 bg-[#0B1120] p-3.5">
              <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Evolução de Carga por Exercício
                </h3>
                <select
                  value={effectiveExerciseId}
                  onChange={(e) => setSelectedExerciseId(e.target.value)}
                  aria-label="Selecionar exercício para gráfico"
                  className="rounded-lg border border-slate-700 bg-[#111827] px-2.5 py-1.5 text-xs text-white outline-none focus:border-emerald-500"
                >
                  {exerciseOptions.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.name}
                    </option>
                  ))}
                </select>
              </div>

              {exerciseEvolution.plateau?.isPlateau && (
                <div className="mb-3 flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 p-2.5 text-xs text-amber-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <span>{exerciseEvolution.plateau.message}</span>
                </div>
              )}

              {exerciseEvolution.points.length === 0 ? (
                <div className="flex h-40 items-center justify-center text-center text-xs text-slate-500">
                  Finalize ao menos 1 treino com este exercício para visualizar a curva de carga.
                </div>
              ) : (
                <div className="h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={exerciseEvolution.points}
                      margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                      <XAxis dataKey="date" stroke="#64748B" fontSize={11} />
                      <YAxis stroke="#64748B" fontSize={11} unit="kg" />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#111827',
                          borderColor: '#334155',
                          borderRadius: '12px',
                          fontSize: '12px',
                        }}
                        formatter={(value: number | string, name: string) => [
                          `${value} kg`,
                          name === 'maxWeight' ? 'Carga Topo' : '1RM Est.',
                        ]}
                      />
                      <Line
                        type="monotone"
                        dataKey="maxWeight"
                        stroke="#10B981"
                        strokeWidth={2.5}
                        dot={{ fill: '#10B981', r: 4 }}
                        activeDot={{ r: 6 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="estimated1RM"
                        stroke="#F59E0B"
                        strokeWidth={1.8}
                        strokeDasharray="4 3"
                        dot={{ fill: '#F59E0B', r: 3 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            {/* Gráfico 2: Tonnage por Treino */}
            <section className="rounded-2xl border border-slate-800 bg-[#0B1120] p-3.5">
              <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-300">
                Tonnage Total por Treino (kg movidos)
              </h3>
              {tonnageData.length === 0 ? (
                <div className="flex h-40 items-center justify-center text-center text-xs text-slate-500">
                  Conclua treinos para acompanhar a evolução de volume total (tonnage).
                </div>
              ) : (
                <div className="h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={tonnageData} margin={{ top: 8, right: 10, left: -6, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                      <XAxis dataKey="label" stroke="#64748B" fontSize={10} />
                      <YAxis stroke="#64748B" fontSize={11} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#111827',
                          borderColor: '#334155',
                          borderRadius: '12px',
                          fontSize: '12px',
                        }}
                        formatter={(value: number | string) => [`${value} kg`, 'Tonnage']}
                      />
                      <Bar dataKey="tonnage" fill="#10B981" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            {/* Gráfico 3: Volume Semanal por Grupo Muscular */}
            <section className="rounded-2xl border border-slate-800 bg-[#0B1120] p-3.5">
              <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-300">
                Volume Semanal por Grupo Muscular (Últimos 7 dias — Séries)
              </h3>
              {weeklyMuscleVolume.length === 0 ? (
                <div className="flex h-36 items-center justify-center text-center text-xs text-slate-500">
                  Nenhuma série concluída nos últimos 7 dias.
                </div>
              ) : (
                <div className="h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={weeklyMuscleVolume}
                      margin={{ top: 8, right: 10, left: -16, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                      <XAxis dataKey="muscle" stroke="#64748B" fontSize={10} />
                      <YAxis stroke="#64748B" fontSize={11} allowDecimals={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#111827',
                          borderColor: '#334155',
                          borderRadius: '12px',
                          fontSize: '12px',
                        }}
                        formatter={(value: number | string) => [`${value} séries`, 'Volume 7d']}
                      />
                      <Bar dataKey="sets" fill="#F59E0B" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>
          </div>
        )}

        {activeTab === 'history' && (
          <div className="space-y-2.5">
            {sessions.length === 0 ? (
              <div className="rounded-2xl border border-slate-800 bg-[#0B1120] p-8 text-center text-xs text-slate-500">
                Nenhuma sessão finalizada ainda. Ao concluir um treino, ele aparecerá aqui.
              </div>
            ) : (
              sessions.map((session) => {
                const totalCompletedSets = session.exercises.reduce(
                  (acc, ex) => acc + ex.sets.filter((s) => s.completed).length,
                  0,
                );
                const tonnage = session.exercises.reduce((acc, ex) => {
                  const mult = ex.equipmentMode === 'dumbbell_pair' ? 2 : 1;
                  return (
                    acc +
                    ex.sets
                      .filter((s) => s.completed)
                      .reduce((sAcc, s) => sAcc + s.weight * mult * s.reps, 0)
                  );
                }, 0);

                return (
                  <div
                    key={session.id ?? session.completedAt}
                    className="rounded-2xl border border-slate-800 bg-[#0B1120] p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-white">{session.workoutName}</span>
                          <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                            {formatShortDate(session.completedAt)}
                          </span>
                          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                            {Math.max(1, Math.round(session.durationSeconds / 60))} min
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-400">
                          {totalCompletedSets} séries válidas • Tonnage:{' '}
                          <strong className="text-slate-200">{formatKg(Math.round(tonnage))}</strong>
                        </p>
                      </div>
                      {session.id !== undefined && (
                        <button
                          type="button"
                          onClick={() => void onDeleteSession(session.id!)}
                          aria-label="Excluir sessão do histórico"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-red-500/15 hover:text-red-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {activeTab === 'backup' && (
          <div className="space-y-3">
            {/* Seção OTA / Versão do App */}
            <div className="rounded-2xl border border-slate-800 bg-[#0B1120] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-white">Atualizações do Aplicativo</h3>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Versão atual:{' '}
                    <span className="font-mono font-bold text-emerald-400">v{appVersion}</span>
                  </p>
                </div>

                <button
                  type="button"
                  disabled={checkingUpdate || updatingOta}
                  onClick={() => void onCheckForUpdate()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#111827] px-3 py-2 text-xs font-bold text-slate-200 transition hover:border-emerald-500/40 hover:text-white disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 text-emerald-400 ${checkingUpdate ? 'animate-spin' : ''}`} />
                  {checkingUpdate ? 'Verificando...' : 'Verificar atualizações'}
                </button>
              </div>

              {updateInfo?.status === 'update_available' && updateInfo.latestVersion && (
                <div className="mt-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-emerald-300">
                      Nova versão v{updateInfo.latestVersion} disponível!
                    </span>
                  </div>
                  {updateInfo.releaseNotes && (
                    <p className="mt-1 whitespace-pre-line text-[11px] leading-relaxed text-slate-300">
                      {updateInfo.releaseNotes}
                    </p>
                  )}

                  {updatingOta && (
                    <div className="mt-2.5">
                      <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-emerald-200">
                        <span>Baixando atualização OTA...</span>
                        <span className="font-mono">{updateProgress}%</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900">
                        <div
                          className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                          style={{ width: `${updateProgress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={updatingOta}
                    onClick={() => void onApplyUpdate()}
                    className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-2.5 text-xs font-extrabold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
                  >
                    <Download className="h-4 w-4" />
                    {updatingOta ? 'Aplicando atualização...' : 'Atualizar agora (preserva dados)'}
                  </button>
                </div>
              )}

              {updateInfo?.status === 'up_to_date' && !updatingOta && (
                <p className="mt-2.5 text-xs font-medium text-emerald-400">
                  Você já está na versão mais recente (v{appVersion}).
                </p>
              )}

              {updateInfo?.status === 'offline_or_error' && (
                <p className="mt-2.5 text-xs text-slate-400">
                  {updateInfo.errorMessage ?? 'Não foi possível verificar atualizações agora (modo offline).'}
                </p>
              )}

              {updateFeedback && (
                <p className="mt-2 text-xs font-medium text-amber-300">{updateFeedback}</p>
              )}
            </div>

            <div className="rounded-2xl border border-slate-800 bg-[#0B1120] p-4">
              <h3 className="text-sm font-bold text-white">Backup Completo Offline (JSON)</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                Exporte todo o seu histórico de sessões, inventário de anilhas, treino em andamento
                e configurações do Coach em um único arquivo JSON para transferir entre dispositivos
                ou manter cópia de segurança.
              </p>

              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => void handleExportJson()}
                  className="flex items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
                >
                  <Download className="h-4 w-4" />
                  Exportar Backup JSON
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-[#111827] py-3 text-xs font-bold text-slate-200 transition hover:border-emerald-500/40 hover:text-white"
                >
                  <Upload className="h-4 w-4 text-emerald-400" />
                  Importar Backup JSON
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={(e) => void handleImportFile(e)}
                  className="hidden"
                />
              </div>

              {statusMessage && (
                <div
                  className={`mt-3 flex items-center gap-2 rounded-xl border p-2.5 text-xs font-semibold ${
                    statusMessage.type === 'ok'
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                      : 'border-red-500/40 bg-red-500/15 text-red-300'
                  }`}
                >
                  {statusMessage.type === 'ok' ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                  )}
                  <span>{statusMessage.text}</span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
