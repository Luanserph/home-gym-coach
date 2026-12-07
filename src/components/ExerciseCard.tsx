import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Dumbbell,
  Edit3,
  Layers,
  Minus,
  Plus,
  Sparkles,
  Trophy,
  Wrench,
} from 'lucide-react';
import { EQUIPMENT_MODE_LABELS } from '../data/defaultInventory';
import { EXERCISE_GUIDES } from '../data/exerciseGuides';
import { WORKOUT_TEMPLATES } from '../data/workouts';
import {
  calculateEpley1RM,
  evaluateSessionProgression,
  isPersonalRecord,
} from '../engine/coachEngine';
import { snapToMountableWeight, solvePlates } from '../engine/plateSolver';
import type {
  CoachBadgeType,
  EquipmentMode,
  ExerciseSessionLog,
  PlateInventory,
  PlateauDetectionResult,
  SetLog,
  TrainingPhase,
} from '../types';
import { formatKg, formatSolutionSummary } from '../utils/format';

export interface ExerciseCardMeta {
  defaultRestSeconds: number;
  supersetGroup?: string;
  notes?: string;
  isUntilRir?: boolean;
}

interface ExerciseCardProps {
  exercise: ExerciseSessionLog;
  meta: ExerciseCardMeta;
  phase: TrainingPhase;
  previousSets: SetLog[];
  historicalBest1RM: number;
  plateau: PlateauDetectionResult | null;
  inventory: PlateInventory;
  onUpdateSet: (setIndex: number, updates: Partial<SetLog>) => void;
  onCompleteSet: (setIndex: number) => void;
  onReopenSet: (setIndex: number) => void;
  onAddSet: () => void;
  onRemoveLastSet: () => void;
  onReplaceExercise: (updates: {
    exerciseId: string;
    exerciseName: string;
    equipmentMode: EquipmentMode;
    includeBarWeight: boolean;
    repMin: number;
    repMax: number;
  }) => void;
  onApplyDeloadWeight: (deloadWeight: number) => void;
  onOpenDemo: (exerciseId: string) => void;
  onOpenPlateAssembler: (weight: number) => void;
}

const RIR_BUTTONS = [
  { value: 0, label: '0', activeClass: 'border-red-500/70 bg-red-500/20 text-red-200' },
  { value: 1, label: '1', activeClass: 'border-amber-500/70 bg-amber-500/20 text-amber-200' },
  { value: 2, label: '2', activeClass: 'border-emerald-500/70 bg-emerald-500/20 text-emerald-200' },
  { value: 3, label: '3+', activeClass: 'border-sky-500/70 bg-sky-500/20 text-sky-200' },
];

const ALL_MODES: EquipmentMode[] = [
  'barbell_straight',
  'barbell_ez',
  'dumbbell_single',
  'dumbbell_pair',
  'bodyweight_extra',
];

function getBadgeStyle(badge?: CoachBadgeType): string {
  switch (badge) {
    case 'ceiling_hit':
      return 'border-emerald-500/50 bg-emerald-500/20 text-emerald-300';
    case 'on_target':
      return 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200';
    case 'too_light':
      return 'border-sky-500/50 bg-sky-500/15 text-sky-300';
    case 'fatigue':
      return 'border-red-500/50 bg-red-500/15 text-red-300';
    default:
      return 'border-slate-700 bg-slate-800 text-slate-300';
  }
}

