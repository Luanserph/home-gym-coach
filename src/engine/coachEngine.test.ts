import { describe, expect, it } from 'vitest';
import { DEFAULT_INVENTORY } from '../data/defaultInventory';
import type { EquipmentMode, ExerciseHistoryEntry, SetLog } from '../types';
import {
  applyCoachToNextSet,
  calculateRecommendedRest,
  detectPlateau,
  evaluateCompletedSet,
  evaluateSessionProgression,
} from './coachEngine';
import { solvePlates } from './plateSolver';

describe('coachEngine — ajuste automático de descanso', () => {
  it('adiciona +30s quando prontidão é tired e +30s adicionais em adaptation com RIR <= 1', () => {
    const normalRest = calculateRecommendedRest({
      baseRestSeconds: 90,
      phase: 'progression',
      readiness: 'normal',
      rir: 2,
    });
    expect(normalRest.recommendedRestSeconds).toBe(90);
    expect(normalRest.restDeltaSeconds).toBe(0);

    const tiredRest = calculateRecommendedRest({
      baseRestSeconds: 90,
      phase: 'progression',
      readiness: 'tired',
      rir: 2,
    });
    expect(tiredRest.recommendedRestSeconds).toBe(120);
    expect(tiredRest.restDeltaSeconds).toBe(30);

    const adaptationLowRir = calculateRecommendedRest({
      baseRestSeconds: 90,
      phase: 'adaptation',
      readiness: 'normal',
      rir: 1,
    });
    expect(adaptationLowRir.recommendedRestSeconds).toBe(120);
    expect(adaptationLowRir.restDeltaSeconds).toBe(30);

    const adaptationLowRirTired = calculateRecommendedRest({
      baseRestSeconds: 90,
      phase: 'adaptation',
      readiness: 'tired',
      rir: 0,
    });
    expect(adaptationLowRirTired.recommendedRestSeconds).toBe(150);
    expect(adaptationLowRirTired.restDeltaSeconds).toBe(60);
  });
});

