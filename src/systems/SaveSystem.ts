import type { SaveWarningEvent, StarterWeaponId, UpgradeId } from "../core/types";
import { isStarterWeaponId } from "../data/starterWeapons";

export const SAVE_KEY = "neon-escape.save.v1";
export const SAVE_SCHEMA_VERSION = 2;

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
  parts: number;
  unlockedUpgradeIds: UpgradeId[];
  ownedStarterWeaponIds: StarterWeaponId[];
  equippedStarterWeaponId: StarterWeaponId | null;
  bestSurvivalMs: number;
  bestDefeatedEnemies: number;
  settings: SaveSettings;
}

export interface DeepReadonlySaveData {
  readonly schemaVersion: number;
  readonly parts: number;
  readonly unlockedUpgradeIds: readonly UpgradeId[];
  readonly ownedStarterWeaponIds: readonly StarterWeaponId[];
  readonly equippedStarterWeaponId: StarterWeaponId | null;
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
  parts: 100,
  unlockedUpgradeIds: [...INITIAL_UNLOCKED_UPGRADE_IDS],
  ownedStarterWeaponIds: [],
  equippedStarterWeaponId: null,
  bestSurvivalMs: 0,
  bestDefeatedEnemies: 0,
  settings: { volume: 0.7, muted: false, screenShake: true },
};

export const DEFAULT_SAVE: DeepReadonlySaveData = Object.freeze({
  ...DEFAULT_SAVE_TEMPLATE,
  unlockedUpgradeIds: Object.freeze([...DEFAULT_SAVE_TEMPLATE.unlockedUpgradeIds]),
  ownedStarterWeaponIds: Object.freeze([...DEFAULT_SAVE_TEMPLATE.ownedStarterWeaponIds]),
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
    return parseSave(JSON.parse(rawSave));
  } catch {
    return createDefaultSave();
  }
}

export function writeSave(storage: StorageLike, data: SaveData): SaveWriteResult {
  const normalizedSave = parseSave(data);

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

function parseSave(value: unknown): SaveData {
  if (!isRecord(value)) return createDefaultSave();
  if (value.schemaVersion === 1) return migrateVersion1(value);
  if (value.schemaVersion === SAVE_SCHEMA_VERSION) return normalizeVersion2(value);
  return createDefaultSave();
}

function migrateVersion1(value: Record<string, unknown>): SaveData {
  const migratedParts = getNonNegativeSafeInteger(value.researchData, 0);

  return normalizeVersion2({
    ...value,
    schemaVersion: SAVE_SCHEMA_VERSION,
    parts: Math.max(100, migratedParts),
    ownedStarterWeaponIds: [],
    equippedStarterWeaponId: null,
  });
}

function normalizeVersion2(value: Record<string, unknown>): SaveData {
  const defaults = createDefaultSave();
  const settings = isRecord(value.settings) ? value.settings : {};
  const ownedStarterWeaponIds = normalizeStarterWeaponIds(value.ownedStarterWeaponIds);
  const equippedStarterWeaponId = isStarterWeaponId(value.equippedStarterWeaponId)
    && ownedStarterWeaponIds.includes(value.equippedStarterWeaponId)
    ? value.equippedStarterWeaponId
    : null;

  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    parts: getNonNegativeSafeInteger(value.parts, defaults.parts),
    unlockedUpgradeIds: normalizeUpgradeIds(value.unlockedUpgradeIds),
    ownedStarterWeaponIds,
    equippedStarterWeaponId,
    bestSurvivalMs: getNonNegativeSafeInteger(value.bestSurvivalMs, defaults.bestSurvivalMs),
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
    parts: DEFAULT_SAVE.parts,
    unlockedUpgradeIds: [...DEFAULT_SAVE.unlockedUpgradeIds],
    ownedStarterWeaponIds: [...DEFAULT_SAVE.ownedStarterWeaponIds],
    equippedStarterWeaponId: DEFAULT_SAVE.equippedStarterWeaponId,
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

function normalizeStarterWeaponIds(value: unknown): StarterWeaponId[] {
  if (!Array.isArray(value)) return [];

  const ids = new Set<StarterWeaponId>();
  for (const id of value) {
    if (isStarterWeaponId(id)) ids.add(id);
  }
  return [...ids];
}

function getNonNegativeSafeInteger(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : fallback;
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
