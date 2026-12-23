<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { BriefcaseBusiness, Moon, Radar, SlidersHorizontal, Sun } from 'lucide-vue-next';
import FunnelTab from '../../src/components/FunnelTab.vue';
import RadarTab from '../../src/components/RadarTab.vue';
import SettingsTab from '../../src/components/SettingsTab.vue';
import { DEFAULT_SETTINGS } from '../../src/constants/defaults';
import { detectJobSource } from '../../src/core/adapters';
import { applyChatSyncSignals, upsertGreetedJob } from '../../src/core/funnelSync';
import { analyzeJobWithLlm, batchScreenJobListWithLlm } from '../../src/core/llmClient';
import { evaluateJobList, evaluateLocalRules } from '../../src/core/ruleEngine';
import { getSiteProfile } from '../../src/core/siteConfig';
import {
  loadFunnelRecords,
  loadSettings,
  saveFunnelRecords,
  saveSettings,
} from '../../src/core/storage';
import type {
  AiAnalysisResult,
  AppSettings,
  BatchScreenItem,
  FunnelRecord,
  FunnelStatus,
  JobListItem,
  JobPosting,
  JobSource,
  RuntimeMessage,
} from '../../src/types';

type TabKey = 'radar' | 'funnel' | 'settings';

const activeTab = ref<TabKey>('radar');
const activeSite = ref<JobSource | null>(null);
const settings = ref<AppSettings>(JSON.parse(JSON.stringify(DEFAULT_SETTINGS)));
const funnel = ref<FunnelRecord[]>([]);

const currentSiteProfile = computed(() => getSiteProfile(activeSite.value));

const activeSiteFunnelCount = computed(() => {
  if (!activeSite.value || activeSite.value === 'manual') {
    return funnel.value.length;
  }
  return funnel.value.filter((r) => r.job.source === activeSite.value).length;
});

const currentJob = ref<JobPosting | null>(null);
const rawJobList = ref<JobListItem[]>([]);
const batchAiMap = ref<Record<string, BatchScreenItem>>({});
const aiResult = ref<AiAnalysisResult | null>(null);

const analyzing = ref(false);
const batchScreening = ref(false);
const errorMsg = ref('');
const batchErrorMsg = ref('');
const extractHint = ref('');
const toastMsg = ref('');

let toastTimer: ReturnType<typeof setTimeout> | null = null;
let activeAbortController: AbortController | null = null;
let batchAbortController: AbortController | null = null;

function showToast(msg: string) {
  toastMsg.value = msg;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastMsg.value = '';
  }, 3600);
}

const localRule = computed(() => {
  if (!currentJob.value) return null;
  return evaluateLocalRules(currentJob.value, settings.value.preferences);
});

const evaluatedJobList = computed(() => {
  const scored = evaluateJobList(rawJobList.value, settings.value.preferences);
  return scored.map((it) => ({
    ...it,
    batchAi: batchAiMap.value[it.id],
  }));
});

const isSavedInFunnel = computed(() => {
  if (!currentJob.value) return false;
  return funnel.value.some((r) => r.job.id === currentJob.value?.id);
});

function applyTheme(theme: 'light' | 'dark') {
  document.documentElement.classList.toggle('theme-dark', theme === 'dark');
}

async function toggleTheme() {
  settings.value.theme = settings.value.theme === 'light' ? 'dark' : 'light';
  applyTheme(settings.value.theme);
  await saveSettings(settings.value);
}

/** 从当前活跃标签页只读拉取岗位详情 + 整页岗位列表 */
async function extractFromActiveTab() {
  extractHint.value = '';
  errorMsg.value = '';
  batchErrorMsg.value = '';
  if (typeof chrome === 'undefined' || !chrome.tabs?.query) {
    extractHint.value = '当前非扩展运行环境，请使用「粘贴」模式体验。';
    return;
  }

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) {
      extractHint.value = '未找到活跃标签页。';
      return;
    }

    const detected = tab.url ? detectJobSource(tab.url) : 'manual';
    const nextSite: JobSource | null = detected === 'manual' ? null : detected;
    if (activeSite.value !== nextSite) {
      activeSite.value = nextSite;
      // 跨平台切换标签页时清空旧平台列表与缓存，确保各招聘网站互不串台
      rawJobList.value = [];
      batchAiMap.value = {};
      currentJob.value = null;
      aiResult.value = null;
    }

    const [detailResp, listResp] = await Promise.all([
      chrome.tabs.sendMessage(tab.id, {
        type: 'EXTRACT_ACTIVE_JOB',
      } satisfies RuntimeMessage) as Promise<RuntimeMessage | undefined>,
      chrome.tabs.sendMessage(tab.id, {
        type: 'EXTRACT_JOB_LIST',
      } satisfies RuntimeMessage) as Promise<RuntimeMessage | undefined>,
    ]);

    if (listResp?.type === 'JOB_LIST_EXTRACTED') {
      rawJobList.value = listResp.payload;
    }

    if (detailResp?.type === 'JOB_EXTRACTED' && detailResp.payload) {
      setIncomingJob(detailResp.payload);
    } else {
      // 若当前切到了没有详情的列表页（如从猎聘详情新标签页切回列表页），清空旧详情避免误导
      if (rawJobList.value.length > 0 && currentJob.value?.source === nextSite) {
        currentJob.value = null;
        aiResult.value = null;
      }
      if (rawJobList.value.length === 0) {
        extractHint.value =
          (detailResp?.type === 'JOB_EXTRACTED' && detailResp.reason) ||
          getSiteProfile(nextSite).emptyDetailHint;
      }
    }
  } catch {
    extractHint.value =
      '当前页面尚未注入只读监听器（可能刚更新插件尚未刷新该招聘网页）。刷新岗位页后点击「刷新」即可。';
  }
}

