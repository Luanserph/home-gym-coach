import type {
  CoachBadgeType,
  CoachEvaluationInput,
  CoachEvaluationResult,
  EquipmentMode,
  ExerciseHistoryEntry,
  ExerciseSessionLog,
  PlateInventory,
  PlateauDetectionInput,
  PlateauDetectionResult,
  ReadinessLevel,
  SessionProgressionInput,
  SessionProgressionResult,
  SetLog,
  TrainingPhase,
} from '../types';
import { snapToMountableWeight } from './plateSolver';

export const COACH_BADGE_LABELS: Record<CoachBadgeType, string> = {
  ceiling_hit: '🔥 Teto Batido',
  on_target: '✅ Na Meta',
  too_light: '⬆️ Leve',
  fatigue: '⚠️ Fadiga',
};

export const PHASE_LABELS: Record<TrainingPhase, string> = {
  adaptation: 'Adaptação (Sem. 1–2)',
  progression: 'Progressão (Sem. 3+)',
};

export const READINESS_LABELS: Record<ReadinessLevel, string> = {
  peak: '🔥 100%',
  normal: '⚡ Normal',
  tired: '🔋 Cansado',
};

function roundKg(value: number): number {
  return Math.round(value * 100) / 100;
}

function formatKg(value: number): string {
  return `${Number.isInteger(value) ? value : value.toFixed(1).replace('.', ',')} kg`;
}

function stepWeightUp(
  baseWeight: number,
  mode: EquipmentMode,
  inventory: PlateInventory,
  includeBarWeight: boolean,
  steps = 1,
): number {
  let current = snapToMountableWeight(baseWeight, mode, inventory, includeBarWeight, 'nearest');
  for (let i = 0; i < steps; i++) {
    const next = snapToMountableWeight(current, mode, inventory, includeBarWeight, 'strictly_up');
    if (next <= current) break;
    current = next;
  }
  return current;
}

function stepWeightDown(
  baseWeight: number,
  mode: EquipmentMode,
  inventory: PlateInventory,
  includeBarWeight: boolean,
  reductionRatio = 0.05,
): number {
  const current = snapToMountableWeight(baseWeight, mode, inventory, includeBarWeight, 'nearest');
  const rawTarget = Math.max(0, current * (1 - reductionRatio));
  const snapped = snapToMountableWeight(rawTarget, mode, inventory, includeBarWeight, 'down');
  if (snapped < current) {
    return snapped;
  }
  return snapToMountableWeight(current, mode, inventory, includeBarWeight, 'strictly_down');
}

export interface RestCalculationInput {
  baseRestSeconds: number;
  phase: TrainingPhase;
  readiness: ReadinessLevel;
  rir?: number;
  isFatigued?: boolean;
}

export interface RestCalculationResult {
  recommendedRestSeconds: number;
  restDeltaSeconds: number;
}

/**
 * Calcula o descanso recomendado com base em fase, prontidão e nível de esforço (RIR).
 * - Prontidão 'tired': +30s automáticos
 * - Fase 'adaptation' com RIR <= 1: +30s
 * - Fase 'progression' com falha (RIR === 0) ou fadiga: +30s
 */
export function calculateRecommendedRest(input: RestCalculationInput): RestCalculationResult {
  let delta = 0;

  if (input.readiness === 'tired') {
    delta += 30;
  }

  if (input.phase === 'adaptation' && input.rir !== undefined && input.rir <= 1) {
    delta += 30;
  } else if (
    input.phase === 'progression' &&
    (input.isFatigued === true || (input.rir !== undefined && input.rir <= 0))
  ) {
    delta += 30;
  }

  return {
    recommendedRestSeconds: Math.max(30, input.baseRestSeconds + delta),
    restDeltaSeconds: delta,
  };
}

/**
 * Motor de auto-regulação intra-série.
 * Avalia a série concluída, retorna selo + instrução + descanso ajustado
 * e garante que `suggestedNextWeight` seja sempre um peso realmente montável via `plateSolver`.
 */
