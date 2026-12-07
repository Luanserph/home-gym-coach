import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Dumbbell,
  Minus,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  cloneInventory,
  DEFAULT_INVENTORY,
  EQUIPMENT_MODE_LABELS,
  getTotalPlateCount,
  getTotalPlatesWeight,
} from '../data/defaultInventory';
import {
  getAchievableWeights,
  snapToMountableWeight,
  solvePlates,
} from '../engine/plateSolver';
import type { EquipmentMode, PlateInventory, PlateSolution } from '../types';
import { formatKg, formatKgValue } from '../utils/format';

interface PlateAssemblerModalProps {
  isOpen: boolean;
  initialWeight: number;
  initialMode: EquipmentMode;
  initialIncludeBarWeight: boolean;
  inventory: PlateInventory;
  onSaveInventory: (next: PlateInventory) => Promise<void> | void;
  onApplyWeight?: (weight: number, mode: EquipmentMode, includeBarWeight: boolean) => void;
  onClose: () => void;
}

const ALL_MODES: EquipmentMode[] = [
  'barbell_straight',
  'barbell_ez',
  'dumbbell_single',
  'dumbbell_pair',
  'bodyweight_extra',
];

function getPlateVisual(weight: number): { color: string; stroke: string; height: number; width: number } {
  if (weight >= 10) return { color: '#10B981', stroke: '#34D399', height: 82, width: 15 };
  if (weight >= 5) return { color: '#3B82F6', stroke: '#60A5FA', height: 68, width: 13 };
  if (weight >= 4) return { color: '#8B5CF6', stroke: '#A78BFA', height: 62, width: 12 };
  if (weight >= 3) return { color: '#F59E0B', stroke: '#FBBF24', height: 56, width: 11 };
  if (weight >= 2.5) return { color: '#06B6D4', stroke: '#22D3EE', height: 52, width: 10 };
  if (weight >= 2) return { color: '#EC4899', stroke: '#F472B6', height: 46, width: 10 };
  if (weight >= 1.5) return { color: '#14B8A6', stroke: '#2DD4BF', height: 40, width: 9 };
  return { color: '#64748B', stroke: '#94A3B8', height: 34, width: 8 };
}