describe('coachEngine — auto-regulação intra-série', () => {
  it('na fase adaptation bloqueia saltos agressivos no teto batido e alerta fadiga se RIR <= 1', () => {
    const ceilingInAdaptation = evaluateCompletedSet({
      weight: 30,
      reps: 10,
      rir: 2,
      repMin: 8,
      repMax: 10,
      phase: 'adaptation',
      readiness: 'normal',
      equipmentMode: 'barbell_straight',
      inventory: DEFAULT_INVENTORY,
      includeBarWeight: true,
      baseRestSeconds: 120,
    });
    expect(ceilingInAdaptation.badgeType).toBe('ceiling_hit');
    expect(ceilingInAdaptation.badgeLabel).toBe('🔥 Teto Batido');
    expect(ceilingInAdaptation.suggestedNextWeight).toBe(30);
    expect(ceilingInAdaptation.weightDelta).toBe(0);

    const lowRirInAdaptation = evaluateCompletedSet({
      weight: 30,
      reps: 8,
      rir: 1,
      repMin: 8,
      repMax: 10,
      phase: 'adaptation',
      readiness: 'normal',
      equipmentMode: 'barbell_straight',
      inventory: DEFAULT_INVENTORY,
      includeBarWeight: true,
      baseRestSeconds: 120,
    });
    expect(lowRirInAdaptation.badgeType).toBe('fatigue');
    expect(lowRirInAdaptation.badgeLabel).toBe('⚠️ Fadiga');
    expect(lowRirInAdaptation.recommendedRestSeconds).toBe(150);
    expect(lowRirInAdaptation.restDeltaSeconds).toBe(30);
  });

  it('na fase progression sobe para a próxima carga montável ao bater teto com folga', () => {
    const result = evaluateCompletedSet({
      weight: 30,
      reps: 10,
      rir: 2,
      repMin: 8,
      repMax: 10,
      phase: 'progression',
      readiness: 'normal',
      equipmentMode: 'barbell_straight',
      inventory: DEFAULT_INVENTORY,
      includeBarWeight: true,
      baseRestSeconds: 120,
    });

    expect(result.badgeType).toBe('ceiling_hit');
    expect(result.badgeLabel).toBe('🔥 Teto Batido');
    expect(result.suggestedNextWeight).toBe(31);
    expect(solvePlates(result.suggestedNextWeight, 'barbell_straight', DEFAULT_INVENTORY, true).isExact).toBe(
      true,
    );
  });

  it('com prontidão tired reduz exigência de salto no teto batido e adiciona +30s no descanso', () => {
    const tiredCeiling = evaluateCompletedSet({
      weight: 30,
      reps: 10,
      rir: 2,
      repMin: 8,
      repMax: 10,
      phase: 'progression',
      readiness: 'tired',
      equipmentMode: 'barbell_straight',
      inventory: DEFAULT_INVENTORY,
      includeBarWeight: true,
      baseRestSeconds: 120,
    });

    expect(tiredCeiling.badgeType).toBe('ceiling_hit');
    expect(tiredCeiling.suggestedNextWeight).toBe(30);
    expect(tiredCeiling.recommendedRestSeconds).toBe(150);
  });

  it('reduz carga para um peso real montável quando há fadiga abaixo de repMin', () => {
    const fatigued = evaluateCompletedSet({
      weight: 22,
      reps: 5,
      rir: 0,
      repMin: 8,
      repMax: 10,
      phase: 'progression',
      readiness: 'normal',
      equipmentMode: 'dumbbell_pair',
      inventory: DEFAULT_INVENTORY,
      includeBarWeight: true,
      baseRestSeconds: 120,
    });

    expect(fatigued.badgeType).toBe('fatigue');
    expect(fatigued.badgeLabel).toBe('⚠️ Fadiga');
    expect(fatigued.suggestedNextWeight).toBeLessThan(22);
    expect(fatigued.recommendedRestSeconds).toBe(150);
    expect(solvePlates(fatigued.suggestedNextWeight, 'dumbbell_pair', DEFAULT_INVENTORY, true).isExact).toBe(
      true,
    );
  });

  it('identifica série leve (RIR >= 4) e sugere subida encaixada no plateSolver', () => {
    const light = evaluateCompletedSet({
      weight: 14,
      reps: 12,
      rir: 4,
      repMin: 10,
      repMax: 12,
      phase: 'progression',
      readiness: 'peak',
      equipmentMode: 'barbell_ez',
      inventory: DEFAULT_INVENTORY,
      includeBarWeight: true,
      baseRestSeconds: 90,
    });

    expect(light.badgeType).toBe('too_light');
    expect(light.badgeLabel).toBe('⬆️ Leve');
    expect(light.suggestedNextWeight).toBeGreaterThan(14);
    expect(solvePlates(light.suggestedNextWeight, 'barbell_ez', DEFAULT_INVENTORY, true).isExact).toBe(true);
  });

  it('garante que toda carga sugerida seja exatamente montável em todos os 5 modos mesmo com entrada inexata', () => {
    const modes: EquipmentMode[] = [
      'barbell_straight',
      'barbell_ez',
      'dumbbell_single',
      'dumbbell_pair',
      'bodyweight_extra',
    ];

    for (const mode of modes) {
      const evalResult = evaluateCompletedSet({
        weight: 13.7, // peso arbitrário não montável
        reps: 9,
        rir: 2,
        repMin: 8,
        repMax: 10,
        phase: 'progression',
        readiness: 'normal',
        equipmentMode: mode,
        inventory: DEFAULT_INVENTORY,
        includeBarWeight: true,
        baseRestSeconds: 90,
      });

      const solved = solvePlates(evalResult.suggestedNextWeight, mode, DEFAULT_INVENTORY, true);
      expect(solved.isExact, `Peso sugerido ${evalResult.suggestedNextWeight} não montável em ${mode}`).toBe(
        true,
      );
    }
  });

  it('preenche automaticamente a próxima série pendente marcando coachAdjusted=true', () => {
    const initialSets: SetLog[] = [
      { setNumber: 1, weight: 30, reps: 10, rir: 2, completed: true },
      { setNumber: 2, weight: 30, reps: 10, rir: 2, completed: false },
      { setNumber: 3, weight: 30, reps: 10, rir: 2, completed: false },
    ];

    const evaluation = evaluateCompletedSet({
      weight: 30,
      reps: 10,
      rir: 2,
      repMin: 8,
      repMax: 10,
      phase: 'progression',
      readiness: 'normal',
      equipmentMode: 'barbell_straight',
      inventory: DEFAULT_INVENTORY,
      includeBarWeight: true,
      baseRestSeconds: 120,
    });

    const updated = applyCoachToNextSet(initialSets, 0, evaluation);

    expect(updated[0].coachBadge).toBe('ceiling_hit');
    expect(updated[0].coachBadgeLabel).toBe('🔥 Teto Batido');
    expect(updated[1].weight).toBe(evaluation.suggestedNextWeight);
    expect(updated[1].coachAdjusted).toBe(true);
    expect(updated[2].coachAdjusted).toBeUndefined();
    expect(updated[2].weight).toBe(30);
  });
});