export function evaluateCompletedSet(input: CoachEvaluationInput): CoachEvaluationResult {
  const {
    weight,
    reps,
    rir,
    repMin,
    repMax,
    phase,
    readiness,
    equipmentMode,
    inventory,
    includeBarWeight,
    baseRestSeconds,
  } = input;

  const currentMountable = snapToMountableWeight(
    weight,
    equipmentMode,
    inventory,
    includeBarWeight,
    'nearest',
  );

  let badgeType: CoachBadgeType = 'on_target';
  let suggestedNextWeight = currentMountable;
  let instruction = '';
  let isFatigued = false;

  if (phase === 'adaptation') {
    // Fase de Adaptação (Semanas 1–2): alvo RIR 2–3, bloqueia saltos agressivos de carga
    if (rir <= 1 || reps < repMin) {
      badgeType = 'fatigue';
      isFatigued = true;

      if (reps < repMin || rir === 0 || readiness === 'tired') {
        suggestedNextWeight = stepWeightDown(
          currentMountable,
          equipmentMode,
          inventory,
          includeBarWeight,
          0.06,
        );
        const weightMsg =
          suggestedNextWeight < currentMountable
            ? `Reduza para ${formatKg(suggestedNextWeight)} na próxima série`
            : `Mantenha ${formatKg(currentMountable)} com mais controle`;
        instruction = `Esforço acima do alvo de adaptação (RIR 2–3). ${weightMsg} e descanse +30s.`;
      } else {
        suggestedNextWeight = currentMountable;
        instruction = `RIR ${rir} está intenso para adaptação. Mantenha ${formatKg(currentMountable)}, priorize técnica e descanse +30s.`;
      }
    } else if (rir >= 4) {
      badgeType = 'too_light';
      if (reps >= repMax && readiness !== 'tired') {
        const gentleNext = stepWeightUp(
          currentMountable,
          equipmentMode,
          inventory,
          includeBarWeight,
          1,
        );
        const jumpRatio = currentMountable > 0 ? (gentleNext - currentMountable) / currentMountable : 0;
        // Na adaptação bloqueamos saltos agressivos (> 10% quando já há carga relevante)
        if (gentleNext > currentMountable && (currentMountable < 10 || jumpRatio <= 0.1)) {
          suggestedNextWeight = gentleNext;
          instruction = `Carga bem leve (RIR ${rir}). Ajuste conservador para ${formatKg(gentleNext)} mantendo RIR 2–3.`;
        } else {
          suggestedNextWeight = currentMountable;
          instruction = `Carga leve (RIR ${rir}), mas salto bloqueado na adaptação. Mantenha ${formatKg(currentMountable)} e cadencie a descida.`;
        }
      } else {
        suggestedNextWeight = currentMountable;
        instruction = `Carga leve (RIR ${rir}). Mantenha ${formatKg(currentMountable)} na adaptação e foque em controle técnico.`;
      }
    } else if (reps >= repMax) {
      badgeType = 'ceiling_hit';
      suggestedNextWeight = currentMountable;
      instruction = `Teto de ${repMax} reps batido com RIR ${rir}! Salto de carga bloqueado na adaptação — consolide ${formatKg(currentMountable)}.`;
    } else {
      badgeType = 'on_target';
      suggestedNextWeight = currentMountable;
      instruction = `Execução excelente para adaptação (RIR ${rir}). Mantenha ${formatKg(currentMountable)} na próxima série.`;
    }
  } else {
    // Fase de Progressão (Semana 3+): alvo RIR 1–2, aplica Dupla Progressão
    if (reps < repMin || rir <= 0) {
      badgeType = 'fatigue';
      isFatigued = true;

      if (reps < repMin || (rir <= 0 && (reps <= repMin || readiness === 'tired'))) {
        suggestedNextWeight = stepWeightDown(
          currentMountable,
          equipmentMode,
          inventory,
          includeBarWeight,
          0.06,
        );
        const weightMsg =
          suggestedNextWeight < currentMountable
            ? `Reduza para ${formatKg(suggestedNextWeight)}`
            : `Mantenha ${formatKg(currentMountable)} e foque na recuperação`;
        instruction = `Fadiga detectada (${reps} reps, RIR ${rir}). ${weightMsg} para voltar à faixa ${repMin}–${repMax} com RIR 1–2.`;
      } else {
        suggestedNextWeight = currentMountable;
        instruction = `Chegou ao limite (RIR 0). Mantenha ${formatKg(currentMountable)}, evite falha técnica e aproveite o descanso extra.`;
      }
    } else if (rir >= 4) {
      badgeType = 'too_light';
      if (readiness === 'tired') {
        if (reps >= repMax) {
          suggestedNextWeight = stepWeightUp(
            currentMountable,
            equipmentMode,
            inventory,
            includeBarWeight,
            1,
          );
          instruction = `Série muito leve mesmo cansado. Ajuste suave para ${formatKg(suggestedNextWeight)} na próxima.`;
        } else {
          suggestedNextWeight = currentMountable;
          instruction = `Sobrou RIR ${rir}, mas em modo Cansado mantenha ${formatKg(currentMountable)} e busque chegar perto de ${repMax} reps.`;
        }
      } else {
        const oneStep = stepWeightUp(
          currentMountable,
          equipmentMode,
          inventory,
          includeBarWeight,
          1,
        );
        const twoSteps = stepWeightUp(
          currentMountable,
          equipmentMode,
          inventory,
          includeBarWeight,
          2,
        );
        const oneStepRatio =
          currentMountable > 0 ? (oneStep - currentMountable) / currentMountable : 1;

        if (readiness === 'peak' && reps >= repMax && oneStepRatio < 0.05 && twoSteps > oneStep) {
          suggestedNextWeight = twoSteps;
        } else {
          suggestedNextWeight = oneStep;
        }

        instruction =
          suggestedNextWeight > currentMountable
            ? `Carga subestimada (RIR ${rir}). Suba para ${formatKg(suggestedNextWeight)} para entrar em RIR 1–2.`
            : `Carga no teto do inventário (${formatKg(currentMountable)}). Aumente repetições e controle excêntrico.`;
      }
    } else if (reps >= repMax) {
      badgeType = 'ceiling_hit';
      if (readiness === 'tired') {
        suggestedNextWeight = currentMountable;
        instruction = `Teto de ${repMax} reps batido! Como está Cansado, mantenha ${formatKg(currentMountable)} e garanta qualidade com +30s de descanso.`;
      } else if (rir >= 2 || readiness === 'peak' || reps > repMax) {
        const nextUp = stepWeightUp(
          currentMountable,
          equipmentMode,
          inventory,
          includeBarWeight,
          1,
        );
        suggestedNextWeight = nextUp;
        instruction =
          nextUp > currentMountable
            ? `Teto batido com sobra (RIR ${rir})! Suba para ${formatKg(nextUp)} na próxima série.`
            : `Teto batido no limite máximo do inventário (${formatKg(currentMountable)})! Mantenha e busque técnica máxima.`;
      } else {
        suggestedNextWeight = currentMountable;
        instruction = `Teto de ${repMax} reps atingido (RIR 1). Mantenha ${formatKg(currentMountable)} para fechar todas as séries no teto e desbloquear carga.`;
      }
    } else if (rir === 3) {
      badgeType = 'too_light';
      if (readiness === 'peak') {
        const nextUp = stepWeightUp(
          currentMountable,
          equipmentMode,
          inventory,
          includeBarWeight,
          1,
        );
        suggestedNextWeight = nextUp;
        instruction =
          nextUp > currentMountable
            ? `Sobrou RIR 3 com prontidão 100%. Suba para ${formatKg(nextUp)} na próxima série.`
            : `Sobrou RIR 3 no limite do inventário. Busque mais repetições até ${repMax}.`;
      } else {
        suggestedNextWeight = currentMountable;
        instruction = `Ainda leve (RIR 3). Mantenha ${formatKg(currentMountable)} e busque +1 a 2 reps para ficar em RIR 1–2.`;
      }
    } else {
      badgeType = 'on_target';
      suggestedNextWeight = currentMountable;
      instruction = `Na meta (${reps} reps, RIR ${rir}). Mantenha ${formatKg(currentMountable)} e busque progredir em direção a ${repMax} reps.`;
    }
  }

  // Garantia absoluta de que a carga sugerida é 100% montável no inventário
  const verifiedWeight = snapToMountableWeight(
    suggestedNextWeight,
    equipmentMode,
    inventory,
    includeBarWeight,
    'nearest',
  );

  const rest = calculateRecommendedRest({
    baseRestSeconds,
    phase,
    readiness,
    rir,
    isFatigued,
  });

  const weightDelta = roundKg(verifiedWeight - currentMountable);

  return {
    badgeType,
    badgeLabel: COACH_BADGE_LABELS[badgeType],
    instruction,
    suggestedNextWeight: verifiedWeight,
    weightDelta,
    recommendedRestSeconds: rest.recommendedRestSeconds,
    restDeltaSeconds: rest.restDeltaSeconds,
    shouldAdjustNextSet: true,
  };
}

