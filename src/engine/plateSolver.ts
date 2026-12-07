import { getBarWeightForMode } from '../data/defaultInventory';
import type {
  DumbbellSetup,
  EquipmentMode,
  PlateInventory,
  PlateSolution,
  SnapDirection,
} from '../types';

const SCALE = 100;

interface NormalizedPlate {
  weightUnits: number;
  weightKg: number;
  quantity: number;
}

interface PairSideSolution {
  h1: number[];
  h2: number[];
  isIdentical: boolean;
}

const achievableCache = new Map<string, number[]>();
const MAX_CACHE_ENTRIES = 128;

export function toWeightUnits(kg: number): number {
  return Math.round(kg * SCALE);
}

export function fromWeightUnits(units: number): number {
  return Math.round(units) / SCALE;
}

function normalizeInventory(inventory: PlateInventory): NormalizedPlate[] {
  const byUnits = new Map<number, number>();

  for (const plate of inventory.plates) {
    const qty = Math.floor(plate.quantity);
    const units = toWeightUnits(plate.weight);
    if (units <= 0 || qty <= 0) continue;
    byUnits.set(units, (byUnits.get(units) ?? 0) + qty);
  }

  return Array.from(byUnits.entries())
    .sort((a, b) => b[0] - a[0])
    .map(([weightUnits, quantity]) => ({
      weightUnits,
      weightKg: fromWeightUnits(weightUnits),
      quantity,
    }));
}

function getCacheKey(
  mode: EquipmentMode,
  inventory: PlateInventory,
  includeBarWeight: boolean,
): string {
  const platesKey = normalizeInventory(inventory)
    .map((p) => `${p.weightUnits}:${p.quantity}`)
    .join(',');
  const barUnits = toWeightUnits(getBarWeightForMode(mode, inventory, includeBarWeight));
  return `${mode}|${includeBarWeight ? 1 : 0}|${barUnits}|${platesKey}`;
}

/**
 * Compara duas combinações (já ordenadas em ordem decrescente de peso).
 * Retorna true se `candidate` for estritamente melhor que `current`:
 * 1) Menor número de peças
 * 2) Em empate, anilhas maiores primeiro (ordem lexicográfica decrescente)
 */
function isBetterCombination(candidate: number[], current: number[]): boolean {
  if (candidate.length !== current.length) {
    return candidate.length < current.length;
  }
  for (let i = 0; i < candidate.length; i++) {
    if (candidate[i] !== current[i]) {
      return candidate[i] > current[i];
    }
  }
  return false;
}

/**
 * Resolve via Programação Dinâmica exata todas as somas alcançáveis (até `maxTargetUnits`,
 * ou todas se omitido) com o menor número de peças para cada soma.
 */
function buildOptimalSumMap(
  weightsUnits: number[],
  counts: number[],
  maxTargetUnits?: number,
): Map<number, number[]> {
  const dp = new Map<number, number[]>();
  dp.set(0, []);

  for (let i = 0; i < weightsUnits.length; i++) {
    const w = weightsUnits[i];
    const count = counts[i];
    if (count <= 0 || w <= 0) continue;

    for (let u = 0; u < count; u++) {
      const updates: Array<[number, number[]]> = [];

      for (const [sum, combo] of dp.entries()) {
        const nextSum = sum + w;
        if (maxTargetUnits !== undefined && nextSum > maxTargetUnits) {
          continue;
        }
        const candidate = [...combo, w];
        const existing = dp.get(nextSum);
        if (!existing || isBetterCombination(candidate, existing)) {
          updates.push([nextSum, candidate]);
        }
      }

      for (const [nextSum, candidate] of updates) {
        const existing = dp.get(nextSum);
        if (!existing || isBetterCombination(candidate, existing)) {
          dp.set(nextSum, candidate);
        }
      }
    }
  }

  return dp;
}

