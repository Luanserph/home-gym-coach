import type { EquipmentMode, PlateInventory } from '../types';

/**
 * Inventário real padrão do Home Gym Coach:
 * 26 anilhas totalizando exatamente 76 kg:
 * 10kg x 2 = 20kg
 * 5kg  x 2 = 10kg
 * 4kg  x 2 = 8kg
 * 3kg  x 2 = 6kg
 * 2.5kg x 4 = 10kg
 * 2kg  x 4 = 8kg
 * 1.5kg x 8 = 12kg
 * 1kg  x 2 = 2kg
 */
export const DEFAULT_INVENTORY: PlateInventory = {
  plates: [
    { weight: 10, quantity: 2 },
    { weight: 5, quantity: 2 },
    { weight: 4, quantity: 2 },
    { weight: 3, quantity: 2 },
    { weight: 2.5, quantity: 4 },
    { weight: 2, quantity: 4 },
    { weight: 1.5, quantity: 8 },
    { weight: 1, quantity: 2 },
  ],
  bars: {
    straight: 8,
    ez: 6,
    dumbbell: 2,
  },
};

export const EQUIPMENT_MODE_LABELS: Record<EquipmentMode, string> = {
  barbell_straight: 'Barra Reta',
  barbell_ez: 'Barra W (EZ)',
  dumbbell_single: '1 Halter',
  dumbbell_pair: 'Par de Halteres (cada)',
  bodyweight_extra: 'Peso Corporal + Carga Extra',
};

export function cloneInventory(inventory: PlateInventory): PlateInventory {
  return {
    plates: inventory.plates.map((plate) => ({ ...plate })),
    bars: { ...inventory.bars },
  };
}

export function getTotalPlateCount(inventory: PlateInventory): number {
  return inventory.plates.reduce((acc, item) => acc + Math.max(0, Math.floor(item.quantity)), 0);
}

export function getTotalPlatesWeight(inventory: PlateInventory): number {
  const total = inventory.plates.reduce(
    (acc, item) => acc + item.weight * Math.max(0, Math.floor(item.quantity)),
    0,
  );
  return Math.round(total * 100) / 100;
}

export function getBarWeightForMode(
  mode: EquipmentMode,
  inventory: PlateInventory,
  includeBarWeight: boolean,
): number {
  if (!includeBarWeight) return 0;

  switch (mode) {
    case 'barbell_straight':
      return inventory.bars.straight;
    case 'barbell_ez':
      return inventory.bars.ez;
    case 'dumbbell_single':
    case 'dumbbell_pair':
      return inventory.bars.dumbbell;
    case 'bodyweight_extra':
      return 0;
  }
}