/**
 * Aplica o feedback da avaliação na série recém-concluída e preenche automaticamente
 * a carga da próxima série ainda não concluída com `coachAdjusted: true`.
 */
export function applyCoachToNextSet(
  sets: SetLog[],
  completedSetIndex: number,
  evaluation: CoachEvaluationResult,
): SetLog[] {
  const updated = sets.map((set, index) => {
    if (index === completedSetIndex) {
      return {
        ...set,
        completed: true,
        coachBadge: evaluation.badgeType,
        coachBadgeLabel: evaluation.badgeLabel,
        coachInstruction: evaluation.instruction,
      };
    }
    return { ...set };
  });

  const nextPendingIndex = updated.findIndex(
    (set, index) => index > completedSetIndex && !set.completed,
  );

  if (nextPendingIndex !== -1 && evaluation.shouldAdjustNextSet) {
    updated[nextPendingIndex] = {
      ...updated[nextPendingIndex],
      weight: evaluation.suggestedNextWeight,
      coachAdjusted: true,
    };
  }

  return updated;
}

/**
 * Avalia a progressão entre sessões (Dupla Progressão):
 * Quando todas as séries concluídas atingirem `repMax` com `RIR >= 1` na fase `progression`,
 * desbloqueia a próxima carga real montável para a sessão seguinte.
 */