export function ExerciseCard({
  exercise,
  meta,
  phase,
  previousSets,
  historicalBest1RM,
  plateau,
  inventory,
  onUpdateSet,
  onCompleteSet,
  onReopenSet,
  onAddSet,
  onRemoveLastSet,
  onReplaceExercise,
  onApplyDeloadWeight,
  onOpenDemo,
  onOpenPlateAssembler,
}: ExerciseCardProps) {
  const [editingExercise, setEditingExercise] = useState(false);
  const [focusedSetIndex, setFocusedSetIndex] = useState<number | null>(null);

  const completedCount = exercise.sets.filter((s) => s.completed).length;
  const allSetsCompleted = exercise.sets.length > 0 && completedCount === exercise.sets.length;

  // Modo Foco (Accordion inteligente): recolhe automaticamente ao finalizar todas as séries
  const [isCollapsed, setIsCollapsed] = useState<boolean>(allSetsCompleted);
  const prevCompletedAllRef = useRef<boolean>(allSetsCompleted);

  useEffect(() => {
    if (allSetsCompleted && !prevCompletedAllRef.current) {
      setIsCollapsed(true);
    } else if (!allSetsCompleted && prevCompletedAllRef.current) {
      setIsCollapsed(false);
    }
    prevCompletedAllRef.current = allSetsCompleted;
  }, [allSetsCompleted]);

  // Estado local do editor/substituidor de exercício
  const [draftName, setDraftName] = useState(exercise.exerciseName);
  const [draftExerciseId, setDraftExerciseId] = useState(exercise.exerciseId);
  const [draftMode, setDraftMode] = useState<EquipmentMode>(exercise.equipmentMode);
  const [draftIncludeBar, setDraftIncludeBar] = useState<boolean>(exercise.includeBarWeight);
  const [draftRepMin, setDraftRepMin] = useState<number>(exercise.repMin);
  const [draftRepMax, setDraftRepMax] = useState<number>(exercise.repMax);

  const catalogExercises = useMemo(() => {
    const map = new Map<
      string,
      { id: string; name: string; mode: EquipmentMode; includeBar: boolean; repMin: number; repMax: number }
    >();
    for (const workout of WORKOUT_TEMPLATES) {
      for (const ex of workout.exercises) {
        if (!map.has(ex.id)) {
          map.set(ex.id, {
            id: ex.id,
            name: ex.name,
            mode: ex.equipmentMode,
            includeBar: ex.includeBarWeight,
            repMin: ex.repMin,
            repMax: ex.repMax,
          });
        }
      }
    }
    return Array.from(map.values());
  }, []);

  // Verifica quais séries concluídas superam o recorde histórico (PR em tempo real via Epley)
  const prSetIndices = useMemo(() => {
    const set = new Set<number>();
    if (historicalBest1RM <= 0) return set;

    let runningBest = historicalBest1RM;
    exercise.sets.forEach((s, idx) => {
      if (!s.completed) return;
      if (isPersonalRecord(s.weight, s.reps, runningBest)) {
        set.add(idx);
        runningBest = calculateEpley1RM(s.weight, s.reps);
      }
    });
    return set;
  }, [exercise.sets, historicalBest1RM]);

  const hasCardPR = prSetIndices.size > 0;

  // Veredito do Coach para a próxima semana (usado no Modo Foco quando concluído)
  const nextWeekVerdict = useMemo(() => {
    if (!allSetsCompleted) return null;
    return evaluateSessionProgression({
      sets: exercise.sets,
      repMin: exercise.repMin,
      repMax: exercise.repMax,
      phase,
      equipmentMode: exercise.equipmentMode,
      inventory,
      includeBarWeight: exercise.includeBarWeight,
    });
  }, [allSetsCompleted, exercise, phase, inventory]);

  // Determina qual série está em destaque para o resumo de anilhas em tempo real no topo do card
  const activeSetIndex = useMemo(() => {
    if (focusedSetIndex !== null && focusedSetIndex < exercise.sets.length) {
      return focusedSetIndex;
    }
    const firstPending = exercise.sets.findIndex((s) => !s.completed);
    return firstPending !== -1 ? firstPending : Math.max(0, exercise.sets.length - 1);
  }, [focusedSetIndex, exercise.sets]);

  const activeSet = exercise.sets[activeSetIndex];
  const activeWeight = activeSet ? activeSet.weight : 0;

  const activeSolution = useMemo(
    () => solvePlates(activeWeight, exercise.equipmentMode, inventory, exercise.includeBarWeight),
    [activeWeight, exercise.equipmentMode, inventory, exercise.includeBarWeight],
  );

  const hasGuide = Boolean(EXERCISE_GUIDES[exercise.exerciseId]);

  const openEditor = () => {
    setDraftName(exercise.exerciseName);
    setDraftExerciseId(exercise.exerciseId);
    setDraftMode(exercise.equipmentMode);
    setDraftIncludeBar(exercise.includeBarWeight);
    setDraftRepMin(exercise.repMin);
    setDraftRepMax(exercise.repMax);
    setEditingExercise((v) => !v);
  };

  const handleSaveExerciseEdit = () => {
    const cleanName = draftName.trim() || exercise.exerciseName;
    const minR = Math.max(1, Math.min(30, draftRepMin || 6));
    const maxR = Math.max(minR, Math.min(40, draftRepMax || minR + 4));
    onReplaceExercise({
      exerciseId: draftExerciseId,
      exerciseName: cleanName,
      equipmentMode: draftMode,
      includeBarWeight: draftMode === 'bodyweight_extra' ? false : draftIncludeBar,
      repMin: minR,
      repMax: maxR,
    });
    setEditingExercise(false);
  };

  const handleStepWeight = (setIndex: number, currentWeight: number, direction: 'down' | 'up') => {
    const nextWeight = snapToMountableWeight(
      currentWeight,
      exercise.equipmentMode,
      inventory,
      exercise.includeBarWeight,
      direction === 'up' ? 'strictly_up' : 'strictly_down',
    );
    onUpdateSet(setIndex, { weight: nextWeight, coachAdjusted: false });
    setFocusedSetIndex(setIndex);
  };

  const handleStepReps = (setIndex: number, currentReps: number, delta: number) => {
    const nextReps = Math.max(0, Math.min(100, currentReps + delta));
    onUpdateSet(setIndex, { reps: nextReps });
    setFocusedSetIndex(setIndex);
  };

  // MODO FOCO: Card recolhido compacto verde após concluir todas as séries
  if (allSetsCompleted && isCollapsed) {
    return (
      <article className="rounded-2xl border border-emerald-500/45 bg-emerald-500/[0.08] shadow-md transition">
        <button
          type="button"
          onClick={() => setIsCollapsed(false)}
          aria-expanded="false"
          className="flex w-full items-start justify-between gap-3 p-3.5 text-left"
        >
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <h3 className="truncate text-sm font-bold text-white">{exercise.exerciseName}</h3>
                {hasCardPR && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/60 bg-amber-400/20 px-2 py-0.5 text-[10px] font-extrabold text-amber-300">
                    🏆 PR
                  </span>
                )}
              </div>

              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-emerald-300/90">
                <span className="font-semibold">
                  {completedCount}/{exercise.sets.length} séries concluídas
                </span>
                {nextWeekVerdict && (
                  <>
                    <span className="text-emerald-500/60">•</span>
                    <span className="font-semibold text-emerald-200">
                      {nextWeekVerdict.unlockedNextWeight
                        ? `Próxima semana: ${formatKg(nextWeekVerdict.recommendedNextSessionWeight)} 🚀`
                        : `Próxima semana: manter ${formatKg(nextWeekVerdict.recommendedNextSessionWeight)}`}
                    </span>
                  </>
                )}
              </div>

              {nextWeekVerdict && (
                <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-slate-300">
                  {nextWeekVerdict.message}
                </p>
              )}
            </div>
          </div>

          <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-emerald-500/30 bg-[#0B1120]/70 text-emerald-300">
            <ChevronDown className="h-4 w-4" />
          </span>
        </button>
      </article>
    );
  }

  return (
    <article
      className={`rounded-2xl border bg-[#111827] p-3.5 shadow-lg transition ${
        hasCardPR
          ? 'border-amber-400/50'
          : allSetsCompleted
            ? 'border-emerald-500/45'
            : 'border-slate-800'
      }`}
    >
      {/* Cabeçalho do Card */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {hasCardPR && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/60 bg-amber-400/20 px-2 py-0.5 text-[10px] font-extrabold text-amber-300">
                <Trophy className="h-3 w-3" />
                PR
              </span>
            )}
            {meta.supersetGroup && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-300">
                <Layers className="h-3 w-3" />
                {meta.supersetGroup}
              </span>
            )}
            <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
              {EQUIPMENT_MODE_LABELS[exercise.equipmentMode]}
            </span>
          </div>

          <h3 className="mt-1.5 text-base font-bold leading-snug text-white">
            {exercise.exerciseName}
          </h3>

          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400">
            <span className="font-semibold text-emerald-400">
              Meta: {exercise.sets.length}×{' '}
              {meta.isUntilRir ? 'até 1–2 RIR' : `${exercise.repMin}–${exercise.repMax} reps`}
            </span>
            <span>•</span>
            <span>
              {completedCount}/{exercise.sets.length} concluídas
            </span>
            {allSetsCompleted && (
              <button
                type="button"
                onClick={() => setIsCollapsed(true)}
                className="inline-flex items-center gap-0.5 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300 hover:bg-emerald-500/20"
              >
                <ChevronUp className="h-3 w-3" />
                Recolher
              </button>
            )}
          </div>
        </div>

        {/* Botões rápidos do card */}
        <div className="flex shrink-0 items-center gap-1">
          {hasGuide && (
            <button
              type="button"
              onClick={() => onOpenDemo(exercise.exerciseId)}
              title="Ver execução e mapa muscular"
              aria-label={`Ver demonstração de ${exercise.exerciseName}`}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-800 bg-[#0B1120] text-emerald-400 transition hover:border-emerald-500/40 active:scale-95"
            >
              <BookOpen className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenPlateAssembler(activeWeight)}
            title="Abrir montador visual de anilhas"
            aria-label={`Montador de anilhas para ${exercise.exerciseName}`}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-800 bg-[#0B1120] text-slate-300 transition hover:border-emerald-500/40 hover:text-emerald-300 active:scale-95"
          >
            <Dumbbell className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={openEditor}
            title="Editar ou substituir exercício"
            aria-label={`Editar ou substituir ${exercise.exerciseName}`}
            className={`flex h-9 w-9 items-center justify-center rounded-xl border transition active:scale-95 ${
              editingExercise
                ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                : 'border-slate-800 bg-[#0B1120] text-slate-400 hover:border-slate-700 hover:text-white'
            }`}
          >
            <Edit3 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Painel inline de Edição / Substituição do Exercício */}
      {editingExercise && (
        <div className="mt-3 space-y-2.5 rounded-xl border border-emerald-500/30 bg-[#0B1120] p-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
            Editar ou Substituir Exercício
          </div>

          <label className="block">
            <span className="mb-1 block text-[11px] text-slate-400">
              Substituir por exercício da ficha
            </span>
            <select
              value={
                catalogExercises.some((c) => c.id === draftExerciseId) ? draftExerciseId : '__custom__'
              }
              onChange={(e) => {
                const chosen = catalogExercises.find((c) => c.id === e.target.value);
                if (chosen) {
                  setDraftExerciseId(chosen.id);
                  setDraftName(chosen.name);
                  setDraftMode(chosen.mode);
                  setDraftIncludeBar(chosen.includeBar);
                  setDraftRepMin(chosen.repMin);
                  setDraftRepMax(chosen.repMax);
                }
              }}
              className="w-full rounded-lg border border-slate-700 bg-[#111827] px-2.5 py-2 text-xs text-white outline-none focus:border-emerald-500"
            >
              {catalogExercises.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
              {!catalogExercises.some((c) => c.id === draftExerciseId) && (
                <option value="__custom__">Personalizado</option>
              )}
            </select>
          </label>

          <label className="block">
            <span className="mb-1 block text-[11px] text-slate-400">Nome do exercício</span>
            <input
              type="text"
              value={draftName}
              onChange={(e) => {
                setDraftName(e.target.value);
                const matched = catalogExercises.find(
                  (c) => c.name.toLowerCase() === e.target.value.trim().toLowerCase(),
                );
                if (!matched) {
                  setDraftExerciseId(
                    `custom-${e.target.value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'ex'}`,
                  );
                }
              }}
              className="w-full rounded-lg border border-slate-700 bg-[#111827] px-2.5 py-2 text-xs text-white outline-none focus:border-emerald-500"
            />
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="mb-1 block text-[11px] text-slate-400">Equipamento</span>
              <select
                value={draftMode}
                onChange={(e) => setDraftMode(e.target.value as EquipmentMode)}
                className="w-full rounded-lg border border-slate-700 bg-[#111827] px-2 py-2 text-xs text-white outline-none focus:border-emerald-500"
              >
                {ALL_MODES.map((m) => (
                  <option key={m} value={m}>
                    {EQUIPMENT_MODE_LABELS[m]}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-1.5">
              <label className="block">
                <span className="mb-1 block text-[11px] text-slate-400">Rep mín</span>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={draftRepMin}
                  onChange={(e) => setDraftRepMin(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-700 bg-[#111827] px-2 py-2 text-center font-mono text-xs text-white outline-none focus:border-emerald-500"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] text-slate-400">Rep máx</span>
                <input
                  type="number"
                  min={1}
                  max={40}
                  value={draftRepMax}
                  onChange={(e) => setDraftRepMax(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-700 bg-[#111827] px-2 py-2 text-center font-mono text-xs text-white outline-none focus:border-emerald-500"
                />
              </label>
            </div>
          </div>

          {draftMode !== 'bodyweight_extra' && (
            <label className="flex items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={draftIncludeBar}
                onChange={(e) => setDraftIncludeBar(e.target.checked)}
                className="h-4 w-4 rounded accent-emerald-500"
              />
              Incluir peso da barra / halter no cálculo
            </label>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setEditingExercise(false)}
              className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-300"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleSaveExerciseEdit}
              className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950"
            >
              Aplicar Alterações
            </button>
          </div>
        </div>
      )}

      {/* Alerta de Platô / Deload Sugerido (3 sessões seguidas) */}
      {plateau?.isPlateau && (
        <div className="mt-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-2.5">
          <div className="flex items-start gap-2 text-xs text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold leading-snug">{plateau.message}</p>
              {plateau.suggestedDeloadWeight !== null && (
                <button
                  type="button"
                  onClick={() => onApplyDeloadWeight(plateau.suggestedDeloadWeight!)}
                  className="mt-2 rounded-lg border border-amber-500/50 bg-amber-500/20 px-2.5 py-1 text-[11px] font-bold text-amber-100 hover:bg-amber-500/30"
                >
                  Aplicar Deload ({formatKg(plateau.suggestedDeloadWeight)}) às séries pendentes
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Montagem de Anilhas em Tempo Real direto no Card */}
      <div
        className={`mt-3 rounded-xl border px-3 py-2 text-xs ${
          activeSolution.isExact
            ? 'border-slate-800 bg-[#0B1120]'
            : 'border-amber-500/45 bg-amber-500/10'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <Wrench
              className={`h-3.5 w-3.5 shrink-0 ${
                activeSolution.isExact ? 'text-emerald-400' : 'text-amber-400'
              }`}
            />
            <span className="truncate font-semibold text-slate-200">
              {activeSolution.isExact
                ? `Série ${activeSetIndex + 1} (${formatKg(activeWeight)}): ${formatSolutionSummary(activeSolution)}`
                : `Série ${activeSetIndex + 1}: ${formatKg(activeWeight)} não é montável`}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onOpenPlateAssembler(activeWeight)}
            className="shrink-0 text-[11px] font-bold text-emerald-400 hover:text-emerald-300"
          >
            Visualizar
          </button>
        </div>

        {/* Botões de 1 toque para peso real mais próximo se carga impossível */}
        {!activeSolution.isExact && activeSet && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-amber-300">Peso real mais próximo:</span>
            {activeSolution.nearestLower !== null && (
              <button
                type="button"
                onClick={() =>
                  onUpdateSet(activeSetIndex, {
                    weight: activeSolution.nearestLower!,
                    coachAdjusted: false,
                  })
                }
                className="rounded-lg border border-amber-500/50 bg-amber-500/20 px-2.5 py-1 text-[11px] font-bold text-amber-100 active:scale-95"
              >
                Usar {formatKg(activeSolution.nearestLower)}
              </button>
            )}
            {activeSolution.nearestUpper !== null && (
              <button
                type="button"
                onClick={() =>
                  onUpdateSet(activeSetIndex, {
                    weight: activeSolution.nearestUpper!,
                    coachAdjusted: false,
                  })
                }
                className="rounded-lg border border-emerald-500/50 bg-emerald-500/20 px-2.5 py-1 text-[11px] font-bold text-emerald-100 active:scale-95"
              >
                Usar {formatKg(activeSolution.nearestUpper)}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Nota técnica curta se houver */}
      {meta.notes && <p className="mt-2 text-[11px] leading-relaxed text-slate-400">{meta.notes}</p>}

      {/* Lista de Séries com Steppers Táteis (>= 36px) */}
      <div className="mt-3 space-y-2.5">
        {exercise.sets.map((set, index) => {
          const prevSet = previousSets[index];
          const setSolution = solvePlates(
            set.weight,
            exercise.equipmentMode,
            inventory,
            exercise.includeBarWeight,
          );
          const isSetPR = prSetIndices.has(index);
          const set1RM = set.completed ? calculateEpley1RM(set.weight, set.reps) : 0;

          return (
            <div
              key={set.setNumber}
              className={`rounded-xl border p-2.5 transition ${
                isSetPR
                  ? 'border-amber-400/55 bg-amber-500/[0.08]'
                  : set.completed
                    ? 'border-emerald-500/35 bg-emerald-500/[0.06]'
                    : set.coachAdjusted
                      ? 'border-emerald-500/40 bg-[#0B1120]'
                      : 'border-slate-800/90 bg-[#0B1120]'
              }`}
            >
              {/* Topo da série: número, referência anterior e selos */}
              <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex items-center gap-2">
                  <span
                    className={`flex h-5 min-w-5 items-center justify-center rounded-md px-1 font-mono text-[11px] font-bold ${
                      isSetPR
                        ? 'bg-amber-400 text-slate-950'
                        : set.completed
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    S{set.setNumber}
                  </span>

                  <span className="text-[11px] text-slate-400">
                    {prevSet
                      ? `Anterior: ${formatKg(prevSet.weight)} × ${prevSet.reps}`
                      : 'Sem referência anterior'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  {isSetPR && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/60 bg-amber-400/20 px-2 py-0.5 text-[10px] font-extrabold text-amber-300">
                      🏆 PR {set1RM > 0 ? `(${formatKg(set1RM)} 1RM)` : ''}
                    </span>
                  )}

                  {set.coachAdjusted && !set.completed && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                      <Sparkles className="h-3 w-3" />
                      Coach ajustou
                    </span>
                  )}

                  {set.completed && set.coachBadgeLabel && (
                    <span
                      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${getBadgeStyle(set.coachBadge)}`}
                    >
                      {set.coachBadgeLabel}
                    </span>
                  )}
                </div>
              </div>

              {/* Linha 1: Steppers táteis de Carga (via plateSolver) e Reps (1 em 1) — área de toque >= 36px */}
              <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
                {/* Stepper de Carga */}
                <div className="min-w-0">
                  <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    {exercise.equipmentMode === 'dumbbell_pair' ? 'Kg / halter' : 'Carga (kg)'}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={set.completed || setSolution.nearestLower === null}
                      onClick={() => handleStepWeight(index, set.weight, 'down')}
                      aria-label={`Diminuir carga da série ${set.setNumber} para peso real anterior`}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-[#111827] text-slate-200 transition active:scale-95 hover:border-emerald-500/50 disabled:opacity-35"
                    >
                      <Minus className="h-4 w-4" />
                    </button>

                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.5"
                      min="0"
                      disabled={set.completed}
                      value={set.weight}
                      onFocus={() => setFocusedSetIndex(index)}
                      onChange={(e) => {
                        const parsed = Number(e.target.value);
                        onUpdateSet(index, {
                          weight: Number.isFinite(parsed) && parsed >= 0 ? parsed : 0,
                          coachAdjusted: false,
                        });
                        setFocusedSetIndex(index);
                      }}
                      aria-label={`Carga da série ${set.setNumber}`}
                      className={`h-9 w-full min-w-0 rounded-lg border px-1 text-center font-mono text-sm font-bold outline-none disabled:opacity-75 ${
                        !setSolution.isExact && !set.completed
                          ? 'border-amber-500/70 bg-amber-500/10 text-amber-200'
                          : 'border-slate-700 bg-[#111827] text-white focus:border-emerald-500'
                      }`}
                    />

                    <button
                      type="button"
                      disabled={set.completed || setSolution.nearestUpper === null}
                      onClick={() => handleStepWeight(index, set.weight, 'up')}
                      aria-label={`Aumentar carga da série ${set.setNumber} para próximo peso real`}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-[#111827] text-slate-200 transition active:scale-95 hover:border-emerald-500/50 disabled:opacity-35"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Stepper de Repetições */}
                <div className="min-w-0">
                  <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    Repetições
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={set.completed || set.reps <= 0}
                      onClick={() => handleStepReps(index, set.reps, -1)}
                      aria-label={`Diminuir repetições da série ${set.setNumber}`}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-[#111827] text-slate-200 transition active:scale-95 hover:border-emerald-500/50 disabled:opacity-35"
                    >
                      <Minus className="h-4 w-4" />
                    </button>

                    <input
                      type="number"
                      inputMode="numeric"
                      min="0"
                      max="100"
                      disabled={set.completed}
                      value={set.reps}
                      onFocus={() => setFocusedSetIndex(index)}
                      onChange={(e) => {
                        const parsed = Math.floor(Number(e.target.value));
                        onUpdateSet(index, {
                          reps: Number.isFinite(parsed) && parsed >= 0 ? parsed : 0,
                        });
                      }}
                      aria-label={`Repetições da série ${set.setNumber}`}
                      className="h-9 w-full min-w-0 rounded-lg border border-slate-700 bg-[#111827] px-1 text-center font-mono text-sm font-bold text-white outline-none focus:border-emerald-500 disabled:opacity-75"
                    />

                    <button
                      type="button"
                      disabled={set.completed || set.reps >= 100}
                      onClick={() => handleStepReps(index, set.reps, 1)}
                      aria-label={`Aumentar repetições da série ${set.setNumber}`}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-[#111827] text-slate-200 transition active:scale-95 hover:border-emerald-500/50 disabled:opacity-35"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Linha 2: Seletor Tátil de RIR (0, 1, 2, 3+) + Botão Concluir */}
              <div className="mt-2 flex items-center gap-1.5">
                <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  RIR:
                </span>
                <div className="grid flex-1 grid-cols-4 gap-1">
                  {RIR_BUTTONS.map((btn) => {
                    const isSelected = btn.value === 3 ? set.rir >= 3 : set.rir === btn.value;
                    return (
                      <button
                        key={btn.label}
                        type="button"
                        disabled={set.completed}
                        onClick={() => onUpdateSet(index, { rir: btn.value })}
                        className={`h-9 rounded-lg border font-mono text-xs font-bold transition active:scale-95 disabled:opacity-70 ${
                          isSelected
                            ? btn.activeClass
                            : 'border-slate-800 bg-[#111827] text-slate-400 hover:border-slate-700 hover:text-slate-200'
                        }`}
                      >
                        {btn.label}
                      </button>
                    );
                  })}
                </div>

                {set.completed ? (
                  <button
                    type="button"
                    onClick={() => onReopenSet(index)}
                    className="flex h-9 shrink-0 items-center justify-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 text-xs font-bold text-emerald-300 transition hover:bg-emerald-500/25 active:scale-95"
                  >
                    <Check className="h-4 w-4" />
                    Feita
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setFocusedSetIndex(Math.min(index + 1, exercise.sets.length - 1));
                      onCompleteSet(index);
                    }}
                    className="flex h-9 shrink-0 items-center justify-center gap-1 rounded-lg bg-emerald-500 px-3 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 active:scale-95"
                  >
                    <Check className="h-4 w-4" />
                    Concluir
                  </button>
                )}
              </div>

              {/* Alerta rápido de carga impossível na própria série se ela não for a série em foco */}
              {!set.completed && !setSolution.isExact && index !== activeSetIndex && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-amber-300">
                  <span>Carga inexata:</span>
                  {setSolution.nearestLower !== null && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSet(index, { weight: setSolution.nearestLower!, coachAdjusted: false })
                      }
                      className="rounded border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 font-bold text-amber-200"
                    >
                      {formatKg(setSolution.nearestLower)}
                    </button>
                  )}
                  {setSolution.nearestUpper !== null && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSet(index, { weight: setSolution.nearestUpper!, coachAdjusted: false })
                      }
                      className="rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 font-bold text-emerald-200"
                    >
                      {formatKg(setSolution.nearestUpper)}
                    </button>
                  )}
                </div>
              )}

              {/* Instrução curta do Coach após concluir a série */}
              {set.completed && set.coachInstruction && (
                <p className="mt-2 rounded-lg border border-slate-800/80 bg-[#111827]/90 px-2.5 py-1.5 text-[11px] leading-snug text-slate-300">
                  {set.coachInstruction}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {/* Rodapé do Card: Adicionar / Remover séries */}
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5">
        <button
          type="button"
          onClick={onRemoveLastSet}
          disabled={exercise.sets.length <= 1}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0B1120] px-2.5 py-1.5 text-xs font-semibold text-slate-400 transition hover:border-slate-700 hover:text-red-300 disabled:opacity-35"
        >
          <Minus className="h-3.5 w-3.5" />
          Remover série
        </button>

        <button
          type="button"
          onClick={onAddSet}
          className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 text-xs font-bold text-emerald-300 transition hover:bg-emerald-500/20"
        >
          <Plus className="h-3.5 w-3.5" />
          Adicionar série
        </button>
      </div>
    </article>
  );
}
