import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Battery,
  BookOpen,
  CheckCircle2,
  Download,
  Dumbbell,
  Flame,
  RotateCcw,
  Sparkles,
  TrendingUp,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { DEFAULT_INVENTORY } from '../data/defaultInventory';
import { getExerciseGuide } from '../data/exerciseGuides';
import { getWorkoutById, WORKOUT_TEMPLATES } from '../data/workouts';
import {
  applyCoachToNextSet,
  calculateEpley1RM,
  calculateSessionTonnage,
  detectPlateau,
  evaluateCompletedSet,
  evaluateSessionProgression,
  getHistoricalBest1RM,
  isPersonalRecord,
} from '../engine/coachEngine';
import { snapToMountableWeight } from '../engine/plateSolver';
import {
  APP_VERSION,
  applyOtaUpdate,
  checkForAppUpdate,
  getEffectiveAppVersion,
  notifyNativeAppReady,
  type AppUpdateCheckResult,
} from '../services/appUpdater';
import {
  clearActiveWorkout,
  deleteWorkoutSession,
  getActiveWorkout,
  getAppSettings,
  getInventory,
  getWorkoutSessions,
  saveActiveWorkout,
  saveAppSettings,
  saveInventory,
  saveWorkoutSession,
} from '../storage/db';
import type {
  EquipmentMode,
  ExerciseHistoryEntry,
  ExerciseSessionLog,
  PlateInventory,
  PlateauDetectionResult,
  ReadinessLevel,
  SetLog,
  TrainingPhase,
  WorkoutId,
  WorkoutSession,
} from '../types';
import { formatKg } from '../utils/format';
import {
  cancelRestNotification,
  ensureNativeTimerPermissions,
  scheduleRestNotification,
  setKeepAwake,
  triggerRestCompleteAlert,
  triggerSessionMilestoneAlert,
  triggerSetCompleteHaptic,
} from '../services/nativeTimer';
import { BottomTimerBar } from './BottomTimerBar';
import { CoachGuideModal } from './CoachGuideModal';
import { ExerciseCard, type ExerciseCardMeta } from './ExerciseCard';
import { ExerciseDemoModal } from './ExerciseDemoModal';
import { PlateAssemblerModal } from './PlateAssemblerModal';
import { ProgressChartsModal } from './ProgressChartsModal';

function getDefaultStartingWeight(
  mode: EquipmentMode,
  inventory: PlateInventory,
  includeBarWeight: boolean,
): number {
  const suggestion =
    mode === 'bodyweight_extra'
      ? 0
      : mode === 'barbell_straight'
        ? 20
        : mode === 'barbell_ez'
          ? 14
          : mode === 'dumbbell_pair'
            ? 8
            : 10;

  return snapToMountableWeight(suggestion, mode, inventory, includeBarWeight, 'nearest');
}

function getExerciseHistoryFromSessions(
  sessions: WorkoutSession[],
  exerciseId: string,
): ExerciseHistoryEntry[] {
  const entries: ExerciseHistoryEntry[] = [];
  for (const session of sessions) {
    const match = session.exercises.find((e) => e.exerciseId === exerciseId);
    if (match && match.sets.some((s) => s.completed)) {
      entries.push({
        sessionId: session.id,
        completedAt: session.completedAt,
        sets: match.sets,
      });
    }
  }
  return entries.sort(
    (a, b) => new Date(a.completedAt).getTime() - new Date(b.completedAt).getTime(),
  );
}

function buildExercisesForWorkout(
  workoutId: WorkoutId,
  sessions: WorkoutSession[],
  inventory: PlateInventory,
  phase: TrainingPhase,
): ExerciseSessionLog[] {
  const template = getWorkoutById(workoutId);

  return template.exercises.map((def) => {
    const history = getExerciseHistoryFromSessions(sessions, def.id);
    const lastEntry = history[history.length - 1];

    let initialWeight = getDefaultStartingWeight(
      def.equipmentMode,
      inventory,
      def.includeBarWeight,
    );
    let coachUnlocked = false;

    if (lastEntry) {
      const progression = evaluateSessionProgression({
        sets: lastEntry.sets,
        repMin: def.repMin,
        repMax: def.repMax,
        phase,
        equipmentMode: def.equipmentMode,
        inventory,
        includeBarWeight: def.includeBarWeight,
      });
      initialWeight = progression.recommendedNextSessionWeight;
      coachUnlocked = progression.unlockedNextWeight;
    }

    const defaultRir = phase === 'adaptation' ? 2 : 2;
    const defaultReps = def.repMin;

    const sets: SetLog[] = Array.from({ length: def.sets }, (_, i) => {
      const prevSet = lastEntry?.sets[i];
      const setWeight =
        !coachUnlocked && prevSet
          ? snapToMountableWeight(
              prevSet.weight,
              def.equipmentMode,
              inventory,
              def.includeBarWeight,
              'nearest',
            )
          : initialWeight;

      return {
        setNumber: i + 1,
        weight: setWeight,
        reps: coachUnlocked ? def.repMin : (prevSet?.reps ?? defaultReps),
        rir: defaultRir,
        completed: false,
        coachAdjusted: coachUnlocked,
      };
    });

    return {
      exerciseId: def.id,
      exerciseName: def.name,
      equipmentMode: def.equipmentMode,
      includeBarWeight: def.includeBarWeight,
      repMin: def.repMin,
      repMax: def.repMax,
      sets,
    };
  });
}