describe('coachEngine — dupla progressão entre sessões', () => {
  it('desbloqueia a próxima carga montável quando todas as séries batem repMax com RIR >= 1 em progression', () => {
    const sets: SetLog[] = [
      { setNumber: 1, weight: 40, reps: 10, rir: 2, completed: true },
      { setNumber: 2, weight: 40, reps: 10, rir: 1, completed: true },
      { setNumber: 3, weight: 40, reps: 10, rir: 1, completed: true },
    ];

    const progression = evaluateSessionProgression({
      sets,
      repMin: 6,
      repMax: 10,
      phase: 'progression',
      equipmentMode: 'barbell_straight',
      inventory: DEFAULT_INVENTORY,
      includeBarWeight: true,
    });

    expect(progression.unlockedNextWeight).toBe(true);
    expect(progression.recommendedNextSessionWeight).toBe(41);
    expect(
      solvePlates(progression.recommendedNextSessionWeight, 'barbell_straight', DEFAULT_INVENTORY, true)
        .isExact,
    ).toBe(true);
  });

  it('não desbloqueia nova carga se alguma série ficar abaixo de repMax, com RIR 0 ou na fase adaptation', () => {
    const incompleteCeilingSets: SetLog[] = [
      { setNumber: 1, weight: 40, reps: 10, rir: 2, completed: true },
      { setNumber: 2, weight: 40, reps: 9, rir: 1, completed: true },
      { setNumber: 3, weight: 40, reps: 10, rir: 1, completed: true },
    ];

    const resIncomplete = evaluateSessionProgression({
      sets: incompleteCeilingSets,
      repMin: 6,
      repMax: 10,
      phase: 'progression',
      equipmentMode: 'barbell_straight',
      inventory: DEFAULT_INVENTORY,
      includeBarWeight: true,
    });
    expect(resIncomplete.unlockedNextWeight).toBe(false);
    expect(resIncomplete.recommendedNextSessionWeight).toBe(40);

    const zeroRirSets: SetLog[] = [
      { setNumber: 1, weight: 40, reps: 10, rir: 1, completed: true },
      { setNumber: 2, weight: 40, reps: 10, rir: 0, completed: true },
    ];
    const resZeroRir = evaluateSessionProgression({
      sets: zeroRirSets,
      repMin: 6,
      repMax: 10,
      phase: 'progression',
      equipmentMode: 'barbell_straight',
      inventory: DEFAULT_INVENTORY,
      includeBarWeight: true,
    });
    expect(resZeroRir.unlockedNextWeight).toBe(false);

    const resAdaptation = evaluateSessionProgression({
      sets: [
        { setNumber: 1, weight: 40, reps: 10, rir: 2, completed: true },
        { setNumber: 2, weight: 40, reps: 10, rir: 2, completed: true },
      ],
      repMin: 6,
      repMax: 10,
      phase: 'adaptation',
      equipmentMode: 'barbell_straight',
      inventory: DEFAULT_INVENTORY,
      includeBarWeight: true,
    });
    expect(resAdaptation.unlockedNextWeight).toBe(false);
  });

  it('sinaliza atInventoryCeiling quando o usuário bate o teto na carga máxima do inventário', () => {
    const maxSets: SetLog[] = [
      { setNumber: 1, weight: 84, reps: 10, rir: 1, completed: true },
      { setNumber: 2, weight: 84, reps: 10, rir: 1, completed: true },
    ];

    const res = evaluateSessionProgression({
      sets: maxSets,
      repMin: 6,
      repMax: 10,
      phase: 'progression',
      equipmentMode: 'barbell_straight',
      inventory: DEFAULT_INVENTORY,
      includeBarWeight: true,
    });

    expect(res.unlockedNextWeight).toBe(false);
    expect(res.atInventoryCeiling).toBe(true);
    expect(res.recommendedNextSessionWeight).toBe(84);
  });
});

