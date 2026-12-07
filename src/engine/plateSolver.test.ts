import { describe, expect, it } from 'vitest';
import {
  DEFAULT_INVENTORY,
  getTotalPlateCount,
  getTotalPlatesWeight,
} from '../data/defaultInventory';
import { EXERCISE_GUIDES } from '../data/exerciseGuides';
import { WORKOUT_TEMPLATES } from '../data/workouts';
import type { PlateInventory } from '../types';
import {
  getAchievableWeights,
  snapToMountableWeight,
  solvePlates,
  toWeightUnits,
} from './plateSolver';

function countPhysicalPlates(plates: number[]): Map<number, number> {
  const counts = new Map<number, number>();
  for (const w of plates) {
    const u = toWeightUnits(w);
    counts.set(u, (counts.get(u) ?? 0) + 1);
  }
  return counts;
}

describe('Inventário padrão e integridade dos dados', () => {
  it('possui exatamente 26 anilhas totalizando 76 kg e pesos padrão das barras', () => {
    expect(getTotalPlateCount(DEFAULT_INVENTORY)).toBe(26);
    expect(getTotalPlatesWeight(DEFAULT_INVENTORY)).toBe(76);
    expect(DEFAULT_INVENTORY.bars).toEqual({ straight: 8, ez: 6, dumbbell: 2 });
  });

  it('contém os 5 treinos completos e todos os exercícios possuem guia técnico', () => {
    expect(WORKOUT_TEMPLATES).toHaveLength(5);
    expect(WORKOUT_TEMPLATES.map((w) => w.id)).toEqual([
      'upper_a',
      'lower_a',
      'upper_b',
      'lower_b',
      'upper_c',
    ]);

    for (const workout of WORKOUT_TEMPLATES) {
      expect(workout.exercises.length).toBeGreaterThanOrEqual(5);
      for (const exercise of workout.exercises) {
        const guide = EXERCISE_GUIDES[exercise.id];
        expect(guide, `Guia ausente para exercício: ${exercise.id}`).toBeDefined();
        expect(guide.primaryMuscles.length).toBeGreaterThan(0);
        expect(guide.checklist.setup.length).toBeGreaterThan(10);
        expect(guide.checklist.execution.length).toBeGreaterThan(10);
        expect(guide.checklist.commonMistake.length).toBeGreaterThan(10);
      }
    }
  });
});

describe('plateSolver — modos simétricos (barra reta, barra W, halter único)', () => {
  it('resolve barra reta vazia (8 kg) e sem peso da barra (0 kg)', () => {
    const withBar = solvePlates(8, 'barbell_straight', DEFAULT_INVENTORY, true);
    expect(withBar.isExact).toBe(true);
    expect(withBar.achievedWeight).toBe(8);
    expect(withBar.platesPerSide).toEqual([]);
    expect(withBar.totalPieces).toBe(0);

    const withoutBar = solvePlates(0, 'barbell_straight', DEFAULT_INVENTORY, false);
    expect(withoutBar.isExact).toBe(true);
    expect(withoutBar.achievedWeight).toBe(0);
    expect(withoutBar.totalPieces).toBe(0);
  });

  it('minimiza o número de peças na barra reta e barra W', () => {
    // 28 kg na barra reta = 8 kg barra + 10 kg/lado (2 peças)
    const barbell28 = solvePlates(28, 'barbell_straight', DEFAULT_INVENTORY, true);
    expect(barbell28.isExact).toBe(true);
    expect(barbell28.platesPerSide).toEqual([10]);
    expect(barbell28.totalPieces).toBe(2);

    // 20 kg na barra W = 6 kg barra + 7 kg/lado -> [5, 2] ou [4, 3] (4 peças totais, anilha maior vence: [5, 2])
    const ez20 = solvePlates(20, 'barbell_ez', DEFAULT_INVENTORY, true);
    expect(ez20.isExact).toBe(true);
    expect(ez20.platesPerSide).toEqual([5, 2]);
    expect(ez20.totalPieces).toBe(4);
  });

  it('resolve 1 halter (dumbbell_single) respeitando pares simétricos', () => {
    // 18 kg no halter único = 2 kg halter + 8 kg/lado -> [5, 3] (4 peças)
    const single18 = solvePlates(18, 'dumbbell_single', DEFAULT_INVENTORY, true);
    expect(single18.isExact).toBe(true);
    expect(single18.platesPerSide).toEqual([5, 3]);
    expect(single18.totalPieces).toBe(4);
    expect(single18.barWeight).toBe(2);
  });

  it('atinge o peso máximo exato com todas as 26 anilhas na barra reta (84 kg)', () => {
    const maxBarbell = solvePlates(84, 'barbell_straight', DEFAULT_INVENTORY, true);
    expect(maxBarbell.isExact).toBe(true);
    expect(maxBarbell.achievedWeight).toBe(84);
    expect(maxBarbell.totalPieces).toBe(26);
    expect(maxBarbell.nearestUpper).toBeNull();
  });

  it('retorna nearestLower e nearestUpper corretos para pesos não montáveis', () => {
    // 8 kg barra + 0.5 kg/lado (9 kg total) não é montável pois menor anilha é 1 kg (mínimo 10 kg)
    const unmountable9 = solvePlates(9, 'barbell_straight', DEFAULT_INVENTORY, true);
    expect(unmountable9.isExact).toBe(false);
    expect(unmountable9.platesPerSide).toEqual([]);
    expect(unmountable9.nearestLower).toBe(8);
    expect(unmountable9.nearestUpper).toBe(10);

    // Peso abaixo da barra
    const belowBar = solvePlates(5, 'barbell_straight', DEFAULT_INVENTORY, true);
    expect(belowBar.isExact).toBe(false);
    expect(belowBar.nearestLower).toBeNull();
    expect(belowBar.nearestUpper).toBe(8);

    // Peso acima do máximo do inventário
    const aboveMax = solvePlates(100, 'barbell_straight', DEFAULT_INVENTORY, true);
    expect(aboveMax.isExact).toBe(false);
    expect(aboveMax.nearestLower).toBe(84);
    expect(aboveMax.nearestUpper).toBeNull();
  });

  it('funciona corretamente quando includeBarWeight é false', () => {
    const platesOnly20 = solvePlates(20, 'barbell_straight', DEFAULT_INVENTORY, false);
    expect(platesOnly20.isExact).toBe(true);
    expect(platesOnly20.barWeight).toBe(0);
    expect(platesOnly20.platesPerSide).toEqual([10]);
    expect(platesOnly20.totalPieces).toBe(2);
  });
});