interface PostWorkoutPRSummary {
  exerciseName: string;
  weight: number;
  reps: number;
  previous1RM: number;
  new1RM: number;
}

interface CompletionSummary {
  workoutName: string;
  completedSets: number;
  totalTonnage: number;
  previousTonnage: number | null;
  tonnageDelta: number | null;
  prsHit: PostWorkoutPRSummary[];
  unlockedMessages: string[];
}

interface PlateModalContext {
  isOpen: boolean;
  exerciseIndex: number | null;
  weight: number;
  mode: EquipmentMode;
  includeBarWeight: boolean;
}

export function WorkoutView() {
  const [hydrated, setHydrated] = useState(false);
  const [inventory, setInventory] = useState<PlateInventory>(DEFAULT_INVENTORY);
  const [sessions, setSessions] = useState<WorkoutSession[]>([]);
  const [phase, setPhase] = useState<TrainingPhase>('adaptation');
  const [readiness, setReadiness] = useState<ReadinessLevel>('normal');
  const [selectedWorkoutId, setSelectedWorkoutId] = useState<WorkoutId>('upper_a');
  const [exercises, setExercises] = useState<ExerciseSessionLog[]>(() =>
    buildExercisesForWorkout('upper_a', [], DEFAULT_INVENTORY, 'adaptation'),
  );
  const [startedAt, setStartedAt] = useState<string>(() => new Date().toISOString());

  // Cronômetro de descanso & sessão
  const [restSecondsLeft, setRestSecondsLeft] = useState<number>(0);
  const [restTargetSeconds, setRestTargetSeconds] = useState<number>(90);
  const [restRunning, setRestRunning] = useState<boolean>(false);
  const [sessionSeconds, setSessionSeconds] = useState<number>(0);
  const [sessionActive, setSessionActive] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(false);
  const [keepAwake, setKeepAwakeState] = useState<boolean>(false);

  const restEndTimeRef = useRef<number | null>(null);
  const activeRestExerciseRef = useRef<string | undefined>(undefined);

  // Modais e feedback de conclusão
  const [demoExerciseId, setDemoExerciseId] = useState<string | null>(null);
  const [coachGuideOpen, setCoachGuideOpen] = useState<boolean>(false);
  const [progressOpen, setProgressOpen] = useState<boolean>(false);
  const [plateModal, setPlateModal] = useState<PlateModalContext>({
    isOpen: false,
    exerciseIndex: null,
    weight: 28,
    mode: 'barbell_straight',
    includeBarWeight: true,
  });
  const [completionSummary, setCompletionSummary] = useState<CompletionSummary | null>(null);

  // Estado do Auto-Update OTA (GitHub Releases)
  const [appVersion, setAppVersion] = useState<string>(APP_VERSION);
  const [updateInfo, setUpdateInfo] = useState<AppUpdateCheckResult | null>(null);
  const [updateBannerDismissed, setUpdateBannerDismissed] = useState<boolean>(false);
  const [checkingUpdate, setCheckingUpdate] = useState<boolean>(false);
  const [updatingOta, setUpdatingOta] = useState<boolean>(false);
  const [updateProgress, setUpdateProgress] = useState<number>(0);
  const [updateFeedback, setUpdateFeedback] = useState<string | null>(null);

  const milestone50AlertedRef = useRef(false);
  const milestone60AlertedRef = useRef(false);

  const loadAllFromDatabase = useCallback(async () => {
    try {
      const [loadedInventory, loadedSettings, loadedSessions, loadedActive] = await Promise.all([
        getInventory(),
        getAppSettings(),
        getWorkoutSessions(),
        getActiveWorkout(),
      ]);

      setInventory(loadedInventory);
      setPhase(loadedSettings.phase);
      setReadiness(loadedSettings.readiness);
      setSessions(loadedSessions);

      if (loadedActive && loadedActive.exercises.length > 0) {
        setSelectedWorkoutId(loadedActive.workoutId);
        setExercises(loadedActive.exercises);
        setStartedAt(loadedActive.startedAt);
        setSessionSeconds(loadedActive.elapsedSeconds);
        setSessionActive(loadedActive.exercises.some((ex) => ex.sets.some((s) => s.completed)));
      } else {
        setExercises(
          buildExercisesForWorkout('upper_a', loadedSessions, loadedInventory, loadedSettings.phase),
        );
      }
    } catch {
      // Em ambientes sem IndexedDB (ex. preview restrito), mantém estado em memória normalmente
    } finally {
      setHydrated(true);
    }
  }, []);

  const handleCheckForUpdate = useCallback(async (manual = false) => {
    setCheckingUpdate(true);
    if (manual) {
      setUpdateFeedback(null);
    }
    try {
      const result = await checkForAppUpdate({ timeoutMs: 5000 });
      setAppVersion(result.currentVersion);
      setUpdateInfo(result);
      if (result.status === 'update_available' && manual) {
        setUpdateBannerDismissed(false);
      }
    } finally {
      setCheckingUpdate(false);
    }
  }, []);

  const handleApplyUpdate = useCallback(async () => {
    if (!updateInfo?.downloadUrl || !updateInfo.latestVersion) return;
    setUpdatingOta(true);
    setUpdateProgress(5);
    setUpdateFeedback(null);

    try {
      const outcome = await applyOtaUpdate({
        url: updateInfo.downloadUrl,
        version: updateInfo.latestVersion,
        releaseUrl: updateInfo.releaseUrl,
        onProgress: (percent) => setUpdateProgress(percent),
      });
      if (!outcome.applied) {
        setUpdateFeedback(outcome.message);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao baixar atualização OTA.';
      setUpdateFeedback(msg);
    } finally {
      setUpdatingOta(false);
    }
  }, [updateInfo]);

  useEffect(() => {
    void loadAllFromDatabase();
    void ensureNativeTimerPermissions();
    void notifyNativeAppReady();
    void getEffectiveAppVersion().then(setAppVersion);
    void handleCheckForUpdate(false);
    return () => {
      void setKeepAwake(false);
    };
  }, [loadAllFromDatabase, handleCheckForUpdate]);

  // Auto-save do estado do treino em andamento no Dexie
  useEffect(() => {
    if (!hydrated) return;
    const workoutTemplate = getWorkoutById(selectedWorkoutId);
    const hasProgress = exercises.some((ex) => ex.sets.some((s) => s.completed));
    if (!hasProgress && sessionSeconds === 0) return;

    const handle = window.setTimeout(() => {
      void saveActiveWorkout({
        workoutId: selectedWorkoutId,
        workoutName: workoutTemplate.name,
        startedAt,
        elapsedSeconds: sessionSeconds,
        phase,
        readiness,
        exercises,
      }).catch(() => undefined);
    }, 450);

    return () => window.clearTimeout(handle);
  }, [hydrated, selectedWorkoutId, startedAt, sessionSeconds, phase, readiness, exercises]);

  // Tick do cronômetro de descanso baseado em timestamp real (exato mesmo se a tela bloquear)
  useEffect(() => {
    if (!restRunning) return;
    const syncRemaining = () => {
      if (restEndTimeRef.current === null) return;
      const remaining = Math.ceil((restEndTimeRef.current - Date.now()) / 1000);
      if (remaining <= 0) {
        restEndTimeRef.current = null;
        setRestRunning(false);
        setRestSecondsLeft(0);
        void cancelRestNotification();
        void triggerRestCompleteAlert(muted);
      } else {
        setRestSecondsLeft(remaining);
      }
    };

    syncRemaining();
    const interval = window.setInterval(syncRemaining, 500);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncRemaining();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [restRunning, muted]);

  // Tick do contador da sessão (60 min)
  useEffect(() => {
    if (!sessionActive) return;
    const interval = window.setInterval(() => {
      setSessionSeconds((prev) => {
        const next = prev + 1;
        if (next === 50 * 60 && !milestone50AlertedRef.current) {
          milestone50AlertedRef.current = true;
          void triggerSessionMilestoneAlert(muted);
        }
        if (next === 60 * 60 && !milestone60AlertedRef.current) {
          milestone60AlertedRef.current = true;
          void triggerSessionMilestoneAlert(muted);
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [sessionActive, muted]);

  const currentTemplate = useMemo(() => getWorkoutById(selectedWorkoutId), [selectedWorkoutId]);

  const totalSetsCount = useMemo(
    () => exercises.reduce((acc, ex) => acc + ex.sets.length, 0),
    [exercises],
  );
  const completedSetsCount = useMemo(
    () => exercises.reduce((acc, ex) => acc + ex.sets.filter((s) => s.completed).length, 0),
    [exercises],
  );

  // Mapa de referências da última sessão + melhor 1RM histórico + detecção de platô para cada exercício
  const exerciseHistoryLookup = useMemo(() => {
    const map = new Map<
      string,
      {
        previousSets: SetLog[];
        historicalBest1RM: number;
        plateau: PlateauDetectionResult | null;
      }
    >();

    for (const ex of exercises) {
      const history = getExerciseHistoryFromSessions(sessions, ex.exerciseId);
      const lastEntry = history[history.length - 1];
      const historicalBest1RM = getHistoricalBest1RM(history);
      const plateau =
        history.length >= 3
          ? detectPlateau({
              history,
              equipmentMode: ex.equipmentMode,
              inventory,
              includeBarWeight: ex.includeBarWeight,
              repMin: ex.repMin,
              repMax: ex.repMax,
            })
          : null;

      map.set(ex.exerciseId, {
        previousSets: lastEntry?.sets ?? [],
        historicalBest1RM,
        plateau,
      });
    }
    return map;
  }, [exercises, sessions, inventory]);

  const startRestTimer = useCallback((seconds: number, exerciseName?: string) => {
    const safe = Math.max(15, Math.round(seconds));
    activeRestExerciseRef.current = exerciseName;
    restEndTimeRef.current = Date.now() + safe * 1000;
    setRestTargetSeconds(safe);
    setRestSecondsLeft(safe);
    setRestRunning(true);
    void scheduleRestNotification(safe, exerciseName);
  }, []);

  const handlePhaseChange = (nextPhase: TrainingPhase) => {
    setPhase(nextPhase);
    void saveAppSettings({ phase: nextPhase }).catch(() => undefined);
  };

  const handleReadinessChange = (nextReadiness: ReadinessLevel) => {
    setReadiness(nextReadiness);
    void saveAppSettings({ readiness: nextReadiness }).catch(() => undefined);
  };

  const handleSelectWorkout = (nextWorkoutId: WorkoutId) => {
    if (nextWorkoutId === selectedWorkoutId) return;
    setSelectedWorkoutId(nextWorkoutId);
    setCompletionSummary(null);
    setExercises(buildExercisesForWorkout(nextWorkoutId, sessions, inventory, phase));
    setStartedAt(new Date().toISOString());
    setSessionSeconds(0);
    setSessionActive(false);
    milestone50AlertedRef.current = false;
    milestone60AlertedRef.current = false;
    void clearActiveWorkout().catch(() => undefined);
  };

  const handleUpdateSet = (exIndex: number, setIndex: number, updates: Partial<SetLog>) => {
    setExercises((prev) =>
      prev.map((ex, idx) => {
        if (idx !== exIndex) return ex;
        return {
          ...ex,
          sets: ex.sets.map((s, sIdx) => (sIdx === setIndex ? { ...s, ...updates } : s)),
        };
      }),
    );
  };

  const getExerciseMeta = (exIndex: number): ExerciseCardMeta => {
    const tplDef = currentTemplate.exercises[exIndex];
    return {
      defaultRestSeconds: tplDef?.defaultRestSeconds ?? 90,
      supersetGroup: tplDef?.supersetGroup,
      notes: tplDef?.notes,
      isUntilRir: tplDef?.isUntilRir,
    };
  };

  const handleCompleteSet = (exIndex: number, setIndex: number) => {
    const ex = exercises[exIndex];
    const targetSet = ex?.sets[setIndex];
    if (!ex || !targetSet) return;

    const meta = getExerciseMeta(exIndex);

    const evaluation = evaluateCompletedSet({
      weight: targetSet.weight,
      reps: targetSet.reps,
      rir: targetSet.rir,
      repMin: ex.repMin,
      repMax: ex.repMax,
      phase,
      readiness,
      equipmentMode: ex.equipmentMode,
      inventory,
      includeBarWeight: ex.includeBarWeight,
      baseRestSeconds: meta.defaultRestSeconds,
    });

    if (!sessionActive) {
      setSessionActive(true);
      if (sessionSeconds === 0) {
        setStartedAt(new Date().toISOString());
      }
    }

    setExercises((prev) =>
      prev.map((item, idx) => {
        if (idx !== exIndex) return item;
        const nextSets = applyCoachToNextSet(item.sets, setIndex, evaluation);
        nextSets[setIndex] = {
          ...nextSets[setIndex],
          completedAt: new Date().toISOString(),
        };
        return { ...item, sets: nextSets };
      }),
    );

    void triggerSetCompleteHaptic();
    startRestTimer(evaluation.recommendedRestSeconds, ex.exerciseName);
  };

  const handleReopenSet = (exIndex: number, setIndex: number) => {
    handleUpdateSet(exIndex, setIndex, {
      completed: false,
      coachBadge: undefined,
      coachBadgeLabel: undefined,
      coachInstruction: undefined,
      completedAt: undefined,
    });
  };

  const handleAddSet = (exIndex: number) => {
    setExercises((prev) =>
      prev.map((ex, idx) => {
        if (idx !== exIndex) return ex;
        const lastSet = ex.sets[ex.sets.length - 1];
        const nextSet: SetLog = {
          setNumber: ex.sets.length + 1,
          weight: lastSet?.weight ?? 0,
          reps: lastSet?.reps ?? ex.repMin,
          rir: 2,
          completed: false,
        };
        return { ...ex, sets: [...ex.sets, nextSet] };
      }),
    );
  };

  const handleRemoveLastSet = (exIndex: number) => {
    setExercises((prev) =>
      prev.map((ex, idx) => {
        if (idx !== exIndex || ex.sets.length <= 1) return ex;
        return { ...ex, sets: ex.sets.slice(0, -1) };
      }),
    );
  };

  const handleReplaceExercise = (
    exIndex: number,
    updates: {
      exerciseId: string;
      exerciseName: string;
      equipmentMode: EquipmentMode;
      includeBarWeight: boolean;
      repMin: number;
      repMax: number;
    },
  ) => {
    setExercises((prev) =>
      prev.map((ex, idx) => {
        if (idx !== exIndex) return ex;
        return {
          ...ex,
          ...updates,
          sets: ex.sets.map((s) => ({
            ...s,
            weight: snapToMountableWeight(
              s.weight,
              updates.equipmentMode,
              inventory,
              updates.includeBarWeight,
              'nearest',
            ),
          })),
        };
      }),
    );
  };

  const handleApplyDeloadWeight = (exIndex: number, deloadWeight: number) => {
    setExercises((prev) =>
      prev.map((ex, idx) => {
        if (idx !== exIndex) return ex;
        return {
          ...ex,
          sets: ex.sets.map((s) =>
            s.completed ? s : { ...s, weight: deloadWeight, coachAdjusted: true },
          ),
        };
      }),
    );
  };

  const handleFinishWorkout = async () => {
    if (completedSetsCount === 0) return;

    const completedAt = new Date().toISOString();
    const durationSeconds = Math.max(60, sessionSeconds);

    // Comparação de tonelagem com a última sessão desse mesmo treino
    const totalTonnage = calculateSessionTonnage(exercises);
    const previousSameWorkout = sessions.find((s) => s.workoutId === selectedWorkoutId);
    const previousTonnage = previousSameWorkout
      ? calculateSessionTonnage(previousSameWorkout.exercises)
      : null;
    const tonnageDelta = previousTonnage !== null ? totalTonnage - previousTonnage : null;

    // Coleta de PRs batidos na sessão e novas cargas desbloqueadas pelo Coach
    const prsHit: PostWorkoutPRSummary[] = [];
    const unlockedMessages: string[] = [];

    for (const ex of exercises) {
      const history = getExerciseHistoryFromSessions(sessions, ex.exerciseId);
      const previousBest1RM = getHistoricalBest1RM(history);

      if (previousBest1RM > 0) {
        let bestNew1RM = previousBest1RM;
        let bestSet: SetLog | null = null;
        for (const s of ex.sets) {
          if (!s.completed) continue;
          if (isPersonalRecord(s.weight, s.reps, bestNew1RM)) {
            bestNew1RM = calculateEpley1RM(s.weight, s.reps);
            bestSet = s;
          }
        }
        if (bestSet) {
          prsHit.push({
            exerciseName: ex.exerciseName,
            weight: bestSet.weight,
            reps: bestSet.reps,
            previous1RM: previousBest1RM,
            new1RM: bestNew1RM,
          });
        }
      }

      const prog = evaluateSessionProgression({
        sets: ex.sets,
        repMin: ex.repMin,
        repMax: ex.repMax,
        phase,
        equipmentMode: ex.equipmentMode,
        inventory,
        includeBarWeight: ex.includeBarWeight,
      });
      if (prog.unlockedNextWeight) {
        unlockedMessages.push(
          `${ex.exerciseName}: próxima sessão em ${formatKg(prog.recommendedNextSessionWeight)}`,
        );
      }
    }

    const sessionPayload: Omit<WorkoutSession, 'id'> = {
      workoutId: selectedWorkoutId,
      workoutName: currentTemplate.name,
      startedAt,
      completedAt,
      durationSeconds,
      phase,
      readiness,
      exercises,
    };

    try {
      await saveWorkoutSession(sessionPayload);
      await clearActiveWorkout();
      const updatedSessions = await getWorkoutSessions();
      setSessions(updatedSessions);
      setExercises(buildExercisesForWorkout(selectedWorkoutId, updatedSessions, inventory, phase));
    } catch {
      const fallbackSession: WorkoutSession = { ...sessionPayload, id: Date.now() };
      const nextSessions = [fallbackSession, ...sessions];
      setSessions(nextSessions);
      setExercises(buildExercisesForWorkout(selectedWorkoutId, nextSessions, inventory, phase));
    }

    setCompletionSummary({
      workoutName: currentTemplate.name,
      completedSets: completedSetsCount,
      totalTonnage,
      previousTonnage,
      tonnageDelta,
      prsHit,
      unlockedMessages,
    });
    setSessionActive(false);
    setSessionSeconds(0);
    setRestRunning(false);
    setRestSecondsLeft(0);
    restEndTimeRef.current = null;
    void cancelRestNotification();
    milestone50AlertedRef.current = false;
    milestone60AlertedRef.current = false;
  };

  const handleResetSession = () => {
    setExercises(buildExercisesForWorkout(selectedWorkoutId, sessions, inventory, phase));
    setStartedAt(new Date().toISOString());
    setSessionSeconds(0);
    setSessionActive(false);
    setRestRunning(false);
    setRestSecondsLeft(0);
    restEndTimeRef.current = null;
    void cancelRestNotification();
    setCompletionSummary(null);
    milestone50AlertedRef.current = false;
    milestone60AlertedRef.current = false;
    void clearActiveWorkout().catch(() => undefined);
  };

  const handleSaveInventory = async (nextInventory: PlateInventory) => {
    try {
      const saved = await saveInventory(nextInventory);
      setInventory(saved);
    } catch {
      setInventory(nextInventory);
    }
  };

  const handleDeleteSession = async (sessionId: number) => {
    try {
      await deleteWorkoutSession(sessionId);
      const updated = await getWorkoutSessions();
      setSessions(updated);
    } catch {
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    }
  };

  const activeDemoGuide = demoExerciseId ? getExerciseGuide(demoExerciseId) ?? null : null;

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#0B1120] text-slate-100">
      {/* Container principal 100% rolável no topo (ZERO sticky/fixed no header, seletores ou abas) */}
      <div className="mx-auto w-full max-w-2xl px-3 pb-36 pt-4 sm:px-4">
        {/* Banner discreto OTA (100% rolável no topo, sem sticky/fixed) */}
        {updateInfo?.status === 'update_available' &&
          updateInfo.latestVersion &&
          !updateBannerDismissed && (
            <div className="mb-3 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-300">
                    <Download className="h-3.5 w-3.5 shrink-0" />
                    <span>Nova versão v{updateInfo.latestVersion} disponível</span>
                  </div>
                  {updateInfo.releaseNotes && (
                    <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-300">
                      {updateInfo.releaseNotes}
                    </p>
                  )}
                </div>

                {!updatingOta && (
                  <button
                    type="button"
                    onClick={() => setUpdateBannerDismissed(true)}
                    aria-label="Dispensar aviso de atualização"
                    className="rounded-lg p-1 text-slate-400 hover:bg-slate-800/70 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              {updatingOta && (
                <div className="mt-2.5">
                  <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-emerald-200">
                    <span>Baixando pacote OTA...</span>
                    <span className="font-mono">{updateProgress}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                      style={{ width: `${updateProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {updateFeedback && (
                <p className="mt-2 text-[11px] font-medium text-amber-300">{updateFeedback}</p>
              )}

              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  disabled={updatingOta}
                  onClick={() => void handleApplyUpdate()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-extrabold text-slate-950 transition hover:bg-emerald-400 active:scale-95 disabled:opacity-60"
                >
                  <Download className="h-3.5 w-3.5" />
                  {updatingOta ? 'Atualizando...' : 'Atualizar agora'}
                </button>
                <span className="text-[10px] text-slate-400">
                  Atual: v{appVersion} • Dados Dexie preservados
                </span>
              </div>
            </div>
          )}

        {/* Cabeçalho 100% rolável */}
        <header className="mb-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
                <Dumbbell className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-lg font-extrabold tracking-tight text-white">
                  Home Gym Coach
                </h1>
                <p className="truncate text-xs text-slate-400">
                  Coach em tempo real • Anilhas exatas
                </p>
              </div>
            </div>

            {/* Botões de modais globais */}
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setPlateModal({
                    isOpen: true,
                    exerciseIndex: null,
                    weight: 28,
                    mode: 'barbell_straight',
                    includeBarWeight: true,
                  })
                }
                aria-label="Abrir montador de anilhas"
                className="flex h-9 items-center gap-1 rounded-xl border border-slate-800 bg-[#111827] px-2.5 text-xs font-semibold text-slate-200 transition hover:border-emerald-500/40 hover:text-emerald-300"
              >
                <Dumbbell className="h-3.5 w-3.5 text-emerald-400" />
                <span className="hidden sm:inline">Anilhas</span>
              </button>

              <button
                type="button"
                onClick={() => setCoachGuideOpen(true)}
                aria-label="Abrir guia do Coach"
                className="flex h-9 items-center gap-1 rounded-xl border border-slate-800 bg-[#111827] px-2.5 text-xs font-semibold text-slate-200 transition hover:border-emerald-500/40 hover:text-emerald-300"
              >
                <BookOpen className="h-3.5 w-3.5 text-amber-400" />
                <span className="hidden sm:inline">Guia</span>
              </button>

              <button
                type="button"
                onClick={() => setProgressOpen(true)}
                aria-label="Abrir gráficos de progresso e backup"
                className="flex h-9 items-center gap-1 rounded-xl border border-slate-800 bg-[#111827] px-2.5 text-xs font-semibold text-slate-200 transition hover:border-emerald-500/40 hover:text-emerald-300"
              >
                <BarChart3 className="h-3.5 w-3.5 text-emerald-400" />
                <span className="hidden sm:inline">Progresso</span>
              </button>
            </div>
          </div>

          {/* Controles de Fase e Prontidão (100% roláveis) */}
          <div className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {/* Seletor de Fase */}
            <div className="rounded-2xl border border-slate-800 bg-[#111827] p-2">
              <div className="mb-1.5 px-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Fase do Treino
              </div>
              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => handlePhaseChange('adaptation')}
                  className={`rounded-xl px-2 py-2 text-xs font-bold transition ${
                    phase === 'adaptation'
                      ? 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-500/50'
                      : 'bg-[#0B1120] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Adaptação 1–2
                </button>
                <button
                  type="button"
                  onClick={() => handlePhaseChange('progression')}
                  className={`rounded-xl px-2 py-2 text-xs font-bold transition ${
                    phase === 'progression'
                      ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-500/50'
                      : 'bg-[#0B1120] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Progressão 3+
                </button>
              </div>
            </div>

            {/* Seletor de Prontidão */}
            <div className="rounded-2xl border border-slate-800 bg-[#111827] p-2">
              <div className="mb-1.5 px-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Prontidão Diária
              </div>
              <div className="grid grid-cols-3 gap-1">
                <button
                  type="button"
                  onClick={() => handleReadinessChange('peak')}
                  className={`flex items-center justify-center gap-1 rounded-xl px-1.5 py-2 text-xs font-bold transition ${
                    readiness === 'peak'
                      ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-500/50'
                      : 'bg-[#0B1120] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Flame className="h-3.5 w-3.5 text-emerald-400" />
                  100%
                </button>
                <button
                  type="button"
                  onClick={() => handleReadinessChange('normal')}
                  className={`flex items-center justify-center gap-1 rounded-xl px-1.5 py-2 text-xs font-bold transition ${
                    readiness === 'normal'
                      ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-500/50'
                      : 'bg-[#0B1120] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Zap className="h-3.5 w-3.5 text-sky-400" />
                  Normal
                </button>
                <button
                  type="button"
                  onClick={() => handleReadinessChange('tired')}
                  className={`flex items-center justify-center gap-1 rounded-xl px-1.5 py-2 text-xs font-bold transition ${
                    readiness === 'tired'
                      ? 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-500/50'
                      : 'bg-[#0B1120] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Battery className="h-3.5 w-3.5 text-amber-400" />
                  Cansado
                </button>
              </div>
            </div>
          </div>

          {/* Abas dos 5 treinos (Upper A, Lower A, Upper B, Lower B, Upper C) — 100% roláveis, sem overflow */}
          <nav aria-label="Selecionar treino da ficha" className="mt-3">
            <div className="grid grid-cols-5 gap-1 rounded-2xl border border-slate-800 bg-[#111827] p-1.5">
              {WORKOUT_TEMPLATES.map((workout) => {
                const isSelected = workout.id === selectedWorkoutId;
                return (
                  <button
                    key={workout.id}
                    type="button"
                    onClick={() => handleSelectWorkout(workout.id)}
                    className={`flex flex-col items-center justify-center rounded-xl px-1 py-2 text-center transition ${
                      isSelected
                        ? 'bg-emerald-500 text-slate-950 shadow-sm'
                        : 'text-slate-400 hover:bg-[#0B1120] hover:text-slate-200'
                    }`}
                  >
                    <span className="text-[11px] font-extrabold leading-tight sm:text-xs">
                      {workout.shortName}
                    </span>
                    {workout.isOptional && (
                      <span
                        className={`mt-0.5 text-[9px] font-bold uppercase ${
                          isSelected ? 'text-slate-900' : 'text-amber-400'
                        }`}
                      >
                        Opc.
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </nav>
        </header>

        {/* Resumo Pós-Treino Aprimorado */}
        {completionSummary && (
          <div className="mb-4 rounded-2xl border border-emerald-500/45 bg-emerald-500/[0.12] p-4 shadow-lg">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
                  <Trophy className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-emerald-200">
                    {completionSummary.workoutName} concluído e salvo!
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-300">
                    {completionSummary.completedSets} séries válidas • Tonelagem:{' '}
                    <strong className="text-white">
                      {formatKg(completionSummary.totalTonnage)}
                    </strong>
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setCompletionSummary(null)}
                aria-label="Fechar resumo pós-treino"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800/70 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Comparativo de Tonelagem vs. sessão anterior do mesmo treino */}
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-slate-800/80 bg-[#0B1120]/80 px-3 py-2 text-xs">
              <TrendingUp
                className={`h-4 w-4 shrink-0 ${
                  completionSummary.tonnageDelta === null || completionSummary.tonnageDelta >= 0
                    ? 'text-emerald-400'
                    : 'text-amber-400'
                }`}
              />
              {completionSummary.tonnageDelta !== null ? (
                <span className="font-semibold text-slate-200">
                  <strong
                    className={
                      completionSummary.tonnageDelta >= 0 ? 'text-emerald-300' : 'text-amber-300'
                    }
                  >
                    {completionSummary.tonnageDelta >= 0 ? '+' : ''}
                    {formatKg(completionSummary.tonnageDelta)}
                  </strong>{' '}
                  vs. sessão anterior ({formatKg(completionSummary.previousTonnage ?? 0)})
                </span>
              ) : (
                <span className="text-slate-300">
                  Primeira sessão registrada de {completionSummary.workoutName} — linha de base salva!
                </span>
              )}
            </div>

            {/* PRs Batidos */}
            {completionSummary.prsHit.length > 0 && (
              <div className="mt-2.5 rounded-xl border border-amber-400/40 bg-amber-500/10 p-2.5">
                <div className="mb-1.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                  🏆 Recordes Pessoais Batidos ({completionSummary.prsHit.length})
                </div>
                <ul className="space-y-1 text-xs text-amber-100">
                  {completionSummary.prsHit.map((pr) => (
                    <li key={pr.exerciseName} className="flex flex-wrap items-center justify-between gap-1">
                      <span className="font-semibold">{pr.exerciseName}</span>
                      <span className="font-mono text-[11px] text-amber-300">
                        {formatKg(pr.weight)} × {pr.reps} ({formatKg(pr.previous1RM)} →{' '}
                        <strong>{formatKg(pr.new1RM)} 1RM</strong>)
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Cargas Desbloqueadas pelo Coach */}
            {completionSummary.unlockedMessages.length > 0 && (
              <div className="mt-2.5 rounded-xl border border-emerald-500/35 bg-[#0B1120]/70 p-2.5">
                <div className="mb-1.5 text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
                  ✨ Novas Cargas Desbloqueadas pelo Coach
                </div>
                <ul className="space-y-1 text-xs text-emerald-100">
                  {completionSummary.unlockedMessages.map((msg) => (
                    <li key={msg} className="flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      <span>{msg}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* Resumo do Treino Atual */}
        <section className="mb-4 rounded-2xl border border-slate-800 bg-[#111827] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-extrabold text-white">{currentTemplate.name}</h2>
                <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-300">
                  ~{currentTemplate.estimatedMinutes} min
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-400">{currentTemplate.subtitle}</p>
            </div>

            <div className="flex items-center gap-1.5">
              {completedSetsCount > 0 && (
                <button
                  type="button"
                  onClick={handleResetSession}
                  title="Reiniciar séries deste treino"
                  className="flex h-9 items-center gap-1 rounded-xl border border-slate-700 bg-[#0B1120] px-2.5 text-xs font-semibold text-slate-300 hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Limpar
                </button>
              )}

              <button
                type="button"
                disabled={completedSetsCount === 0}
                onClick={() => void handleFinishWorkout()}
                className="flex h-9 items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 text-xs font-extrabold text-slate-950 transition hover:bg-emerald-400 active:scale-95 disabled:opacity-40"
              >
                <CheckCircle2 className="h-4 w-4" />
                Finalizar ({completedSetsCount}/{totalSetsCount})
              </button>
            </div>
          </div>

          {/* Barra de progresso da sessão */}
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-300"
              style={{
                width: `${totalSetsCount > 0 ? Math.round((completedSetsCount / totalSetsCount) * 100) : 0}%`,
              }}
            />
          </div>

          {readiness === 'tired' && (
            <p className="mt-2 text-[11px] font-medium text-amber-300">
              Modo Cansado ativo: +30s automáticos adicionados ao descanso e progressão conservadora.
            </p>
          )}
          {phase === 'adaptation' && (
            <p className="mt-1 text-[11px] text-slate-400">
              Fase de Adaptação (Sem. 1–2): alvo RIR 2–3, saltos agressivos bloqueados.
            </p>
          )}
        </section>

        {/* Lista de Cards de Exercício */}
        <main className="space-y-3.5">
          {exercises.map((exercise, exIndex) => {
            const historyInfo = exerciseHistoryLookup.get(exercise.exerciseId);
            return (
              <ExerciseCard
                key={`${selectedWorkoutId}-${exIndex}-${exercise.exerciseId}`}
                exercise={exercise}
                meta={getExerciseMeta(exIndex)}
                phase={phase}
                previousSets={historyInfo?.previousSets ?? []}
                historicalBest1RM={historyInfo?.historicalBest1RM ?? 0}
                plateau={historyInfo?.plateau ?? null}
                inventory={inventory}
                onUpdateSet={(setIndex, updates) => handleUpdateSet(exIndex, setIndex, updates)}
                onCompleteSet={(setIndex) => handleCompleteSet(exIndex, setIndex)}
                onReopenSet={(setIndex) => handleReopenSet(exIndex, setIndex)}
                onAddSet={() => handleAddSet(exIndex)}
                onRemoveLastSet={() => handleRemoveLastSet(exIndex)}
                onReplaceExercise={(updates) => handleReplaceExercise(exIndex, updates)}
                onApplyDeloadWeight={(deloadW) => handleApplyDeloadWeight(exIndex, deloadW)}
                onOpenDemo={(exerciseId) => setDemoExerciseId(exerciseId)}
                onOpenPlateAssembler={(weight) =>
                  setPlateModal({
                    isOpen: true,
                    exerciseIndex: exIndex,
                    weight,
                    mode: exercise.equipmentMode,
                    includeBarWeight: exercise.includeBarWeight,
                  })
                }
              />
            );
          })}
        </main>
      </div>

      {/* ÚNICA barra fixa do app: cronômetro de descanso + mini contador 60m */}
      <BottomTimerBar
        restSecondsLeft={restSecondsLeft}
        restTargetSeconds={restTargetSeconds}
        restRunning={restRunning}
        sessionSeconds={sessionSeconds}
        sessionActive={sessionActive}
        muted={muted}
        keepAwake={keepAwake}
        onToggleRestRunning={() => {
          if (restRunning) {
            setRestRunning(false);
            restEndTimeRef.current = null;
            void cancelRestNotification();
          } else {
            const nextSec = restSecondsLeft > 0 ? restSecondsLeft : restTargetSeconds;
            restEndTimeRef.current = Date.now() + nextSec * 1000;
            setRestSecondsLeft(nextSec);
            setRestRunning(true);
            void scheduleRestNotification(nextSec, activeRestExerciseRef.current);
          }
        }}
        onAdjustRest={(delta) => {
          const next = Math.max(0, restSecondsLeft + delta);
          setRestSecondsLeft(next);
          if (next > restTargetSeconds) {
            setRestTargetSeconds(next);
          }
          if (restRunning) {
            if (next === 0) {
              setRestRunning(false);
              restEndTimeRef.current = null;
              void cancelRestNotification();
            } else {
              restEndTimeRef.current = Date.now() + next * 1000;
              void scheduleRestNotification(next, activeRestExerciseRef.current);
            }
          }
        }}
        onSelectPreset={(seconds) => startRestTimer(seconds)}
        onSkipRest={() => {
          setRestRunning(false);
          setRestSecondsLeft(0);
          restEndTimeRef.current = null;
          void cancelRestNotification();
        }}
        onToggleMuted={() => setMuted((m) => !m)}
        onToggleKeepAwake={() => {
          const next = !keepAwake;
          setKeepAwakeState(next);
          void setKeepAwake(next);
        }}
      />

      {/* Modais */}
      <ExerciseDemoModal guide={activeDemoGuide} onClose={() => setDemoExerciseId(null)} />

      <PlateAssemblerModal
        isOpen={plateModal.isOpen}
        initialWeight={plateModal.weight}
        initialMode={plateModal.mode}
        initialIncludeBarWeight={plateModal.includeBarWeight}
        inventory={inventory}
        onSaveInventory={handleSaveInventory}
        onApplyWeight={
          plateModal.exerciseIndex !== null
            ? (appliedWeight, appliedMode, appliedIncludeBar) => {
                const targetExIndex = plateModal.exerciseIndex!;
                setExercises((prev) =>
                  prev.map((ex, idx) => {
                    if (idx !== targetExIndex) return ex;
                    return {
                      ...ex,
                      equipmentMode: appliedMode,
                      includeBarWeight: appliedIncludeBar,
                      sets: ex.sets.map((s) =>
                        s.completed ? s : { ...s, weight: appliedWeight, coachAdjusted: false },
                      ),
                    };
                  }),
                );
              }
            : undefined
        }
        onClose={() => setPlateModal((prev) => ({ ...prev, isOpen: false }))}
      />

      <CoachGuideModal isOpen={coachGuideOpen} onClose={() => setCoachGuideOpen(false)} />

      <ProgressChartsModal
        isOpen={progressOpen}
        sessions={sessions}
        inventory={inventory}
        appVersion={appVersion}
        updateInfo={updateInfo}
        checkingUpdate={checkingUpdate}
        updatingOta={updatingOta}
        updateProgress={updateProgress}
        updateFeedback={updateFeedback}
        onCheckForUpdate={() => handleCheckForUpdate(true)}
        onApplyUpdate={handleApplyUpdate}
        onDeleteSession={handleDeleteSession}
        onBackupImported={loadAllFromDatabase}
        onClose={() => setProgressOpen(false)}
      />
    </div>
  );
}
