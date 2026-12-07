import Dexie, { type Table } from 'dexie';
import { cloneInventory, DEFAULT_INVENTORY } from '../data/defaultInventory';
import { clearPlateSolverCache } from '../engine/plateSolver';
import type {
  ActiveWorkoutState,
  AppSettings,
  DatabaseBackupPayload,
  ExerciseHistoryEntry,
  PlateInventory,
  WorkoutId,
  WorkoutSession,
} from '../types';

export const DB_SCHEMA_VERSION = 1;

export interface InventoryRecord {
  id: 'default';
  data: PlateInventory;
  updatedAt: string;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  id: 'settings',
  phase: 'adaptation',
  readiness: 'normal',
  includeBarWeightDefault: true,
  updatedAt: new Date(0).toISOString(),
};

export class HomeGymCoachDB extends Dexie {
  sessions!: Table<WorkoutSession, number>;
  inventory!: Table<InventoryRecord, string>;
  activeWorkout!: Table<ActiveWorkoutState, string>;
  settings!: Table<AppSettings, string>;

  constructor(dbName = 'HomeGymCoachDB') {
    super(dbName);

    this.version(DB_SCHEMA_VERSION).stores({
      sessions: '++id, workoutId, completedAt, startedAt',
      inventory: 'id',
      activeWorkout: 'id',
      settings: 'id',
    });
  }
}

export const db = new HomeGymCoachDB();

export async function getInventory(database: HomeGymCoachDB = db): Promise<PlateInventory> {
  const record = await database.inventory.get('default');
  if (!record) {
    return cloneInventory(DEFAULT_INVENTORY);
  }
  return cloneInventory(record.data);
}

export async function saveInventory(
  inventory: PlateInventory,
  database: HomeGymCoachDB = db,
): Promise<PlateInventory> {
  const sanitized: PlateInventory = {
    plates: inventory.plates
      .filter((p) => Number.isFinite(p.weight) && p.weight > 0)
      .map((p) => ({
        weight: Math.round(p.weight * 100) / 100,
        quantity: Math.max(0, Math.floor(p.quantity)),
      })),
    bars: {
      straight: Math.max(0, Number(inventory.bars.straight) || 0),
      ez: Math.max(0, Number(inventory.bars.ez) || 0),
      dumbbell: Math.max(0, Number(inventory.bars.dumbbell) || 0),
    },
  };

  await database.inventory.put({
    id: 'default',
    data: sanitized,
    updatedAt: new Date().toISOString(),
  });
  clearPlateSolverCache();
  return cloneInventory(sanitized);
}

export async function resetInventoryToDefault(
  database: HomeGymCoachDB = db,
): Promise<PlateInventory> {
  return saveInventory(cloneInventory(DEFAULT_INVENTORY), database);
}

export async function getAppSettings(database: HomeGymCoachDB = db): Promise<AppSettings> {
  const existing = await database.settings.get('settings');
  if (!existing) {
    return { ...DEFAULT_APP_SETTINGS, updatedAt: new Date().toISOString() };
  }
  return existing;
}

export async function saveAppSettings(
  updates: Partial<Omit<AppSettings, 'id'>>,
  database: HomeGymCoachDB = db,
): Promise<AppSettings> {
  const current = await getAppSettings(database);
  const next: AppSettings = {
    ...current,
    ...updates,
    id: 'settings',
    updatedAt: new Date().toISOString(),
  };
  await database.settings.put(next);
  return next;
}

export async function getActiveWorkout(
  database: HomeGymCoachDB = db,
): Promise<ActiveWorkoutState | null> {
  const state = await database.activeWorkout.get('active');
  return state ?? null;
}

export async function saveActiveWorkout(
  state: Omit<ActiveWorkoutState, 'id' | 'updatedAt'>,
  database: HomeGymCoachDB = db,
): Promise<ActiveWorkoutState> {
  const record: ActiveWorkoutState = {
    ...state,
    id: 'active',
    updatedAt: new Date().toISOString(),
  };
  await database.activeWorkout.put(record);
  return record;
}

export async function clearActiveWorkout(database: HomeGymCoachDB = db): Promise<void> {
  await database.activeWorkout.delete('active');
}

export async function saveWorkoutSession(
  session: Omit<WorkoutSession, 'id'>,
  database: HomeGymCoachDB = db,
): Promise<number> {
  return database.sessions.add(session as WorkoutSession);
}