describe('plateSolver — modo dumbbell_pair (idênticos e equivalentes)', () => {
  it('prioriza 2 halteres idênticos quando existem 4 unidades da mesma anilha', () => {
    // 7 kg por halter = 2 kg barra + 2.5 kg/lado (existem 4 anilhas de 2.5 kg)
    const pair7 = solvePlates(7, 'dumbbell_pair', DEFAULT_INVENTORY, true);
    expect(pair7.isExact).toBe(true);
    expect(pair7.isIdenticalPair).toBe(true);
    expect(pair7.dumbbells?.[0].perSide).toEqual([2.5]);
    expect(pair7.dumbbells?.[1].perSide).toEqual([2.5]);
    expect(pair7.totalPieces).toBe(4);
    expect(pair7.totalCombinedWeight).toBe(14);

    // 10 kg por halter = 2 kg barra + 4 kg/lado -> 2.5 + 1.5 existe em 4+ unidades, prioriza idêntico
    const pair10 = solvePlates(10, 'dumbbell_pair', DEFAULT_INVENTORY, true);
    expect(pair10.isExact).toBe(true);
    expect(pair10.isIdenticalPair).toBe(true);
    expect(pair10.dumbbells?.[0].perSide).toEqual([2.5, 1.5]);
    expect(pair10.dumbbells?.[1].perSide).toEqual([2.5, 1.5]);
  });

  it('resolve 2 halteres equivalentes sem reutilizar a mesma anilha física (ex.: 22 kg/halter = 10 kg/lado)', () => {
    const pair22 = solvePlates(22, 'dumbbell_pair', DEFAULT_INVENTORY, true);
    expect(pair22.isExact).toBe(true);
    expect(pair22.isIdenticalPair).toBe(false);
    expect(pair22.dumbbells).toBeDefined();
    expect(pair22.totalCombinedWeight).toBe(44);

    const [h1, h2] = pair22.dumbbells!;
    const sumH1 = h1.perSide.reduce((acc, w) => acc + w, 0);
    const sumH2 = h2.perSide.reduce((acc, w) => acc + w, 0);
    expect(sumH1).toBe(10);
    expect(sumH2).toBe(10);
    expect(h1.perSide).toEqual([10]);
    expect(h2.perSide.length).toBe(3);
    expect(pair22.totalPieces).toBe(8);
  });

  it('monta o limite máximo de 40 kg por halter (80 kg combinados) usando todas as 26 anilhas', () => {
    const maxPair = solvePlates(40, 'dumbbell_pair', DEFAULT_INVENTORY, true);
    expect(maxPair.isExact).toBe(true);
    expect(maxPair.isIdenticalPair).toBe(false);
    expect(maxPair.totalPieces).toBe(26);
    expect(maxPair.totalCombinedWeight).toBe(80);
    expect(maxPair.nearestUpper).toBeNull();
  });

  it('garante invariante física para TODOS os pesos montáveis em dumbbell_pair (nunca reutiliza anilhas)', () => {
    const achievable = getAchievableWeights('dumbbell_pair', DEFAULT_INVENTORY, true);
    expect(achievable.length).toBeGreaterThan(25);

    const inventoryByUnits = new Map(
      DEFAULT_INVENTORY.plates.map((p) => [toWeightUnits(p.weight), p.quantity]),
    );

    for (const target of achievable) {
      const sol = solvePlates(target, 'dumbbell_pair', DEFAULT_INVENTORY, true);
      expect(sol.isExact, `Falha ao resolver ${target} kg`).toBe(true);
      expect(sol.dumbbells).toBeDefined();

      const [h1, h2] = sol.dumbbells!;
      const expectedPerSideUnits = toWeightUnits(target - 2) / 2;
      const h1Units = h1.perSide.reduce((acc, w) => acc + toWeightUnits(w), 0);
      const h2Units = h2.perSide.reduce((acc, w) => acc + toWeightUnits(w), 0);

      expect(h1Units).toBe(expectedPerSideUnits);
      expect(h2Units).toBe(expectedPerSideUnits);

      // Cada anilha listada em perSide é usada 2 vezes fisicamente (uma em cada ponta do halter)
      const physicalUsed = countPhysicalPlates([
        ...h1.perSide,
        ...h1.perSide,
        ...h2.perSide,
        ...h2.perSide,
      ]);

      for (const [weightUnits, usedQty] of physicalUsed.entries()) {
        const availableQty = inventoryByUnits.get(weightUnits) ?? 0;
        expect(
          usedQty,
          `Anilha ${weightUnits / 100}kg excedeu inventário no alvo ${target}kg`,
        ).toBeLessThanOrEqual(availableQty);
      }
    }
  });

  it('retorna nearestLower e nearestUpper corretos para peso impossível em dumbbell_pair', () => {
    // 4 kg/halter exige 1 kg/lado x 4 pontas (4 anilhas de 1 kg), mas só há 2 anilhas de 1 kg!
    const pair4 = solvePlates(4, 'dumbbell_pair', DEFAULT_INVENTORY, true);
    expect(pair4.isExact).toBe(false);
    expect(pair4.nearestLower).toBe(2);
    expect(pair4.nearestUpper).toBe(5);
  });
});

