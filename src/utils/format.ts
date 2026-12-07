import type { PlateSolution } from '../types';

export function formatKgValue(weight: number): string {
  const rounded = Math.round(weight * 100) / 100;
  if (Number.isInteger(rounded)) return `${rounded}`;
  return rounded.toFixed(2).replace(/0$/, '').replace('.', ',');
}

export function formatKg(weight: number): string {
  return `${formatKgValue(weight)} kg`;
}

export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatShortDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '--/--';
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

export function formatPlatesCompact(plates: number[]): string {
  if (plates.length === 0) return 'Sem anilhas';
  return plates.map(formatKgValue).join(' + ');
}

export function formatSolutionSummary(solution: PlateSolution): string {
  if (!solution.isExact) return 'Carga não montável';

  if (solution.mode === 'bodyweight_extra') {
    if (solution.platesPerSide.length === 0) return 'Apenas peso corporal (0 kg extra)';
    return `Anilhas: ${formatPlatesCompact(solution.platesPerSide)} kg (${solution.totalPieces} pç)`;
  }

  if (solution.mode === 'dumbbell_pair' && solution.dumbbells) {
    const [h1, h2] = solution.dumbbells;
    if (h1.perSide.length === 0 && h2.perSide.length === 0) {
      return solution.includeBarWeight ? 'Apenas 2 halteres vazios' : '0 kg em anilhas';
    }
    if (solution.isIdenticalPair) {
      return `Cada ponta (4x): ${formatPlatesCompact(h1.perSide)} kg • Idênticos`;
    }
    return `H1: ${formatPlatesCompact(h1.perSide)}/lado • H2: ${formatPlatesCompact(h2.perSide)}/lado`;
  }

  if (solution.platesPerSide.length === 0) {
    return solution.includeBarWeight ? 'Apenas barra vazia' : '0 kg em anilhas';
  }
  return `Por lado: ${formatPlatesCompact(solution.platesPerSide)} kg (${solution.totalPieces} pç)`;
}