export function evaluateSessionProgression(
  input: SessionProgressionInput,
): SessionProgressionResult {
  const { sets, repMax, phase, equipmentMode, inventory, includeBarWeight } = input;
  const completedSets = sets.filter((s) => s.completed);

  if (completedSets.length === 0) {
    const base = snapToMountableWeight(0, equipmentMode, inventory, includeBarWeight, 'nearest');
    return {
      unlockedNextWeight: false,
      currentWorkingWeight: base,
      recommendedNextSessionWeight: base,
      atInventoryCeiling: false,
      message: 'Nenhuma série concluída para calcular progressão.',
    };
  }

  const maxSessionWeight = Math.max(...completedSets.map((s) => s.weight));
  const workingWeight = snapToMountableWeight(
    maxSessionWeight,
    equipmentMode,
    inventory,
    includeBarWeight,
    'nearest',
  );

  const allHitCeiling = completedSets.every((s) => s.reps >= repMax && s.rir >= 1);

  if (phase === 'adaptation') {
    return {
      unlockedNextWeight: false,
      currentWorkingWeight: workingWeight,
      recommendedNextSessionWeight: workingWeight,
      atInventoryCeiling: false,
      message: allHitCeiling
        ? `Todas as séries bateram ${repMax} reps com RIR >= 1, mas saltos entre sessões aguardam a fase de Progressão (Semana 3+).`
        : `Continue consolidando técnica com ${formatKg(workingWeight)} na fase de Adaptação.`,
    };
  }

  if (allHitCeiling) {
    const nextWeight = stepWeightUp(
      workingWeight,
      equipmentMode,
      inventory,
      includeBarWeight,
      1,
    );

    if (nextWeight > workingWeight) {
      return {
        unlockedNextWeight: true,
        currentWorkingWeight: workingWeight,
        recommendedNextSessionWeight: nextWeight,
        atInventoryCeiling: false,
        message: `Dupla progressão concluída! Próxima sessão desbloqueada para ${formatKg(nextWeight)}.`,
      };
    }

    return {
      unlockedNextWeight: false,
      currentWorkingWeight: workingWeight,
      recommendedNextSessionWeight: workingWeight,
      atInventoryCeiling: true,
      message: `Todas as séries no teto com a carga máxima do inventário (${formatKg(workingWeight)}). Aumente repetições ou reduza pausas.`,
    };
  }

  return {
    unlockedNextWeight: false,
    currentWorkingWeight: workingWeight,
    recommendedNextSessionWeight: workingWeight,
    atInventoryCeiling: false,
    message: `Mantenha ${formatKg(workingWeight)} na próxima sessão até completar ${repMax} reps (RIR >= 1) em todas as séries.`,
  };
}