function SymmetricBarSvg({
  platesPerSide,
  isEz = false,
  isDumbbell = false,
  label,
}: {
  platesPerSide: number[];
  isEz?: boolean;
  isDumbbell?: boolean;
  label?: string;
}) {
  const centerY = 58;
  const shaftHalf = isDumbbell ? 38 : 66;
  const centerX = 160;
  const leftCollarX = centerX - shaftHalf;
  const rightCollarX = centerX + shaftHalf;

  // Monta posições acumuladas saindo do colar para fora
  const rightPositions: Array<{ x: number; w: number; h: number; weight: number; color: string; stroke: string }> = [];
  let cursorRight = rightCollarX + 6;
  for (const plateWeight of platesPerSide) {
    const v = getPlateVisual(plateWeight);
    rightPositions.push({
      x: cursorRight,
      w: v.width,
      h: v.height,
      weight: plateWeight,
      color: v.color,
      stroke: v.stroke,
    });
    cursorRight += v.width + 2.5;
  }

  const leftPositions: Array<{ x: number; w: number; h: number; weight: number; color: string; stroke: string }> = [];
  let cursorLeft = leftCollarX - 6;
  for (const plateWeight of platesPerSide) {
    const v = getPlateVisual(plateWeight);
    cursorLeft -= v.width;
    leftPositions.push({
      x: cursorLeft,
      w: v.width,
      h: v.height,
      weight: plateWeight,
      color: v.color,
      stroke: v.stroke,
    });
    cursorLeft -= 2.5;
  }

  const sleeveLeftEnd = Math.min(leftCollarX - 30, cursorLeft - 8);
  const sleeveRightEnd = Math.max(rightCollarX + 30, cursorRight + 8);

  return (
    <div className="rounded-xl border border-slate-800 bg-[#0B1120] p-2.5">
      {label && (
        <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-slate-300">
          <span>{label}</span>
          <span className="text-emerald-400">
            {platesPerSide.length > 0
              ? `${platesPerSide.map(formatKgValue).join(' + ')} kg / lado`
              : 'Sem anilhas'}
          </span>
        </div>
      )}
      <svg viewBox="0 0 320 116" className="h-28 w-full" role="img" aria-label={label ?? 'Diagrama de barra'}>
        {/* Mangas laterais */}
        <line
          x1={Math.max(8, sleeveLeftEnd)}
          y1={centerY}
          x2={leftCollarX}
          y2={centerY}
          stroke="#94A3B8"
          strokeWidth="8"
          strokeLinecap="round"
        />
        <line
          x1={rightCollarX}
          y1={centerY}
          x2={Math.min(312, sleeveRightEnd)}
          y2={centerY}
          stroke="#94A3B8"
          strokeWidth="8"
          strokeLinecap="round"
        />

        {/* Eixo central (Reto ou W) */}
        {isEz ? (
          <path
            d={`M${leftCollarX},${centerY} L${leftCollarX + 20},${centerY} L${leftCollarX + 34},${centerY - 10} L${centerX},${centerY + 8} L${rightCollarX - 34},${centerY - 10} L${rightCollarX - 20},${centerY} L${rightCollarX},${centerY}`}
            fill="none"
            stroke="#CBD5E1"
            strokeWidth="6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : (
          <line
            x1={leftCollarX}
            y1={centerY}
            x2={rightCollarX}
            y2={centerY}
            stroke={isDumbbell ? '#64748B' : '#CBD5E1'}
            strokeWidth={isDumbbell ? '9' : '6'}
            strokeLinecap="round"
          />
        )}

        {/* Colares internos */}
        <rect x={leftCollarX - 4} y={centerY - 10} width="6" height="20" rx="2" fill="#475569" />
        <rect x={rightCollarX - 2} y={centerY - 10} width="6" height="20" rx="2" fill="#475569" />

        {/* Anilhas esquerda */}
        {leftPositions.map((p, idx) => (
          <g key={`l-${idx}`}>
            <rect
              x={p.x}
              y={centerY - p.h / 2}
              width={p.w}
              height={p.h}
              rx="3"
              fill={p.color}
              stroke={p.stroke}
              strokeWidth="1.2"
            />
          </g>
        ))}

        {/* Anilhas direita */}
        {rightPositions.map((p, idx) => (
          <g key={`r-${idx}`}>
            <rect
              x={p.x}
              y={centerY - p.h / 2}
              width={p.w}
              height={p.h}
              rx="3"
              fill={p.color}
              stroke={p.stroke}
              strokeWidth="1.2"
            />
          </g>
        ))}
      </svg>
    </div>
  );
}

