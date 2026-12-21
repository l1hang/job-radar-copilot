import { DEFAULT_SETTINGS } from '../constants/defaults';
import type { AppSettings, BackupPayload, FunnelRecord } from '../types';

const SETTINGS_KEY = 'job_radar_settings_v1';
const FUNNEL_KEY = 'job_radar_funnel_v1';

function hasChromeStorage(): boolean {
  return typeof chrome !== 'undefined' && Boolean(chrome.storage?.local);
}

/** 读取应用配置（自动与默认值合并，防止升级缺字段） */
export async function loadSettings(): Promise<AppSettings> {
  let stored: Partial<AppSettings> | undefined;
  if (hasChromeStorage()) {
    const result = await chrome.storage.local.get(SETTINGS_KEY);
    stored = result[SETTINGS_KEY] as Partial<AppSettings> | undefined;
  } else {
    const raw = localStorage.getItem(SETTINGS_KEY);
    stored = raw ? (JSON.parse(raw) as Partial<AppSettings>) : undefined;
  }

  return {
    theme: stored?.theme ?? DEFAULT_SETTINGS.theme,
    resumeMarkdown: stored?.resumeMarkdown ?? DEFAULT_SETTINGS.resumeMarkdown,
    preferences: {
      ...DEFAULT_SETTINGS.preferences,
      ...(stored?.preferences ?? {}),
    },
    llm: {
      ...DEFAULT_SETTINGS.llm,
      ...(stored?.llm ?? {}),
    },
  };
}

/** 保存应用配置到本机 */
export async function saveSettings(settings: AppSettings): Promise<void> {
  const cloned = JSON.parse(JSON.stringify(settings)) as AppSettings;
  if (hasChromeStorage()) {
    await chrome.storage.local.set({ [SETTINGS_KEY]: cloned });
  } else {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(cloned));
  }
}

/** 读取本机求职漏斗记录（按更新时间倒序） */
export async function loadFunnelRecords(): Promise<FunnelRecord[]> {
  let records: FunnelRecord[] = [];
  if (hasChromeStorage()) {
    const result = await chrome.storage.local.get(FUNNEL_KEY);
    records = (result[FUNNEL_KEY] as FunnelRecord[] | undefined) ?? [];
  } else {
    const raw = localStorage.getItem(FUNNEL_KEY);
    records = raw ? (JSON.parse(raw) as FunnelRecord[]) : [];
  }
  return records.sort((a, b) => b.updatedAt - a.updatedAt);
}

/** 保存求职漏斗记录 */
export async function saveFunnelRecords(records: FunnelRecord[]): Promise<void> {
  const cloned = JSON.parse(JSON.stringify(records)) as FunnelRecord[];
  if (hasChromeStorage()) {
    await chrome.storage.local.set({ [FUNNEL_KEY]: cloned });
  } else {
    localStorage.setItem(FUNNEL_KEY, JSON.stringify(cloned));
  }
}

/** 构造跨浏览器（Edge ↔ Chrome）JSON 备份对象（默认不包含 API Key 以防误传） */
export function buildBackupPayload(
  settings: AppSettings,
  funnel: FunnelRecord[],
  includeApiKey = false,
): BackupPayload {
  const safeSettings: AppSettings = JSON.parse(JSON.stringify(settings));
  if (!includeApiKey) {
    safeSettings.llm.apiKey = '';
  }
  return {
    schemaVersion: 1,
    exportedAt: Date.now(),
    includesApiKey: includeApiKey,
    settings: safeSettings,
    funnel: JSON.parse(JSON.stringify(funnel)),
  };
}

/** 解析并校验导入的 JSON 备份文件 */
export function parseBackupPayload(rawJson: string): BackupPayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('备份文件不是合法的 JSON 格式。');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('备份文件结构无效。');
  }
  const obj = parsed as Partial<BackupPayload>;
  if (obj.schemaVersion !== 1 || !obj.settings || !Array.isArray(obj.funnel)) {
    throw new Error('备份文件版本不受支持或缺少必要字段（settings / funnel）。');
  }
  return obj as BackupPayload;
}