function solveSingleSubsetExact(
  weightsUnits: number[],
  counts: number[],
  targetUnits: number,
): number[] | null {
  if (targetUnits < 0) return null;
  if (targetUnits === 0) return [];
  const dp = buildOptimalSumMap(weightsUnits, counts, targetUnits);
  return dp.get(targetUnits) ?? null;
}

/**
 * Expande um vetor de contagens por denominação em lista decrescente de pesos (em unidades).
 */
function expandCountsToUnits(weightsUnits: number[], counts: number[]): number[] {
  const result: number[] = [];
  for (let i = 0; i < weightsUnits.length; i++) {
    for (let c = 0; c < counts[i]; c++) {
      result.push(weightsUnits[i]);
    }
  }
  return result;
}

/**
 * Gera todas as combinações distintas (vetores de contagem) que somam exatamente `targetUnits`
 * a partir de `pairCounts`, usando tabela de alcançabilidade para poda exata.
 */
function generateTargetCountVectors(
  weightsUnits: number[],
  pairCounts: number[],
  targetUnits: number,
  maxVectors = 4000,
): number[][] {
  const n = weightsUnits.length;
  // Tabela de alcançabilidade de trás para frente: reachable[i] = conjunto de somas possíveis usando índices [i..n-1]
  const reachable: Array<Set<number>> = Array.from({ length: n + 1 }, () => new Set<number>());
  reachable[n].add(0);

  for (let i = n - 1; i >= 0; i--) {
    const w = weightsUnits[i];
    const maxC = pairCounts[i];
    const nextSet = reachable[i + 1];
    const currSet = reachable[i];

    for (const s of nextSet) {
      for (let c = 0; c <= maxC; c++) {
        const sum = s + c * w;
        if (sum > targetUnits) break;
        currSet.add(sum);
      }
    }
  }

  if (!reachable[0].has(targetUnits)) {
    return [];
  }

  const results: number[][] = [];
  const current = new Array<number>(n).fill(0);

  function dfs(index: number, remaining: number): void {
    if (results.length >= maxVectors) return;
    if (remaining === 0) {
      results.push([...current]);
      return;
    }
    if (index === n) return;

    const w = weightsUnits[index];
    const maxC = Math.min(pairCounts[index], Math.floor(remaining / w));
    const nextReach = reachable[index + 1];

    // Testa do maior uso de anilhas maiores para o menor (encontra soluções com menos peças primeiro)
    for (let c = maxC; c >= 0; c--) {
      const nextRem = remaining - c * w;
      if (nextReach.has(nextRem)) {
        current[index] = c;
        dfs(index + 1, nextRem);
      }
    }
    current[index] = 0;
  }

  dfs(0, targetUnits);
  return results;
}

function sumVector(vec: number[]): number {
  let total = 0;
  for (let i = 0; i < vec.length; i++) {
    total += vec[i];
  }
  return total;
}

function compareExpandedDesc(a: number[], b: number[]): number {
  if (a.length !== b.length) return a.length - b.length;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    if (a[i] !== b[i]) return b[i] - a[i];
  }
  return 0;
}

/**
 * Resolve o modo `dumbbell_pair` para um peso alvo por lado (`perSideUnits`).
 * 1) Prioriza 2 halteres idênticos (4 pontas iguais usando `floor(qty / 4)`).
 * 2) Caso não seja possível com quadras, encontra 2 halteres equivalentes
 *    usando subconjuntos disjuntos de pares (`floor(qty / 2)`) sem reutilizar
 *    nenhuma anilha física, minimizando o número total de peças.
 */