async function handleHighlightItem(item: JobListItem) {
  if (typeof chrome === 'undefined' || !chrome.tabs?.query) return;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) return;
    await chrome.tabs.sendMessage(tab.id, {
      type: 'HIGHLIGHT_LIST_ITEM',
      domIndex: item.domIndex,
      title: item.title,
    } satisfies RuntimeMessage);
  } catch {
    // 忽略标签页已切换的情况
  }
}

function setIncomingJob(job: JobPosting) {
  if (currentJob.value?.id === job.id) return;
  cancelAnalyze();
  currentJob.value = job;
  errorMsg.value = '';
  const existing = funnel.value.find((r) => r.job.id === job.id);
  aiResult.value = existing?.aiResult ?? null;
}

function cancelAnalyze() {
  if (activeAbortController) {
    activeAbortController.abort();
    activeAbortController = null;
  }
  analyzing.value = false;
}

async function handleAnalyze() {
  if (!currentJob.value || !localRule.value) return;
  cancelAnalyze();
  analyzing.value = true;
  errorMsg.value = '';
  activeAbortController = new AbortController();

  try {
    const result = await analyzeJobWithLlm({
      job: currentJob.value,
      localRule: localRule.value,
      resumeMarkdown: settings.value.resumeMarkdown,
      preferences: settings.value.preferences,
      llm: settings.value.llm,
      signal: activeAbortController.signal,
    });
    aiResult.value = result;

    const idx = funnel.value.findIndex((r) => r.job.id === currentJob.value?.id);
    if (idx !== -1) {
      funnel.value[idx] = {
        ...funnel.value[idx],
        aiResult: result,
        updatedAt: Date.now(),
      };
      await saveFunnelRecords(funnel.value);
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return;
    errorMsg.value = err instanceof Error ? err.message : String(err);
  } finally {
    analyzing.value = false;
    activeAbortController = null;
  }
}

async function handleBatchScreen() {
  const candidates = evaluatedJobList.value.filter(
    (it) => it.localRule?.outsourcingRisk !== 'high' && !it.localRule?.salaryWarning,
  );
  const targets = candidates.length > 0 ? candidates : evaluatedJobList.value;
  if (targets.length === 0) return;

  if (batchAbortController) batchAbortController.abort();
  batchAbortController = new AbortController();
  batchScreening.value = true;
  batchErrorMsg.value = '';

  try {
    const resMap = await batchScreenJobListWithLlm({
      items: targets,
      resumeMarkdown: settings.value.resumeMarkdown,
      preferences: settings.value.preferences,
      llm: settings.value.llm,
      signal: batchAbortController.signal,
    });
    batchAiMap.value = { ...batchAiMap.value, ...resMap };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return;
    batchErrorMsg.value = err instanceof Error ? err.message : String(err);
  } finally {
    batchScreening.value = false;
    batchAbortController = null;
  }
}

async function handleSaveFunnel() {
  if (!currentJob.value || !localRule.value) return;
  const idx = funnel.value.findIndex((r) => r.job.id === currentJob.value?.id);
  const record: FunnelRecord = {
    job: currentJob.value,
    localRule: localRule.value,
    aiResult: aiResult.value ?? undefined,
    status: idx !== -1 ? funnel.value[idx].status : 'saved',
    note: idx !== -1 ? funnel.value[idx].note : undefined,
    updatedAt: Date.now(),
  };
  if (idx !== -1) {
    funnel.value[idx] = record;
  } else {
    funnel.value.unshift(record);
  }
  await saveFunnelRecords(funnel.value);
}

async function handleUpdateFunnelStatus(id: string, status: FunnelStatus) {
  const idx = funnel.value.findIndex((r) => r.job.id === id);
  if (idx === -1) return;
  funnel.value[idx] = { ...funnel.value[idx], status, updatedAt: Date.now() };
  await saveFunnelRecords(funnel.value);
}

async function handleUpdateFunnelNote(id: string, note: string) {
  const idx = funnel.value.findIndex((r) => r.job.id === id);
  if (idx === -1) return;
  funnel.value[idx] = { ...funnel.value[idx], note, updatedAt: Date.now() };
  await saveFunnelRecords(funnel.value);
}

async function handleDeleteFunnel(id: string) {
  funnel.value = funnel.value.filter((r) => r.job.id !== id);
  await saveFunnelRecords(funnel.value);
}

async function handleSaveSettings(next: AppSettings) {
  settings.value = next;
  applyTheme(next.theme);
  await saveSettings(next);
}

async function handleImportBackup(nextSettings: AppSettings, nextFunnel: FunnelRecord[]) {
  settings.value = nextSettings;
  funnel.value = nextFunnel;
  applyTheme(nextSettings.theme);
  await saveSettings(nextSettings);
  await saveFunnelRecords(nextFunnel);
}

const onRuntimeMessage = (message: RuntimeMessage) => {
  if (message?.type === 'PAGE_JOB_UPDATED' && message.payload) {
    setIncomingJob(message.payload);
  } else if (message?.type === 'PAGE_LIST_UPDATED' && Array.isArray(message.payload)) {
    rawJobList.value = message.payload;
  } else if (message?.type === 'USER_GREETED_JOB' && message.payload) {
    const job = message.payload;
    const action = message.action ?? 'start_chat';
    const rule = evaluateLocalRules(job, settings.value.preferences);
    const matchedAi = currentJob.value?.id === job.id ? aiResult.value : null;
    const { records: nextRecords, changed } = upsertGreetedJob(
      funnel.value,
      job,
      rule,
      matchedAi,
      action,
    );
    if (changed) {
      funnel.value = nextRecords;
      void saveFunnelRecords(nextRecords);
      const siteName = getSiteProfile(job.source).label;
      const label =
        action === 'switch_job'
          ? '换岗沟通已收录'
          : action === 'continue_chat'
            ? '历史沟通已补录'
            : '已自动收录';
      showToast(`【${siteName}】${label}「${job.title}」→ 已打招呼`);
    }
  } else if (message?.type === 'CHAT_STATUS_SIGNALS' && Array.isArray(message.payload)) {
    const { records: nextRecords, updatedCount } = applyChatSyncSignals(
      funnel.value,
      message.payload,
    );
    if (updatedCount > 0) {
      funnel.value = nextRecords;
      void saveFunnelRecords(nextRecords);
      showToast(`消息页已自动同步 ${updatedCount} 条岗位状态`);
    }
  }
};

const onStorageChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
  if (area === 'local' && changes.job_radar_funnel_v1?.newValue) {
    funnel.value = [...(changes.job_radar_funnel_v1.newValue as FunnelRecord[])].sort(
      (a, b) => b.updatedAt - a.updatedAt,
    );
  }
};

