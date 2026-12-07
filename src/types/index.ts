export type EquipmentMode =
  | 'barbell_straight'
  | 'barbell_ez'
  | 'dumbbell_single'
  | 'dumbbell_pair'
  | 'bodyweight_extra';

export type TrainingPhase = 'adaptation' | 'progression';

export type ReadinessLevel = 'peak' | 'normal' | 'tired';

export type WorkoutId = 'upper_a' | 'lower_a' | 'upper_b' | 'lower_b' | 'upper_c';

export interface PlateItem {
  weight: number;
  quantity: number;
}

export interface BarWeights {
  straight: number;
  ez: number;
  dumbbell: number;
}

export interface PlateInventory {
  plates: PlateItem[];
  bars: BarWeights;
}

export interface DumbbellSetup {
  /** Anilhas em uma ponta do halter (o outro lado do mesmo halter recebe as mesmas anilhas) */
  perSide: number[];
  /** Soma das anilhas nas 2 pontas deste halter */
  totalPlatesWeight: number;
  /** Peso total deste halter (inclui a barra do halter se includeBarWeight=true) */
  totalWeight: number;
  /** Total de anilhas físicas usadas neste halter (perSide.length * 2) */
  pieceCount: number;
}

export interface PlateSolution {
  mode: EquipmentMode;
  targetWeight: number;
  includeBarWeight: boolean;
  barWeight: number;
  isExact: boolean;
  achievedWeight: number;
  /**
   * Anilhas por lado para barbell_straight, barbell_ez e dumbbell_single;
   * lista de anilhas totais para bodyweight_extra;
   * anilhas por lado do Halter 1 para dumbbell_pair.
   */
  platesPerSide: number[];
  /** Detalhamento dos 2 halteres no modo dumbbell_pair */
  dumbbells?: [DumbbellSetup, DumbbellSetup];
  /** Indica se os 2 halteres no modo dumbbell_pair usam exatamente as mesmas anilhas */
  isIdenticalPair?: boolean;
  /** Peso combinado total em movimento (no modo dumbbell_pair equivale aos 2 halteres somados) */
  totalCombinedWeight: number;
  /** Quantidade total de anilhas físicas utilizadas */
  totalPieces: number;
  /** Maior peso real montável estritamente menor que targetWeight */
  nearestLower: number | null;
  /** Menor peso real montável estritamente maior que targetWeight */
  nearestUpper: number | null;
}

export type SnapDirection = 'nearest' | 'up' | 'down' | 'strictly_up' | 'strictly_down';

export type CoachBadgeType = 'ceiling_hit' | 'on_target' | 'too_light' | 'fatigue';

export interface CoachEvaluationInput {
  weight: number;
  reps: number;
  rir: number;
  repMin: number;
  repMax: number;
  phase: TrainingPhase;
  readiness: ReadinessLevel;
  equipmentMode: EquipmentMode;
  inventory: PlateInventory;
  includeBarWeight: boolean;
  baseRestSeconds: number;
}

export interface CoachEvaluationResult {
  badgeType: CoachBadgeType;
  badgeLabel: string;
  instruction: string;
  suggestedNextWeight: number;
  weightDelta: number;
  recommendedRestSeconds: number;
  restDeltaSeconds: number;
  shouldAdjustNextSet: boolean;
}

export interface SetLog {
  setNumber: number;
  weight: number;
  reps: number;
  rir: number;
  completed: boolean;
  coachAdjusted?: boolean;
  coachBadge?: CoachBadgeType;
  coachBadgeLabel?: string;
  coachInstruction?: string;
  completedAt?: string;
}

export interface ExerciseSessionLog {
  exerciseId: string;
  exerciseName: string;
  equipmentMode: EquipmentMode;
  includeBarWeight: boolean;
  repMin: number;
  repMax: number;
  sets: SetLog[];
}