function BodyweightPlatesSvg({ plates }: { plates: number[] }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-[#0B1120] p-3">
      <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-slate-300">
        <span>Carga Extra (Cinto / Mochila / Peito)</span>
        <span className="text-emerald-400">
          {plates.length > 0 ? `${plates.length} anilha(s)` : 'Sem carga extra'}
        </span>
      </div>
      {plates.length === 0 ? (
        <div className="flex h-24 items-center justify-center text-xs text-slate-500">
          Apenas peso corporal (0 kg)
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-center gap-2 py-2">
          {plates.map((w, idx) => {
            const v = getPlateVisual(w);
            const size = Math.max(40, Math.round(v.height * 0.72));
            return (
              <div
                key={`${w}-${idx}`}
                className="flex flex-col items-center justify-center rounded-full border-2 font-mono text-xs font-bold text-slate-950 shadow-md"
                style={{
                  width: `${size}px`,
                  height: `${size}px`,
                  backgroundColor: v.color,
                  borderColor: v.stroke,
                }}
              >
                {formatKgValue(w)}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function SolutionDiagram({ solution }: { solution: PlateSolution }) {
  if (!solution.isExact) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 p-5 text-center">
        <AlertTriangle className="mb-2 h-7 w-7 text-amber-400" />
        <p className="text-sm font-semibold text-amber-200">
          {formatKg(solution.targetWeight)} não pode ser montado exatamente com seu inventário.
        </p>
        <p className="mt-1 text-xs text-amber-300/80">
          Escolha um dos pesos reais mais próximos abaixo para ver a montagem exata.
        </p>
      </div>
    );
  }

  if (solution.mode === 'bodyweight_extra') {
    return <BodyweightPlatesSvg plates={solution.platesPerSide} />;
  }

  if (solution.mode === 'dumbbell_pair' && solution.dumbbells) {
    const [h1, h2] = solution.dumbbells;
    return (
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-1 text-xs">
          <span className="font-semibold text-slate-300">
            Par Combinado: <strong className="text-white">{formatKg(solution.totalCombinedWeight)}</strong>
          </span>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
              solution.isIdenticalPair
                ? 'bg-emerald-500/15 text-emerald-300'
                : 'bg-amber-500/15 text-amber-300'
            }`}
          >
            {solution.isIdenticalPair ? '2 Halteres Idênticos' : '2 Halteres Equivalentes'}
          </span>
        </div>
        <SymmetricBarSvg
          platesPerSide={h1.perSide}
          isDumbbell
          label={`Halter 1 (${formatKg(h1.totalWeight)})`}
        />
        <SymmetricBarSvg
          platesPerSide={h2.perSide}
          isDumbbell
          label={`Halter 2 (${formatKg(h2.totalWeight)})`}
        />
      </div>
    );
  }

  return (
    <SymmetricBarSvg
      platesPerSide={solution.platesPerSide}
      isEz={solution.mode === 'barbell_ez'}
      isDumbbell={solution.mode === 'dumbbell_single'}
      label={EQUIPMENT_MODE_LABELS[solution.mode]}
    />
  );
}

export function PlateAssemblerModal({
  isOpen,
  initialWeight,
  initialMode,
  initialIncludeBarWeight,
  inventory,
  onSaveInventory,
  onApplyWeight,
  onClose,
}: PlateAssemblerModalProps) {
  const [activeTab, setActiveTab] = useState<'assembler' | 'inventory'>('assembler');
  const [mode, setMode] = useState<EquipmentMode>(initialMode);
  const [includeBarWeight, setIncludeBarWeight] = useState<boolean>(initialIncludeBarWeight);
  const [weightInput, setWeightInput] = useState<string>(String(initialWeight));

  // Estado local do editor de inventário
  const [draftInventory, setDraftInventory] = useState<PlateInventory>(() =>
    cloneInventory(inventory),
  );
  const [newPlateWeight, setNewPlateWeight] = useState<string>('');
  const [newPlateQty, setNewPlateQty] = useState<string>('2');
  const [inventorySavedToast, setInventorySavedToast] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    setMode(initialMode);
    setIncludeBarWeight(initialIncludeBarWeight);
    setWeightInput(String(initialWeight));
    setDraftInventory(cloneInventory(inventory));
    setActiveTab('assembler');
  }, [isOpen, initialWeight, initialMode, initialIncludeBarWeight, inventory]);

  const numericWeight = useMemo(() => {
    const parsed = Number(weightInput.replace(',', '.'));
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  }, [weightInput]);

  const solution = useMemo(
    () => solvePlates(numericWeight, mode, inventory, includeBarWeight),
    [numericWeight, mode, inventory, includeBarWeight],
  );

  const achievableWeights = useMemo(
    () => getAchievableWeights(mode, inventory, includeBarWeight),
    [mode, inventory, includeBarWeight],
  );

  if (!isOpen) return null;

  const handleStep = (direction: 'down' | 'up') => {
    const next = snapToMountableWeight(
      numericWeight,
      mode,
      inventory,
      includeBarWeight,
      direction === 'up' ? 'strictly_up' : 'strictly_down',
    );
    setWeightInput(String(next));
  };

  const handleModeChange = (nextMode: EquipmentMode) => {
    setMode(nextMode);
    const nextInclude = nextMode === 'bodyweight_extra' ? false : includeBarWeight;
    setIncludeBarWeight(nextInclude);
    const snapped = snapToMountableWeight(numericWeight, nextMode, inventory, nextInclude, 'nearest');
    setWeightInput(String(snapped));
  };

  const handleToggleBar = () => {
    if (mode === 'bodyweight_extra') return;
    const nextInclude = !includeBarWeight;
    setIncludeBarWeight(nextInclude);
    const snapped = snapToMountableWeight(numericWeight, mode, inventory, nextInclude, 'nearest');
    setWeightInput(String(snapped));
  };

  const updatePlateQuantity = (index: number, delta: number) => {
    setDraftInventory((prev) => {
      const next = cloneInventory(prev);
      next.plates[index].quantity = Math.max(0, next.plates[index].quantity + delta);
      return next;
    });
  };

  const removePlateRow = (index: number) => {
    setDraftInventory((prev) => {
      const next = cloneInventory(prev);
      next.plates.splice(index, 1);
      return next;
    });
  };

  const handleAddPlate = () => {
    const w = Number(newPlateWeight.replace(',', '.'));
    const q = Math.floor(Number(newPlateQty));
    if (!Number.isFinite(w) || w <= 0 || !Number.isFinite(q) || q < 1) return;

    setDraftInventory((prev) => {
      const next = cloneInventory(prev);
      const existing = next.plates.find((p) => Math.abs(p.weight - w) < 0.001);
      if (existing) {
        existing.quantity += q;
      } else {
        next.plates.push({ weight: Math.round(w * 100) / 100, quantity: q });
        next.plates.sort((a, b) => b.weight - a.weight);
      }
      return next;
    });
    setNewPlateWeight('');
    setNewPlateQty('2');
  };

  const handleCommitInventory = async () => {
    await onSaveInventory(draftInventory);
    setInventorySavedToast(true);
    window.setTimeout(() => setInventorySavedToast(false), 2000);
  };

  const handleResetDefaultInventory = async () => {
    const fresh = cloneInventory(DEFAULT_INVENTORY);
    setDraftInventory(fresh);
    await onSaveInventory(fresh);
    setInventorySavedToast(true);
    window.setTimeout(() => setInventorySavedToast(false), 2000);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="plate-assembler-title"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-slate-800 bg-[#111827] p-5 shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <Dumbbell className="h-5 w-5" />
            </div>
            <div>
              <h2 id="plate-assembler-title" className="text-base font-bold text-white">
                Montador Exato de Anilhas
              </h2>
              <p className="text-xs text-slate-400">
                {getTotalPlateCount(inventory)} anilhas • {getTotalPlatesWeight(inventory)} kg disponíveis
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar montador de anilhas"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-800 bg-[#0B1120] text-slate-400 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Abas internas */}
        <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-xl border border-slate-800 bg-[#0B1120] p-1">
          <button
            type="button"
            onClick={() => setActiveTab('assembler')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
              activeTab === 'assembler'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Dumbbell className="h-3.5 w-3.5" />
            Montador Visual
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('inventory')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
              activeTab === 'inventory'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Editar Inventário
          </button>
        </div>

        {activeTab === 'assembler' ? (
          <div className="space-y-4">
            {/* Seletor de Modo */}
            <div>
              <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Modo de Equipamento
              </label>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {ALL_MODES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => handleModeChange(m)}
                    className={`rounded-xl border px-2.5 py-2 text-left text-xs font-semibold transition ${
                      mode === m
                        ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                        : 'border-slate-800 bg-[#0B1120] text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    {EQUIPMENT_MODE_LABELS[m]}
                  </button>
                ))}
              </div>
            </div>

            {/* Controle de Peso (pula apenas para cargas reais) + Toggle barra */}
            <div className="rounded-2xl border border-slate-800 bg-[#0B1120] p-3.5">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-300">
                  {mode === 'dumbbell_pair' ? 'Peso por Halter (kg)' : 'Carga Total (kg)'}
                </span>
                {mode !== 'bodyweight_extra' && (
                  <button
                    type="button"
                    onClick={handleToggleBar}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                      includeBarWeight
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                        : 'border-slate-700 bg-slate-800 text-slate-400'
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        includeBarWeight ? 'bg-emerald-400' : 'bg-slate-500'
                      }`}
                    />
                    Incluir barra ({formatKg(
                      mode === 'barbell_straight'
                        ? inventory.bars.straight
                        : mode === 'barbell_ez'
                          ? inventory.bars.ez
                          : inventory.bars.dumbbell,
                    )})
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleStep('down')}
                  disabled={solution.nearestLower === null}
                  aria-label="Carga montável anterior"
                  className="flex h-11 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-[#111827] text-slate-200 transition active:scale-95 disabled:opacity-35"
                >
                  <Minus className="h-5 w-5" />
                </button>

                <div className="relative flex-1">
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.5"
                    min="0"
                    value={weightInput}
                    onChange={(e) => setWeightInput(e.target.value)}
                    aria-label="Carga desejada em kg"
                    className="h-11 w-full rounded-xl border border-slate-700 bg-[#111827] px-3 text-center font-mono text-xl font-bold text-white outline-none focus:border-emerald-500"
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500">
                    kg
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => handleStep('up')}
                  disabled={solution.nearestUpper === null}
                  aria-label="Próxima carga montável"
                  className="flex h-11 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-[#111827] text-slate-200 transition active:scale-95 disabled:opacity-35"
                >
                  <Plus className="h-5 w-5" />
                </button>
              </div>

              {/* Botões rápidos para nearestLower / nearestUpper quando não exato */}
              {!solution.isExact && (
                <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2">
                  {solution.nearestLower !== null && (
                    <button
                      type="button"
                      onClick={() => setWeightInput(String(solution.nearestLower))}
                      className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-500/25"
                    >
                      Usar {formatKg(solution.nearestLower)}
                    </button>
                  )}
                  {solution.nearestUpper !== null && (
                    <button
                      type="button"
                      onClick={() => setWeightInput(String(solution.nearestUpper))}
                      className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25"
                    >
                      Usar {formatKg(solution.nearestUpper)}
                    </button>
                  )}
                </div>
              )}

              <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                <span>
                  Mín: {achievableWeights.length > 0 ? formatKg(achievableWeights[0]) : '0 kg'}
                </span>
                <span>
                  {solution.isExact ? `${solution.totalPieces} anilha(s) físicas` : 'Ajuste para carga real'}
                </span>
                <span>
                  Máx:{' '}
                  {achievableWeights.length > 0
                    ? formatKg(achievableWeights[achievableWeights.length - 1])
                    : '0 kg'}
                </span>
              </div>
            </div>

            {/* Diagrama proporcional */}
            <SolutionDiagram solution={solution} />

            {/* Botão Aplicar à série se aberto a partir de um exercício */}
            {onApplyWeight && solution.isExact && (
              <button
                type="button"
                onClick={() => {
                  onApplyWeight(solution.achievedWeight, mode, includeBarWeight);
                  onClose();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 active:scale-[0.99]"
              >
                <Check className="h-4 w-4" />
                Aplicar {formatKg(solution.achievedWeight)} ao Exercício
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {/* Pesos das barras */}
            <div className="rounded-2xl border border-slate-800 bg-[#0B1120] p-3.5">
              <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                Pesos das Barras (kg)
              </h3>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { key: 'straight', label: 'Barra Reta' },
                    { key: 'ez', label: 'Barra W' },
                    { key: 'dumbbell', label: 'Halter (cada)' },
                  ] as const
                ).map((bar) => (
                  <label key={bar.key} className="block">
                    <span className="mb-1 block text-[11px] text-slate-400">{bar.label}</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.5"
                      min="0"
                      value={draftInventory.bars[bar.key]}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setDraftInventory((prev) => ({
                          ...prev,
                          bars: {
                            ...prev.bars,
                            [bar.key]: Number.isFinite(val) && val >= 0 ? val : 0,
                          },
                        }));
                      }}
                      className="w-full rounded-lg border border-slate-700 bg-[#111827] px-2.5 py-2 text-center font-mono text-sm font-bold text-white outline-none focus:border-emerald-500"
                    />
                  </label>
                ))}
              </div>
            </div>

            {/* Lista de Anilhas */}
            <div className="rounded-2xl border border-slate-800 bg-[#0B1120] p-3.5">
              <div className="mb-2.5 flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Suas Anilhas ({getTotalPlateCount(draftInventory)} pç •{' '}
                  {getTotalPlatesWeight(draftInventory)} kg)
                </h3>
              </div>

              <div className="space-y-2">
                {draftInventory.plates.map((plate, index) => {
                  const visual = getPlateVisual(plate.weight);
                  return (
                    <div
                      key={`${plate.weight}-${index}`}
                      className="flex items-center justify-between rounded-xl border border-slate-800/80 bg-[#111827] px-3 py-2"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className="h-4 w-4 rounded-full border"
                          style={{ backgroundColor: visual.color, borderColor: visual.stroke }}
                        />
                        <span className="font-mono text-sm font-bold text-white">
                          {formatKg(plate.weight)}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => updatePlateQuantity(index, -1)}
                          aria-label={`Diminuir anilha de ${plate.weight} kg`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-[#0B1120] text-slate-300 hover:text-white"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-8 text-center font-mono text-sm font-bold text-emerald-400">
                          {plate.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updatePlateQuantity(index, 1)}
                          aria-label={`Aumentar anilha de ${plate.weight} kg`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-[#0B1120] text-slate-300 hover:text-white"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removePlateRow(index)}
                          aria-label={`Remover anilha de ${plate.weight} kg`}
                          className="ml-1 flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-red-500/15 hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Adicionar nova denominação */}
              <div className="mt-3 flex items-end gap-2 border-t border-slate-800 pt-3">
                <label className="flex-1">
                  <span className="mb-1 block text-[11px] text-slate-400">Novo peso (kg)</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.25"
                    min="0.25"
                    placeholder="Ex: 1.25"
                    value={newPlateWeight}
                    onChange={(e) => setNewPlateWeight(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-[#111827] px-2.5 py-2 text-xs text-white outline-none focus:border-emerald-500"
                  />
                </label>
                <label className="w-20">
                  <span className="mb-1 block text-[11px] text-slate-400">Qtd</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="1"
                    value={newPlateQty}
                    onChange={(e) => setNewPlateQty(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-[#111827] px-2.5 py-2 text-center text-xs text-white outline-none focus:border-emerald-500"
                  />
                </label>
                <button
                  type="button"
                  onClick={handleAddPlate}
                  className="h-9 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25"
                >
                  Adicionar
                </button>
              </div>
            </div>

            {/* Ações salvar / restaurar */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResetDefaultInventory}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-[#0B1120] px-3.5 py-3 text-xs font-semibold text-slate-300 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Padrão (76 kg)
              </button>
              <button
                type="button"
                onClick={handleCommitInventory}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 text-xs font-bold text-slate-950 hover:bg-emerald-400"
              >
                <Check className="h-4 w-4" />
                {inventorySavedToast ? 'Inventário Salvo!' : 'Salvar Inventário'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