const onTabActivated = () => {
  void extractFromActiveTab();
};

const onTabUpdated = (
  _tabId: number,
  changeInfo: { status?: string },
  tab: chrome.tabs.Tab,
) => {
  if (tab.active && changeInfo.status === 'complete') {
    void extractFromActiveTab();
  }
};

onMounted(async () => {
  settings.value = await loadSettings();
  funnel.value = await loadFunnelRecords();
  applyTheme(settings.value.theme);

  if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener(onRuntimeMessage);
  }
  if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener(onStorageChanged);
  }
  if (typeof chrome !== 'undefined' && chrome.tabs?.onActivated) {
    chrome.tabs.onActivated.addListener(onTabActivated);
  }
  if (typeof chrome !== 'undefined' && chrome.tabs?.onUpdated) {
    chrome.tabs.onUpdated.addListener(onTabUpdated);
  }
  await extractFromActiveTab();
});

onUnmounted(() => {
  cancelAnalyze();
  if (toastTimer) clearTimeout(toastTimer);
  if (batchAbortController) batchAbortController.abort();
  if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
    chrome.runtime.onMessage.removeListener(onRuntimeMessage);
  }
  if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
    chrome.storage.onChanged.removeListener(onStorageChanged);
  }
  if (typeof chrome !== 'undefined' && chrome.tabs?.onActivated) {
    chrome.tabs.onActivated.removeListener(onTabActivated);
  }
  if (typeof chrome !== 'undefined' && chrome.tabs?.onUpdated) {
    chrome.tabs.onUpdated.removeListener(onTabUpdated);
  }
});
</script>