export interface WorkoutSession {
  id?: number;
  workoutId: WorkoutId;
  workoutName: string;
  startedAt: string;
  completedAt: string;
  durationSeconds: number;
  phase: TrainingPhase;
  readiness: ReadinessLevel;
  exercises: ExerciseSessionLog[];
  notes?: string;
}

export interface ActiveWorkoutState {
  id: 'active';
  workoutId: WorkoutId;
  workoutName: string;
  startedAt: string;
  elapsedSeconds: number;
  phase: TrainingPhase;
  readiness: ReadinessLevel;
  exercises: ExerciseSessionLog[];
  updatedAt: string;
}

export interface SessionProgressionInput {
  sets: SetLog[];
  repMin: number;
  repMax: number;
  phase: TrainingPhase;
  equipmentMode: EquipmentMode;
  inventory: PlateInventory;
  includeBarWeight: boolean;
}

export interface SessionProgressionResult {
  unlockedNextWeight: boolean;
  currentWorkingWeight: number;
  recommendedNextSessionWeight: number;
  atInventoryCeiling: boolean;
  message: string;
}

export interface ExerciseHistoryEntry {
  sessionId?: number;
  completedAt: string;
  sets: SetLog[];
}

export interface PlateauDetectionInput {
  history: ExerciseHistoryEntry[];
  equipmentMode: EquipmentMode;
  inventory: PlateInventory;
  includeBarWeight: boolean;
  repMin: number;
  repMax: number;
}

export interface PlateauDetectionResult {
  isPlateau: boolean;
  stagnantSessionsCount: number;
  currentWeight: number | null;
  suggestedDeloadWeight: number | null;
  suggestedRepRange?: string;
  message: string;
}

export interface ExerciseDefinition {
  id: string;
  name: string;
  sets: number;
  repMin: number;
  repMax: number;
  equipmentMode: EquipmentMode;
  includeBarWeight: boolean;
  defaultRestSeconds: number;
  supersetGroup?: string;
  notes?: string;
  isUntilRir?: boolean;
}

export interface WorkoutTemplate {
  id: WorkoutId;
  name: string;
  shortName: string;
  subtitle: string;
  isOptional: boolean;
  estimatedMinutes: number;
  focusMuscles: string[];
  exercises: ExerciseDefinition[];
}

export type MuscleGroupId =
  | 'chest'
  | 'lats'
  | 'upper_back'
  | 'traps'
  | 'front_delts'
  | 'side_delts'
  | 'rear_delts'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'abs'
  | 'obliques'
  | 'lower_back'
  | 'glutes'
  | 'quads'
  | 'hamstrings'
  | 'calves';

export type AnimationPattern =
  | 'vertical_pull'
  | 'horizontal_press'
  | 'horizontal_row'
  | 'lateral_raise'
  | 'rear_delt_fly'
  | 'triceps_extension'
  | 'biceps_curl'
  | 'split_squat'
  | 'squat'
  | 'hinge'
  | 'calf_raise'
  | 'leg_raise'
  | 'pushup'
  | 'overhead_press'
  | 'shrug'
  | 'hip_thrust'
  | 'crunch';

export interface ExerciseGuide {
  exerciseId: string;
  name: string;
  tempo: string;
  primaryMuscles: MuscleGroupId[];
  secondaryMuscles: MuscleGroupId[];
  animationPattern: AnimationPattern;
  checklist: {
    setup: string;
    execution: string;
    commonMistake: string;
  };
  videoSearchQuery: string;
}

export interface AppSettings {
  id: 'settings';
  phase: TrainingPhase;
  readiness: ReadinessLevel;
  includeBarWeightDefault: boolean;
  updatedAt: string;
}

export interface DatabaseBackupPayload {
  schemaVersion: number;
  exportedAt: string;
  inventory: PlateInventory;
  settings: AppSettings;
  sessions: WorkoutSession[];
  activeWorkout: ActiveWorkoutState | null;
}