function solveDumbbellPairPerSide(
  normalized: NormalizedPlate[],
  perSideUnits: number,
): PairSideSolution | null {
  if (perSideUnits < 0) return null;
  if (perSideUnits === 0) {
    return { h1: [], h2: [], isIdentical: true };
  }

  const weightsUnits = normalized.map((p) => p.weightUnits);

  // Passo 1: tentar 2 halteres idênticos (cada anilha selecionada consome 4 unidades físicas)
  const quadCounts = normalized.map((p) => Math.floor(p.quantity / 4));
  const identicalSolution = solveSingleSubsetExact(weightsUnits, quadCounts, perSideUnits);
  if (identicalSolution !== null) {
    return {
      h1: identicalSolution,
      h2: [...identicalSolution],
      isIdentical: true,
    };
  }

  // Passo 2: resolver 2 halteres equivalentes com pares disjuntos (cada unidade consome 2 anilhas físicas)
  const pairCounts = normalized.map((p) => Math.floor(p.quantity / 2));
  const totalAvailablePairWeight = normalized.reduce(
    (acc, p, i) => acc + p.weightUnits * pairCounts[i],
    0,
  );
  if (perSideUnits * 2 > totalAvailablePairWeight) {
    return null;
  }

  const countVectors = generateTargetCountVectors(weightsUnits, pairCounts, perSideUnits);
  if (countVectors.length === 0) {
    return null;
  }

  const candidates = countVectors
    .map((vec) => ({
      vec,
      pieces: sumVector(vec),
      expanded: expandCountsToUnits(weightsUnits, vec),
    }))
    .sort((a, b) => compareExpandedDesc(a.expanded, b.expanded));

  let bestTotalPieces = Number.POSITIVE_INFINITY;
  let bestPair: { h1: number[]; h2: number[] } | null = null;

  for (let i = 0; i < candidates.length; i++) {
    const a = candidates[i];
    if (a.pieces * 2 > bestTotalPieces) break;

    for (let j = i; j < candidates.length; j++) {
      const b = candidates[j];
      const combinedPieces = a.pieces + b.pieces;
      if (combinedPieces > bestTotalPieces) break;

      let fitsInventory = true;
      for (let d = 0; d < weightsUnits.length; d++) {
        if (a.vec[d] + b.vec[d] > pairCounts[d]) {
          fitsInventory = false;
          break;
        }
      }
      if (!fitsInventory) continue;

      // Normaliza a ordem (h1 sempre com menos peças ou anilha maior)
      const h1 = a.expanded;
      const h2 = b.expanded;

      if (combinedPieces < bestTotalPieces) {
        bestTotalPieces = combinedPieces;
        bestPair = { h1, h2 };
      } else if (bestPair !== null) {
        const cmp1 = compareExpandedDesc(h1, bestPair.h1);
        if (cmp1 < 0 || (cmp1 === 0 && compareExpandedDesc(h2, bestPair.h2) < 0)) {
          bestPair = { h1, h2 };
        }
      }
    }
  }

  if (!bestPair) {
    return null;
  }

  const isIdentical =
    bestPair.h1.length === bestPair.h2.length &&
    bestPair.h1.every((w, idx) => w === bestPair.h2[idx]);

  return {
    h1: bestPair.h1,
    h2: bestPair.h2,
    isIdentical,
  };
}

/**
 * Retorna a lista ordenada crescente de TODOS os pesos reais montáveis (em kg)
 * para o modo, inventário e opção de barra informados.
 */
export function getAchievableWeights(
  mode: EquipmentMode,
  inventory: PlateInventory,
  includeBarWeight: boolean,
): number[] {
  const cacheKey = getCacheKey(mode, inventory, includeBarWeight);
  const cached = achievableCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const normalized = normalizeInventory(inventory);
  const weightsUnits = normalized.map((p) => p.weightUnits);
  const barUnits = toWeightUnits(getBarWeightForMode(mode, inventory, includeBarWeight));
  const achievableUnits: number[] = [];

  if (mode === 'bodyweight_extra') {
    const counts = normalized.map((p) => p.quantity);
    const dp = buildOptimalSumMap(weightsUnits, counts);
    for (const sum of dp.keys()) {
      achievableUnits.push(sum);
    }
  } else if (
    mode === 'barbell_straight' ||
    mode === 'barbell_ez' ||
    mode === 'dumbbell_single'
  ) {
    const pairCounts = normalized.map((p) => Math.floor(p.quantity / 2));
    const dp = buildOptimalSumMap(weightsUnits, pairCounts);
    for (const perSide of dp.keys()) {
      achievableUnits.push(barUnits + perSide * 2);
    }
  } else {
    // dumbbell_pair
    const pairCounts = normalized.map((p) => Math.floor(p.quantity / 2));
    const totalPairSum = normalized.reduce((acc, p, i) => acc + p.weightUnits * pairCounts[i], 0);
    const maxPerSide = Math.floor(totalPairSum / 2);
    const dp = buildOptimalSumMap(weightsUnits, pairCounts, maxPerSide);

    for (const candidatePerSide of dp.keys()) {
      const solution = solveDumbbellPairPerSide(normalized, candidatePerSide);
      if (solution !== null) {
        achievableUnits.push(barUnits + candidatePerSide * 2);
      }
    }
  }

  const sortedWeights = Array.from(new Set(achievableUnits))
    .sort((a, b) => a - b)
    .map(fromWeightUnits);

  if (achievableCache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = achievableCache.keys().next().value;
    if (firstKey !== undefined) {
      achievableCache.delete(firstKey);
    }
  }
  achievableCache.set(cacheKey, sortedWeights);

  return sortedWeights;
}