describe('plateSolver — modo bodyweight_extra e inventário customizado', () => {
  it('permite qualquer subconjunto das 26 anilhas sem exigir pares e sem peso de barra', () => {
    const extra11 = solvePlates(11, 'bodyweight_extra', DEFAULT_INVENTORY, true);
    expect(extra11.isExact).toBe(true);
    expect(extra11.barWeight).toBe(0);
    expect(extra11.platesPerSide).toEqual([10, 1]);
    expect(extra11.totalPieces).toBe(2);

    const extra15 = solvePlates(1.5, 'bodyweight_extra', DEFAULT_INVENTORY, false);
    expect(extra15.isExact).toBe(true);
    expect(extra15.platesPerSide).toEqual([1.5]);
    expect(extra15.totalPieces).toBe(1);

    const extraMax = solvePlates(76, 'bodyweight_extra', DEFAULT_INVENTORY, false);
    expect(extraMax.isExact).toBe(true);
    expect(extraMax.totalPieces).toBe(26);

    const unmountableHalf = solvePlates(0.5, 'bodyweight_extra', DEFAULT_INVENTORY, false);
    expect(unmountableHalf.isExact).toBe(false);
    expect(unmountableHalf.nearestLower).toBe(0);
    expect(unmountableHalf.nearestUpper).toBe(1);
  });

  it('lida com pesos fracionários editados sem erros de ponto flutuante e faz snap preciso', () => {
    const customInventory: PlateInventory = {
      plates: [
        { weight: 5, quantity: 2 },
        { weight: 1.25, quantity: 4 },
        { weight: 0.5, quantity: 4 },
      ],
      bars: { straight: 10, ez: 7.5, dumbbell: 2.5 },
    };

    // 10 + 2 * (1.25 + 0.5) = 13.5 kg
    const sol = solvePlates(13.5, 'barbell_straight', customInventory, true);
    expect(sol.isExact).toBe(true);
    expect(sol.platesPerSide).toEqual([1.25, 0.5]);
    expect(sol.totalPieces).toBe(4);

    const snappedUp = snapToMountableWeight(13.5, 'barbell_straight', customInventory, true, 'strictly_up');
    expect(snappedUp).toBe(14.5);
  });
});