export async function getWorkoutSessions(
  workoutId?: WorkoutId,
  database: HomeGymCoachDB = db,
): Promise<WorkoutSession[]> {
  if (workoutId) {
    const items = await database.sessions.where('workoutId').equals(workoutId).toArray();
    return items.sort(
      (a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime(),
    );
  }
  const items = await database.sessions.toArray();
  return items.sort(
    (a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime(),
  );
}

export async function deleteWorkoutSession(
  id: number,
  database: HomeGymCoachDB = db,
): Promise<void> {
  await database.sessions.delete(id);
}

export async function getExerciseHistory(
  exerciseId: string,
  limit = 20,
  database: HomeGymCoachDB = db,
): Promise<ExerciseHistoryEntry[]> {
  const sessions = await getWorkoutSessions(undefined, database);
  const history: ExerciseHistoryEntry[] = [];

  for (const session of sessions) {
    const match = session.exercises.find((ex) => ex.exerciseId === exerciseId);
    if (match && match.sets.some((s) => s.completed)) {
      history.push({
        sessionId: session.id,
        completedAt: session.completedAt,
        sets: match.sets,
      });
      if (history.length >= limit) break;
    }
  }

  return history.reverse();
}

export async function exportDatabasePayload(
  database: HomeGymCoachDB = db,
): Promise<DatabaseBackupPayload> {
  const [inventory, settings, sessions, activeWorkout] = await Promise.all([
    getInventory(database),
    getAppSettings(database),
    getWorkoutSessions(undefined, database),
    getActiveWorkout(database),
  ]);

  return {
    schemaVersion: DB_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    inventory,
    settings,
    sessions,
    activeWorkout,
  };
}

export async function exportDatabaseToJson(database: HomeGymCoachDB = db): Promise<string> {
  const payload = await exportDatabasePayload(database);
  return JSON.stringify(payload, null, 2);
}

function isValidInventory(value: unknown): value is PlateInventory {
  if (!value || typeof value !== 'object') return false;
  const inv = value as Partial<PlateInventory>;
  if (!Array.isArray(inv.plates) || !inv.bars || typeof inv.bars !== 'object') {
    return false;
  }
  const platesValid = inv.plates.every(
    (p) =>
      p &&
      typeof p === 'object' &&
      typeof p.weight === 'number' &&
      Number.isFinite(p.weight) &&
      p.weight > 0 &&
      typeof p.quantity === 'number' &&
      Number.isFinite(p.quantity) &&
      p.quantity >= 0,
  );
  const barsValid =
    typeof inv.bars.straight === 'number' &&
    typeof inv.bars.ez === 'number' &&
    typeof inv.bars.dumbbell === 'number';

  return platesValid && barsValid;
}

function isValidBackupPayload(value: unknown): value is DatabaseBackupPayload {
  if (!value || typeof value !== 'object') return false;
  const payload = value as Partial<DatabaseBackupPayload>;

  if (typeof payload.schemaVersion !== 'number' || payload.schemaVersion < 1) {
    return false;
  }
  if (!isValidInventory(payload.inventory)) {
    return false;
  }
  if (!Array.isArray(payload.sessions)) {
    return false;
  }
  if (!payload.settings || typeof payload.settings !== 'object') {
    return false;
  }
  return true;
}

export async function importDatabaseFromJson(
  rawJson: string,
  database: HomeGymCoachDB = db,
): Promise<DatabaseBackupPayload> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Arquivo JSON inválido ou corrompido.');
  }

  if (!isValidBackupPayload(parsed)) {
    throw new Error(
      'Estrutura do backup incompatível com o Home Gym Coach. Verifique o arquivo selecionado.',
    );
  }

  const now = new Date().toISOString();

  await database.transaction(
    'rw',
    [database.sessions, database.inventory, database.activeWorkout, database.settings],
    async () => {
      await database.sessions.clear();
      await database.inventory.clear();
      await database.activeWorkout.clear();
      await database.settings.clear();

      await database.inventory.put({
        id: 'default',
        data: cloneInventory(parsed.inventory),
        updatedAt: now,
      });

      await database.settings.put({
        ...DEFAULT_APP_SETTINGS,
        ...parsed.settings,
        id: 'settings',
        updatedAt: now,
      });

      if (parsed.sessions.length > 0) {
        const sanitizedSessions = parsed.sessions.map((session) => {
          const { id: _ignoredId, ...rest } = session;
          return rest as WorkoutSession;
        });
        await database.sessions.bulkAdd(sanitizedSessions);
      }

      if (parsed.activeWorkout) {
        await database.activeWorkout.put({
          ...parsed.activeWorkout,
          id: 'active',
          updatedAt: now,
        });
      }
    },
  );

  clearPlateSolverCache();
  return parsed;
}