<template>
  <div class="h-full flex flex-col">
    <!-- 顶部品牌与主题栏 -->
    <header
      class="shrink-0 px-3.5 py-2.5 flex items-center justify-between border-b"
      style="background-color: var(--bg-card); border-color: var(--border-card)"
    >
      <div class="flex items-center gap-2 min-w-0">
        <div
          class="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
          style="background-color: var(--accent-soft); color: var(--accent-text)"
        >
          <Radar class="w-4 h-4" />
        </div>
        <div class="min-w-0">
          <div class="text-xs font-bold leading-tight truncate">Job Radar Copilot</div>
          <div class="text-[10px]" style="color: var(--text-muted)">
            零点击合规辅助 · 100% 本地隐私
          </div>
        </div>
      </div>

      <div class="flex items-center gap-1.5 shrink-0">
        <span
          v-if="activeSite"
          class="px-2 py-0.5 rounded-full text-[10px] font-semibold"
          :style="{
            backgroundColor: currentSiteProfile.badgeBg,
            color: currentSiteProfile.badgeColor,
          }"
        >
          {{ currentSiteProfile.modeName }}
        </span>
        <button
          class="w-7 h-7 rounded-lg flex items-center justify-center jr-subtle hover:opacity-80 cursor-pointer"
          style="color: var(--text-secondary)"
          :title="settings.theme === 'light' ? '切换极客暗夜模式（方案 B）' : '切换极简浅色模式（方案 A）'"
          @click="toggleTheme"
        >
          <Moon v-if="settings.theme === 'light'" class="w-3.5 h-3.5" />
          <Sun v-else class="w-3.5 h-3.5" />
        </button>
      </div>
    </header>

    <!-- 自动同步轻提示 Toast -->
    <div
      v-if="toastMsg"
      class="shrink-0 px-3 py-1.5 text-[11px] font-medium text-white text-center"
      style="background-color: var(--score-high)"
    >
      {{ toastMsg }}
    </div>

    <!-- 主内容滚动区 -->
    <main class="flex-1 overflow-y-auto px-3 py-3">
      <RadarTab
        v-if="activeTab === 'radar'"
        :active-site="activeSite"
        :job="currentJob"
        :job-list="evaluatedJobList"
        :local-rule="localRule"
        :ai-result="aiResult"
        :analyzing="analyzing"
        :batch-screening="batchScreening"
        :batch-error-msg="batchErrorMsg"
        :error-msg="errorMsg"
        :extract-hint="extractHint"
        :is-saved-in-funnel="isSavedInFunnel"
        :has-api-key="Boolean(settings.llm.apiKey.trim())"
        @refresh-page="extractFromActiveTab"
        @analyze="handleAnalyze"
        @cancel-analyze="cancelAnalyze"
        @batch-screen="handleBatchScreen"
        @highlight-item="handleHighlightItem"
        @save-funnel="handleSaveFunnel"
        @manual-job="setIncomingJob"
        @goto-settings="activeTab = 'settings'"
      />

      <FunnelTab
        v-else-if="activeTab === 'funnel'"
        :active-site="activeSite"
        :records="funnel"
        @update-status="handleUpdateFunnelStatus"
        @update-note="handleUpdateFunnelNote"
        @delete-record="handleDeleteFunnel"
      />

      <SettingsTab
        v-else
        :settings="settings"
        :funnel="funnel"
        @save-settings="handleSaveSettings"
        @import-backup="handleImportBackup"
      />
    </main>

    <!-- 底部 3-Tab 导航栏 -->
    <nav
      class="shrink-0 grid grid-cols-3 border-t py-1.5 px-2"
      style="background-color: var(--bg-card); border-color: var(--border-card)"
    >
      <button
        class="flex flex-col items-center gap-0.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer"
        :style="activeTab === 'radar' ? { color: 'var(--accent-text)', backgroundColor: 'var(--accent-soft)' } : { color: 'var(--text-muted)' }"
        @click="activeTab = 'radar'"
      >
        <Radar class="w-4 h-4" />
        <span>岗位雷达</span>
      </button>

      <button
        class="flex flex-col items-center gap-0.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer"
        :style="activeTab === 'funnel' ? { color: 'var(--accent-text)', backgroundColor: 'var(--accent-soft)' } : { color: 'var(--text-muted)' }"
        @click="activeTab = 'funnel'"
      >
        <BriefcaseBusiness class="w-4 h-4" />
        <span>{{ activeSite ? `${currentSiteProfile.label}漏斗` : '投递漏斗' }} ({{ activeSiteFunnelCount }})</span>
      </button>

      <button
        class="flex flex-col items-center gap-0.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer"
        :style="activeTab === 'settings' ? { color: 'var(--accent-text)', backgroundColor: 'var(--accent-soft)' } : { color: 'var(--text-muted)' }"
        @click="activeTab = 'settings'"
      >
        <SlidersHorizontal class="w-4 h-4" />
        <span>简历配置</span>
      </button>
    </nav>
  </div>
</template>