function findNearestBounds(
  achievableWeights: number[],
  targetWeight: number,
): { nearestLower: number | null; nearestUpper: number | null } {
  const targetUnits = toWeightUnits(targetWeight);
  let nearestLower: number | null = null;
  let nearestUpper: number | null = null;

  for (const w of achievableWeights) {
    const u = toWeightUnits(w);
    if (u < targetUnits) {
      nearestLower = w;
    } else if (u > targetUnits) {
      nearestUpper = w;
      break;
    }
  }

  return { nearestLower, nearestUpper };
}

/**
 * Encaixa qualquer peso alvo em um peso realmente montável no inventário.
 */
export function snapToMountableWeight(
  targetWeight: number,
  mode: EquipmentMode,
  inventory: PlateInventory,
  includeBarWeight: boolean,
  direction: SnapDirection = 'nearest',
): number {
  const achievable = getAchievableWeights(mode, inventory, includeBarWeight);
  if (achievable.length === 0) return 0;

  const targetUnits = toWeightUnits(targetWeight);
  const exact = achievable.find((w) => toWeightUnits(w) === targetUnits);
  const { nearestLower, nearestUpper } = findNearestBounds(achievable, targetWeight);

  switch (direction) {
    case 'strictly_up':
      return nearestUpper ?? exact ?? achievable[achievable.length - 1];
    case 'strictly_down':
      return nearestLower ?? exact ?? achievable[0];
    case 'up':
      return exact ?? nearestUpper ?? achievable[achievable.length - 1];
    case 'down':
      return exact ?? nearestLower ?? achievable[0];
    case 'nearest': {
      if (exact !== undefined) return exact;
      if (nearestLower === null) return nearestUpper ?? achievable[0];
      if (nearestUpper === null) return nearestLower;
      const diffLower = Math.abs(targetUnits - toWeightUnits(nearestLower));
      const diffUpper = Math.abs(toWeightUnits(nearestUpper) - targetUnits);
      return diffLower <= diffUpper ? nearestLower : nearestUpper;
    }
  }
}

/**
 * Montador Exato de Anilhas para os 5 modos de equipamento.
 */
