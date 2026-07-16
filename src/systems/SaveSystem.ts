import { GAME_CONFIG } from "../core/config";
import type { SaveWarningEvent, UpgradeId } from "../core/types";

export const SAVE_KEY = "neon-escape.save.v1";
export const SAVE_SCHEMA_VERSION = 1;

export const INITIAL_UNLOCKED_UPGRADE_IDS: readonly UpgradeId[] = [
  "overcharge",
  "rapid-fire",
  "dash-drive",
  "pickup-field",
  "bio-repair",
];

export const LOCKED_UPGRADE_COSTS: Readonly<Partial<Record<UpgradeId, number>>> = Object.freeze({
  "chain-lightning": 100,
  "piercing-core": 150,
  "shield-generator": 200,
});

export interface SaveSettings {
  volume: number;
  muted: boolean;
  screenShake: boolean;
}

export interface SaveData {
  schemaVersion: number;
  researchData: number;
  unlockedUpgradeIds: UpgradeId[];
  bestSurvivalMs: number;
  bestDefeatedEnemies: number;
  settings: SaveSettings;
}

export interface DeepReadonlySaveData {
  readonly schemaVersion: number;
  readonly researchData: number;
  readonly unlockedUpgradeIds: readonly UpgradeId[];
  readonly bestSurvivalMs: number;
  readonly bestDefeatedEnemies: number;
  readonly settings: Readonly<SaveSettings>;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export type SaveWriteResult = { ok: true } | { ok: false; event: SaveWarningEvent };

const ALL_UPGRADE_IDS: readonly UpgradeId[] = [
  "overcharge",
  "rapid-fire",
  "chain-lightning",
  "piercing-core",
  "dash-drive",
  "pickup-field",
  "shield-generator",
  "bio-repair",
];

const DEFAULT_SAVE_TEMPLATE: SaveData = {
  schemaVersion: SAVE_SCHEMA_VERSION,
  researchData: 0,
  unlockedUpgradeIds: [...INITIAL_UNLOCKED_UPGRADE_IDS],
  bestSurvivalMs: 0,
  bestDefeatedEnemies: 0,
  settings: { volume: 0.7, muted: false, screenShake: true },
};

export const DEFAULT_SAVE: DeepReadonlySaveData = Object.freeze({
  ...DEFAULT_SAVE_TEMPLATE,
  unlockedUpgradeIds: Object.freeze([...DEFAULT_SAVE_TEMPLATE.unlockedUpgradeIds]),
  settings: Object.freeze({ ...DEFAULT_SAVE_TEMPLATE.settings }),
});

export function loadSave(storage: StorageLike): SaveData {
  let rawSave: string | null;

  try {
    rawSave = storage.getItem(SAVE_KEY);
  } catch {
    return createDefaultSave();
  }

  if (rawSave === null) return createDefaultSave();

  try {
    return normalizeSave(JSON.parse(rawSave));
  } catch {
    return createDefaultSave();
  }
}

export function writeSave(storage: StorageLike, data: SaveData): SaveWriteResult {
  const normalizedSave = normalizeSave(data);

  try {
    storage.setItem(SAVE_KEY, JSON.stringify(normalizedSave));
    return { ok: true };
  } catch {
    return {
      ok: false,
      event: { type: "save-warning", message: "저장에 실패했습니다. 게임은 계속 진행됩니다." },
    };
  }
}

function normalizeSave(value: unknown): SaveData {
  if (!isRecord(value) || value.schemaVersion !== SAVE_SCHEMA_VERSION) {
    return createDefaultSave();
  }

  const defaults = createDefaultSave();
  const settings = isRecord(value.settings) ? value.settings : {};

  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    researchData: getNonNegativeSafeInteger(value.researchData, defaults.researchData),
    unlockedUpgradeIds: normalizeUpgradeIds(value.unlockedUpgradeIds),
    bestSurvivalMs: getBoundedSafeInteger(
      value.bestSurvivalMs,
      defaults.bestSurvivalMs,
      GAME_CONFIG.runDurationMs,
    ),
    bestDefeatedEnemies: getNonNegativeSafeInteger(
      value.bestDefeatedEnemies,
      defaults.bestDefeatedEnemies,
    ),
    settings: {
      volume: getVolume(settings.volume, defaults.settings.volume),
      muted: typeof settings.muted === "boolean" ? settings.muted : defaults.settings.muted,
      screenShake:
        typeof settings.screenShake === "boolean" ? settings.screenShake : defaults.settings.screenShake,
    },
  };
}

function createDefaultSave(): SaveData {
  return {
    schemaVersion: DEFAULT_SAVE.schemaVersion,
    researchData: DEFAULT_SAVE.researchData,
    unlockedUpgradeIds: [...DEFAULT_SAVE.unlockedUpgradeIds],
    bestSurvivalMs: DEFAULT_SAVE.bestSurvivalMs,
    bestDefeatedEnemies: DEFAULT_SAVE.bestDefeatedEnemies,
    settings: { ...DEFAULT_SAVE.settings },
  };
}

function normalizeUpgradeIds(value: unknown): UpgradeId[] {
  const ids = new Set<UpgradeId>(INITIAL_UNLOCKED_UPGRADE_IDS);

  if (!Array.isArray(value)) return [...ids];

  for (const id of value) {
    if (typeof id === "string" && isUpgradeId(id)) {
      ids.add(id);
    }
  }

  return [...ids];
}

function getNonNegativeSafeInteger(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : fallback;
}

function getBoundedSafeInteger(value: unknown, fallback: number, maximum: number): number {
  return typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= maximum
    ? value
    : fallback;
}

function getVolume(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1
    ? value
    : fallback;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isUpgradeId(value: string): value is UpgradeId {
  return (ALL_UPGRADE_IDS as readonly string[]).includes(value);
}