interface SessionPerformanceSummary {
  maxWeight: number;
  totalReps: number;
}

function summarizeSessionPerformance(entry: ExerciseHistoryEntry): SessionPerformanceSummary | null {
  const completed = entry.sets.filter((s) => s.completed);
  if (completed.length === 0) return null;

  const maxWeight = Math.max(...completed.map((s) => s.weight));
  const totalReps = completed.reduce((acc, s) => acc + s.reps, 0);
  return { maxWeight, totalReps };
}

function didSessionProgress(
  prev: SessionPerformanceSummary,
  curr: SessionPerformanceSummary,
): boolean {
  if (curr.maxWeight > prev.maxWeight) return true;
  if (curr.maxWeight === prev.maxWeight && curr.totalReps > prev.totalReps) return true;
  return false;
}

/**
 * Detecta estagnação (platô) quando o usuário mantém carga e repetições estagnadas
 * ou em queda por 3 sessões seguidas no mesmo exercício, sugerindo Deload (-10% encaixado
 * no `plateSolver`) ou ajuste de faixa de repetições.
 */
export function detectPlateau(input: PlateauDetectionInput): PlateauDetectionResult {
  const { history, equipmentMode, inventory, includeBarWeight, repMin, repMax } = input;

  const sortedSummaries = [...history]
    .sort((a, b) => new Date(a.completedAt).getTime() - new Date(b.completedAt).getTime())
    .map(summarizeSessionPerformance)
    .filter((summary): summary is SessionPerformanceSummary => summary !== null);

  if (sortedSummaries.length < 3) {
    const latest = sortedSummaries[sortedSummaries.length - 1] ?? null;
    return {
      isPlateau: false,
      stagnantSessionsCount: sortedSummaries.length,
      currentWeight: latest ? latest.maxWeight : null,
      suggestedDeloadWeight: null,
      message: 'Histórico insuficiente para detectar platô (mínimo de 3 sessões).',
    };
  }

  // Conta quantas sessões consecutivas terminando na mais recente ficaram sem progresso
  let stagnantStreak = 1;
  for (let i = sortedSummaries.length - 1; i >= 1; i--) {
    const curr = sortedSummaries[i];
    const prev = sortedSummaries[i - 1];
    if (!didSessionProgress(prev, curr)) {
      stagnantStreak++;
    } else {
      break;
    }
  }

  const latest = sortedSummaries[sortedSummaries.length - 1];
  const currentMountable = snapToMountableWeight(
    latest.maxWeight,
    equipmentMode,
    inventory,
    includeBarWeight,
    'nearest',
  );

  if (stagnantStreak >= 3) {
    let deloadWeight = currentMountable;
    if (currentMountable > 0) {
      const rawDeload = currentMountable * 0.9;
      const snappedDown = snapToMountableWeight(
        rawDeload,
        equipmentMode,
        inventory,
        includeBarWeight,
        'down',
      );
      deloadWeight =
        snappedDown < currentMountable
          ? snappedDown
          : snapToMountableWeight(
              currentMountable,
              equipmentMode,
              inventory,
              includeBarWeight,
              'strictly_down',
            );
    }

    const altRepRange = `${repMin + 2}–${repMax + 2}`;
    const deloadInstruction =
      deloadWeight < currentMountable
        ? `Reduza a carga ~10% para ${formatKg(deloadWeight)} por 1 semana ou ajuste a faixa para ${altRepRange} reps.`
        : `Faça 1 semana de deload reduzindo 1 série de trabalho ou ajuste a faixa para ${altRepRange} reps.`;

    return {
      isPlateau: true,
      stagnantSessionsCount: stagnantStreak,
      currentWeight: currentMountable,
      suggestedDeloadWeight: deloadWeight,
      suggestedRepRange: altRepRange,
      message: `Platô / Deload Sugerido: ${stagnantStreak} sessões seguidas sem evolução. ${deloadInstruction}`,
    };
  }

  return {
    isPlateau: false,
    stagnantSessionsCount: stagnantStreak,
    currentWeight: currentMountable,
    suggestedDeloadWeight: null,
    message: 'Progressão ativa nas últimas sessões.',
  };
}