export function solvePlates(
  targetWeight: number,
  mode: EquipmentMode,
  inventory: PlateInventory,
  includeBarWeight = true,
): PlateSolution {
  const safeTarget = Number.isFinite(targetWeight) ? Math.max(0, targetWeight) : 0;
  const barWeight = getBarWeightForMode(mode, inventory, includeBarWeight);
  const targetUnits = toWeightUnits(safeTarget);
  const barUnits = toWeightUnits(barWeight);
  const normalized = normalizeInventory(inventory);

  const achievableWeights = getAchievableWeights(mode, inventory, includeBarWeight);
  const { nearestLower, nearestUpper } = findNearestBounds(achievableWeights, safeTarget);

  const buildUnmountableResult = (): PlateSolution => ({
    mode,
    targetWeight: fromWeightUnits(targetUnits),
    includeBarWeight,
    barWeight,
    isExact: false,
    achievedWeight: 0,
    platesPerSide: [],
    totalCombinedWeight: 0,
    totalPieces: 0,
    nearestLower,
    nearestUpper,
  });

  if (targetUnits < barUnits) {
    return buildUnmountableResult();
  }

  const platesTargetUnits = targetUnits - barUnits;

  if (mode === 'bodyweight_extra') {
    const weightsUnits = normalized.map((p) => p.weightUnits);
    const counts = normalized.map((p) => p.quantity);
    const sol = solveSingleSubsetExact(weightsUnits, counts, platesTargetUnits);
    if (sol === null) {
      return buildUnmountableResult();
    }
    const platesKg = sol.map(fromWeightUnits);
    const achieved = fromWeightUnits(targetUnits);
    return {
      mode,
      targetWeight: achieved,
      includeBarWeight,
      barWeight: 0,
      isExact: true,
      achievedWeight: achieved,
      platesPerSide: platesKg,
      totalCombinedWeight: achieved,
      totalPieces: platesKg.length,
      nearestLower,
      nearestUpper,
    };
  }

  // Para modos simétricos (2 lados por barra/halter), o peso das anilhas precisa ser divisível por 2 em unidades
  if (platesTargetUnits % 2 !== 0) {
    return buildUnmountableResult();
  }
  const perSideUnits = platesTargetUnits / 2;

  if (
    mode === 'barbell_straight' ||
    mode === 'barbell_ez' ||
    mode === 'dumbbell_single'
  ) {
    const weightsUnits = normalized.map((p) => p.weightUnits);
    const pairCounts = normalized.map((p) => Math.floor(p.quantity / 2));
    const sol = solveSingleSubsetExact(weightsUnits, pairCounts, perSideUnits);
    if (sol === null) {
      return buildUnmountableResult();
    }
    const platesPerSideKg = sol.map(fromWeightUnits);
    const achieved = fromWeightUnits(targetUnits);
    return {
      mode,
      targetWeight: achieved,
      includeBarWeight,
      barWeight,
      isExact: true,
      achievedWeight: achieved,
      platesPerSide: platesPerSideKg,
      totalCombinedWeight: achieved,
      totalPieces: platesPerSideKg.length * 2,
      nearestLower,
      nearestUpper,
    };
  }

  // Modo dumbbell_pair
  const pairSol = solveDumbbellPairPerSide(normalized, perSideUnits);
  if (pairSol === null) {
    return buildUnmountableResult();
  }

  const h1Kg = pairSol.h1.map(fromWeightUnits);
  const h2Kg = pairSol.h2.map(fromWeightUnits);
  const achievedPerDumbbell = fromWeightUnits(targetUnits);
  const platesPerDumbbellKg = fromWeightUnits(platesTargetUnits);

  const dumbbell1: DumbbellSetup = {
    perSide: h1Kg,
    totalPlatesWeight: platesPerDumbbellKg,
    totalWeight: achievedPerDumbbell,
    pieceCount: h1Kg.length * 2,
  };

  const dumbbell2: DumbbellSetup = {
    perSide: h2Kg,
    totalPlatesWeight: platesPerDumbbellKg,
    totalWeight: achievedPerDumbbell,
    pieceCount: h2Kg.length * 2,
  };

  return {
    mode,
    targetWeight: achievedPerDumbbell,
    includeBarWeight,
    barWeight,
    isExact: true,
    achievedWeight: achievedPerDumbbell,
    platesPerSide: h1Kg,
    dumbbells: [dumbbell1, dumbbell2],
    isIdenticalPair: pairSol.isIdentical,
    totalCombinedWeight: fromWeightUnits(targetUnits * 2),
    totalPieces: dumbbell1.pieceCount + dumbbell2.pieceCount,
    nearestLower,
    nearestUpper,
  };
}

export function clearPlateSolverCache(): void {
  achievableCache.clear();
}