describe('coachEngine — detecção de estagnação / platô em 3 sessões', () => {
  const makeEntry = (dateIso: string, weight: number, repsList: number[]): ExerciseHistoryEntry => ({
    completedAt: dateIso,
    sets: repsList.map((reps, i) => ({
      setNumber: i + 1,
      weight,
      reps,
      rir: 1,
      completed: true,
    })),
  });

  it('emite alerta de Platô / Deload Sugerido (-10% encaixado no plateSolver) após 3 sessões estagnadas', () => {
    const history: ExerciseHistoryEntry[] = [
      makeEntry('2026-11-20T18:00:00.000Z', 50, [8, 8, 7]),
      makeEntry('2026-11-24T18:00:00.000Z', 50, [8, 8, 7]),
      makeEntry('2026-11-28T18:00:00.000Z', 50, [8, 7, 7]), // em queda na 3ª
    ];

    const plateau = detectPlateau({
      history,
      equipmentMode: 'barbell_straight',
      inventory: DEFAULT_INVENTORY,
      includeBarWeight: true,
      repMin: 6,
      repMax: 10,
    });

    expect(plateau.isPlateau).toBe(true);
    expect(plateau.stagnantSessionsCount).toBe(3);
    expect(plateau.currentWeight).toBe(50);
    // -10% de 50 kg = 45 kg (exatamente montável na barra reta: 8 + 18.5/lado)
    expect(plateau.suggestedDeloadWeight).toBe(45);
    expect(
      solvePlates(plateau.suggestedDeloadWeight!, 'barbell_straight', DEFAULT_INVENTORY, true).isExact,
    ).toBe(true);
    expect(plateau.message).toContain('Platô / Deload Sugerido');
  });

  it('não dispara platô quando há evolução em carga ou repetições dentro das últimas 3 sessões', () => {
    const progressingHistory: ExerciseHistoryEntry[] = [
      makeEntry('2026-11-28T18:00:00.000Z', 50, [9, 9, 8]), // fora de ordem propositalmente
      makeEntry('2026-11-20T18:00:00.000Z', 50, [8, 8, 7]),
      makeEntry('2026-11-24T18:00:00.000Z', 50, [8, 8, 8]),
    ];

    const plateau = detectPlateau({
      history: progressingHistory,
      equipmentMode: 'barbell_straight',
      inventory: DEFAULT_INVENTORY,
      includeBarWeight: true,
      repMin: 6,
      repMax: 10,
    });

    expect(plateau.isPlateau).toBe(false);
    expect(plateau.suggestedDeloadWeight).toBeNull();
  });

  it('não dispara platô com menos de 3 sessões no histórico', () => {
    const shortHistory: ExerciseHistoryEntry[] = [
      makeEntry('2026-11-20T18:00:00.000Z', 50, [8, 8, 8]),
      makeEntry('2026-11-24T18:00:00.000Z', 50, [8, 8, 8]),
    ];

    const plateau = detectPlateau({
      history: shortHistory,
      equipmentMode: 'barbell_straight',
      inventory: DEFAULT_INVENTORY,
      includeBarWeight: true,
      repMin: 6,
      repMax: 10,
    });

    expect(plateau.isPlateau).toBe(false);
  });
});