/**
 * Calcula o 1RM estimado pela fórmula de Epley: weight * (1 + reps / 30).
 */
export function calculateEpley1RM(weight: number, reps: number): number {
  if (!Number.isFinite(weight) || !Number.isFinite(reps) || weight <= 0 || reps <= 0) {
    return 0;
  }
  if (reps === 1) {
    return Math.round(weight * 10) / 10;
  }
  return Math.round(weight * (1 + reps / 30) * 10) / 10;
}

/**
 * Retorna a melhor marca histórica de 1RM estimado (Epley) registrada para um exercício.
 */
export function getHistoricalBest1RM(history: ExerciseHistoryEntry[]): number {
  let best = 0;
  for (const entry of history) {
    for (const set of entry.sets) {
      if (!set.completed) continue;
      const estimated = calculateEpley1RM(set.weight, set.reps);
      if (estimated > best) {
        best = estimated;
      }
    }
  }
  return best;
}

/**
 * Verifica se uma série superou o recorde pessoal histórico (1RM de Epley) daquele exercício.
 */
export function isPersonalRecord(
  weight: number,
  reps: number,
  historicalBest1RM: number,
): boolean {
  if (historicalBest1RM <= 0) return false;
  const current1RM = calculateEpley1RM(weight, reps);
  return current1RM > historicalBest1RM;
}

/**
 * Calcula a tonelagem total (kg movidos) das séries concluídas de uma lista de exercícios.
 * No modo `dumbbell_pair`, multiplica por 2 para refletir os dois halteres simultâneos.
 */
export function calculateSessionTonnage(exercises: ExerciseSessionLog[]): number {
  let total = 0;
  for (const ex of exercises) {
    const multiplier = ex.equipmentMode === 'dumbbell_pair' ? 2 : 1;
    for (const set of ex.sets) {
      if (!set.completed) continue;
      total += set.weight * multiplier * set.reps;
    }
  }
  return Math.round(total);
}

