<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
  AlertTriangle,
  BookmarkCheck,
  BookmarkPlus,
  Check,
  ClipboardPaste,
  Copy,
  Crosshair,
  ExternalLink,
  ListFilter,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-vue-next';
import { buildJobPosting } from '../core/adapters';
import { getSiteProfile } from '../core/siteConfig';
import type { AiAnalysisResult, JobListItem, JobPosting, JobSource, LocalRuleResult } from '../types';

const props = defineProps<{
  activeSite: JobSource | null;
  job: JobPosting | null;
  jobList: JobListItem[];
  localRule: LocalRuleResult | null;
  aiResult: AiAnalysisResult | null;
  analyzing: boolean;
  batchScreening: boolean;
  batchErrorMsg: string;
  errorMsg: string;
  extractHint: string;
  isSavedInFunnel: boolean;
  hasApiKey: boolean;
}>();

const siteProfile = computed(() => getSiteProfile(props.activeSite));

const emit = defineEmits<{
  (e: 'refresh-page'): void;
  (e: 'analyze'): void;
  (e: 'cancel-analyze'): void;
  (e: 'batch-screen'): void;
  (e: 'highlight-item', item: JobListItem): void;
  (e: 'save-funnel'): void;
  (e: 'manual-job', job: JobPosting): void;
  (e: 'goto-settings'): void;
}>();

const mode = ref<'list' | 'detail' | 'manual'>('list');
const onlyQualified = ref(true);
const greetingStyle = ref<'technical' | 'concise'>('technical');
const editableGreeting = ref('');
const copied = ref(false);

// 万能粘贴表单状态
const manualTitle = ref('');
const manualCompany = ref('');
const manualSalary = ref('');
const manualCity = ref('');
const manualJd = ref('');

// 智能视图联动：
// 1. 切到猎聘/拉勾独立详情页（无列表但有完整 JD）时，自动切到「当前岗位」精析
// 2. 从独立详情页切回列表页（有列表但无详情）时，自动切回「本页列表」
watch(
  () => [props.jobList.length, Boolean(props.job)] as const,
  ([listLen, hasJob]) => {
    if (mode.value === 'manual') return;
    if (listLen === 0 && hasJob) {
      mode.value = 'detail';
    } else if (listLen > 0 && !hasJob) {
      mode.value = 'list';
    }
  },
  { immediate: true },
);

watch(
  [() => props.aiResult, greetingStyle],
  ([res, style]) => {
    if (res) {
      editableGreeting.value = res.greetings[style];
    } else {
      editableGreeting.value = '';
    }
  },
  { immediate: true },
);

const filteredList = computed(() => {
  const base = onlyQualified.value
    ? props.jobList.filter(
        (it) =>
          it.localRule?.outsourcingRisk !== 'high' &&
          !it.localRule?.salaryWarning &&
          it.batchAi?.tier !== 'skip',
      )
    : props.jobList;

  // 若已跑 AI 整页批量初筛，优先把 top 排最前面
  const tierWeight = (t?: 'top' | 'maybe' | 'skip') => (t === 'top' ? 2 : t === 'maybe' ? 1 : t === 'skip' ? -1 : 0);
  return [...base].sort((a, b) => tierWeight(b.batchAi?.tier) - tierWeight(a.batchAi?.tier));
});

const sourceLabel = computed(() => {
  switch (props.job?.source) {
    case 'boss':
      return 'Boss直聘';
    case 'liepin':
      return '猎聘';
    case 'lagou':
      return '拉勾';
    case 'manual':
      return '手动粘贴';
    default:
      return '未感知';
  }
});

const scoreColor = computed(() => {
  const s = props.aiResult?.score ?? 0;
  if (s >= 80) return 'var(--score-high)';
  if (s >= 60) return 'var(--score-mid)';
  if (s >= 40) return 'var(--score-warn)';
  return 'var(--score-danger)';
});

const verdictText = computed(() => {
  switch (props.aiResult?.verdict) {
    case 'strong_recommend':
      return '强烈推荐';
    case 'worth_trying':
      return '值得沟通';
    case 'cautious':
      return '谨慎投递';
    case 'skip':
      return '建议跳过';
    default:
      return '';
  }
});

const ringDashOffset = computed(() => {
  const score = props.aiResult?.score ?? 0;
  const circumference = 2 * Math.PI * 26;
  return circumference - (score / 100) * circumference;
});

async function copyGreeting() {
  if (!editableGreeting.value.trim()) return;
  try {
    await navigator.clipboard.writeText(editableGreeting.value.trim());
    copied.value = true;
    setTimeout(() => {
      copied.value = false;
    }, 1800);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = editableGreeting.value.trim();
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    copied.value = true;
    setTimeout(() => {
      copied.value = false;
    }, 1800);
  }
}

function submitManualJob() {
  if (!manualJd.value.trim() || manualJd.value.trim().length < 15) return;
  const job = buildJobPosting({
    source: 'manual',
    url: 'manual://paste',
    title: manualTitle.value.trim() || '自定义粘贴岗位',
    company: manualCompany.value.trim() || '未填公司',
    salary: manualSalary.value.trim() || '薪资面议',
    city: manualCity.value.trim() || '不限',
    jdText: manualJd.value.trim(),
  });
  emit('manual-job', job);
  mode.value = 'detail';
}
</script>

<template>
  <div class="space-y-3 pb-4">
    <!-- 顶部 3 视图切换 + 刷新 -->
    <div class="flex items-center justify-between gap-1.5">
      <div class="inline-flex rounded-lg p-0.5 jr-subtle border" style="border-color: var(--border-card)">
        <button
          class="px-2 py-1 rounded-md text-[11px] font-medium transition-colors flex items-center gap-1 cursor-pointer"
          :style="mode === 'list' ? { backgroundColor: 'var(--bg-card)', color: 'var(--text-primary)' } : { color: 'var(--text-muted)' }"
          @click="mode = 'list'"
        >
          <ListFilter class="w-3 h-3" />
          本页列表 ({{ jobList.length }})
        </button>
        <button
          class="px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer"
          :style="mode === 'detail' ? { backgroundColor: 'var(--bg-card)', color: 'var(--text-primary)' } : { color: 'var(--text-muted)' }"
          @click="mode = 'detail'"
        >
          当前岗位
        </button>
        <button
          class="px-2 py-1 rounded-md text-[11px] font-medium transition-colors flex items-center gap-1 cursor-pointer"
          :style="mode === 'manual' ? { backgroundColor: 'var(--bg-card)', color: 'var(--text-primary)' } : { color: 'var(--text-muted)' }"
          @click="mode = 'manual'"
        >
          <ClipboardPaste class="w-3 h-3" />
          粘贴
        </button>
      </div>

      <button
        v-if="mode !== 'manual'"
        class="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium jr-card hover:opacity-85 cursor-pointer shrink-0"
        style="color: var(--text-secondary)"
        title="重新读取当前页列表与岗位"
        @click="emit('refresh-page')"
      >
        <RefreshCw class="w-3 h-3" />
        刷新
      </button>
    </div>

    <!-- ==================== 视图 1：本页列表雷达（整页初筛） ==================== -->
    <template v-if="mode === 'list'">
      <div v-if="jobList.length === 0" class="jr-card p-5 text-center space-y-2">
        <div class="text-xs font-semibold">暂未扫描到本页岗位列表</div>
        <p class="text-[11px] leading-relaxed" style="color: var(--text-muted)">
          {{ siteProfile.emptyListHint }}
        </p>
        <div class="flex justify-center gap-2 pt-1">
          <button class="jr-btn-primary px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer" @click="emit('refresh-page')">
            扫描当前页列表
          </button>
          <button v-if="job" class="jr-card px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer" @click="mode = 'detail'">
            查看当前岗位
          </button>
        </div>
      </div>

      <template v-else>
        <!-- 本页筛选控制条 -->
        <div class="jr-card p-2.5 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <label class="flex items-center gap-1.5 text-[11px] font-medium cursor-pointer" style="color: var(--text-secondary)">
              <input v-model="onlyQualified" type="checkbox" class="rounded" />
              仅看达标岗（筛出 {{ filteredList.length }} / 共 {{ jobList.length }} 岗）
            </label>
            <span class="text-[10px]" style="color: var(--text-muted)">翻页/滚屏自动刷新</span>
          </div>

          <button
            v-if="hasApiKey"
            class="jr-btn-primary w-full py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            :disabled="batchScreening || filteredList.length === 0"
            @click="emit('batch-screen')"
          >
            <Sparkles class="w-3.5 h-3.5" :class="{ 'animate-spin': batchScreening }" />
            {{ batchScreening ? 'AI 正在批量初筛本页岗位...' : 'AI 整页批量初筛（1 次请求挑出 Top 岗）' }}
          </button>
          <div v-else class="flex items-center justify-between text-[11px]" style="color: var(--text-muted)">
            <span>已按本地 0ms 规则排序（配 Key 可开 AI 批量初筛）</span>
            <button class="underline cursor-pointer" style="color: var(--accent-text)" @click="emit('goto-settings')">
              去配置
            </button>
          </div>

          <div
            class="text-[10px] px-2 py-1 rounded-md"
            :style="{ backgroundColor: siteProfile.badgeBg, color: siteProfile.badgeColor }"
          >
            {{ siteProfile.listInteractionHint }}
          </div>
        </div>

        <div
          v-if="batchErrorMsg"
          class="jr-card p-2.5 flex items-start gap-2 text-xs"
          style="border-color: var(--score-danger); color: var(--score-danger)"
        >
          <XCircle class="w-4 h-4 shrink-0 mt-0.5" />
          <span>{{ batchErrorMsg }}</span>
        </div>

        <!-- 筛选结果列表 -->
        <div v-if="filteredList.length === 0" class="jr-card p-4 text-center text-xs" style="color: var(--text-muted)">
          本页岗位均未达到你的薪资底线或命中外包预警，可取消勾选「仅看达标岗」查看全部，或直接翻到下一页。
        </div>

        <div v-else class="space-y-2">
          <div
            v-for="item in filteredList"
            :key="item.id"
            class="jr-card p-3 space-y-1.5 transition-all"
            :style="item.batchAi?.tier === 'top' ? { borderColor: 'var(--score-high)' } : {}"
          >
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1.5">
                  <span class="text-xs font-bold truncate" :title="item.title">{{ item.title }}</span>
                  <span
                    v-if="item.batchAi?.tier === 'top'"
                    class="shrink-0 px-1.5 py-0.5 rounded text-[10px] font-bold text-white"
                    style="background-color: var(--score-high)"
                  >
                    AI 首选
                  </span>
                  <span
                    v-else-if="item.batchAi?.tier === 'maybe'"
                    class="shrink-0 px-1.5 py-0.5 rounded text-[10px] font-medium"
                    style="background-color: var(--accent-soft); color: var(--accent-text)"
                  >
                    可看看
                  </span>
                </div>
                <div class="text-[11px] mt-0.5 flex flex-wrap items-center gap-x-1.5" style="color: var(--text-secondary)">
                  <span class="font-semibold" style="color: var(--accent-text)">{{ item.salary }}</span>
                  <span>· {{ item.company }}</span>
                  <span>· {{ item.city }}</span>
                </div>
              </div>

              <div class="shrink-0 flex items-center gap-1">
                <a
                  v-if="item.url"
                  :href="item.url"
                  target="_blank"
                  class="inline-flex items-center gap-0.5 px-1.5 py-1 rounded-lg text-[11px] font-medium jr-subtle hover:opacity-85"
                  style="color: var(--text-secondary)"
                  title="在新标签页打开该岗位详情（侧栏将自动精析）"
                >
                  详情
                  <ExternalLink class="w-3 h-3" />
                </a>
                <button
                  class="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium jr-subtle hover:opacity-85 cursor-pointer"
                  style="color: var(--accent-text)"
                  title="在左侧网页高亮定位该岗位"
                  @click="emit('highlight-item', item)"
                >
                  <Crosshair class="w-3 h-3" />
                  定位
                </button>
              </div>
            </div>

            <!-- AI 批量初筛一句理由 -->
            <div
              v-if="item.batchAi"
              class="text-[11px] px-2 py-1 rounded-md jr-subtle"
              style="color: var(--text-secondary)"
            >
              AI 初筛：{{ item.batchAi.reason }}
            </div>

            <!-- 本地规则命中标签 -->
            <div class="flex flex-wrap items-center gap-1">
              <span
                v-if="item.alreadyChatted"
                class="px-1.5 py-0.5 rounded text-[10px] font-medium"
                style="background-color: var(--accent-soft); color: var(--accent-text)"
              >
                已聊过
              </span>
              <span
                v-if="item.localRule?.outsourcingRisk === 'high'"
                class="px-1.5 py-0.5 rounded text-[10px] font-medium"
                style="background-color: rgba(220,38,38,0.14); color: var(--score-danger)"
              >
                外包预警
              </span>
              <span
                v-else-if="item.localRule?.outsourcingRisk === 'suspected'"
                class="px-1.5 py-0.5 rounded text-[10px] font-medium"
                style="background-color: rgba(217,119,6,0.14); color: var(--score-warn)"
              >
                待核查
              </span>
              <span
                v-if="item.localRule?.salaryWarning"
                class="px-1.5 py-0.5 rounded text-[10px]"
                style="background-color: rgba(217,119,6,0.12); color: var(--score-warn)"
              >
                薪资偏低
              </span>
              <span
                v-for="sk in (item.localRule?.matchedSkills || []).slice(0, 4)"
                :key="sk"
                class="px-1.5 py-0.5 rounded text-[10px] font-medium"
                style="background-color: rgba(16,185,129,0.12); color: var(--score-high)"
              >
                {{ sk }}
              </span>
              <span
                v-for="t in item.tags.slice(0, 3)"
                :key="t"
                class="px-1.5 py-0.5 rounded text-[10px] jr-subtle"
                style="color: var(--text-muted)"
              >
                {{ t }}
              </span>
            </div>
          </div>
        </div>
      </template>
    </template>

    <!-- ==================== 视图 2：万能粘贴模式 ==================== -->
    <div v-else-if="mode === 'manual'" class="jr-card p-3 space-y-2.5">
      <div class="text-xs font-semibold">粘贴任意招聘网站或内推 JD</div>
      <div class="grid grid-cols-2 gap-2">
        <input v-model="manualTitle" class="jr-input px-2.5 py-1.5 text-xs" placeholder="岗位名（如 AI 全栈）" />
        <input v-model="manualCompany" class="jr-input px-2.5 py-1.5 text-xs" placeholder="公司名（可选）" />
        <input v-model="manualSalary" class="jr-input px-2.5 py-1.5 text-xs" placeholder="薪资（如 25-40K）" />
        <input v-model="manualCity" class="jr-input px-2.5 py-1.5 text-xs" placeholder="城市（如 成都）" />
      </div>
      <textarea
        v-model="manualJd"
        rows="6"
        class="jr-input w-full p-2.5 text-xs resize-none"
        placeholder="粘贴完整岗位职责与任职要求（至少 15 字）..."
      />
      <button
        class="jr-btn-primary w-full py-2 rounded-lg text-xs font-medium cursor-pointer"
        :disabled="manualJd.trim().length < 15"
        @click="submitManualJob"
      >
        载入岗位并开始精析
      </button>
    </div>

    <!-- ==================== 视图 3：当前岗位精析 ==================== -->
    <template v-else>
      <div v-if="!job" class="jr-card p-5 text-center space-y-2.5">
        <div class="text-sm font-semibold">暂未感知到当前岗位详情</div>
        <p class="text-xs leading-relaxed" style="color: var(--text-muted)">
          {{ extractHint || '请在左侧网页点击选中一个具体岗位，或先切回「本页列表」挑选。' }}
        </p>
        <div class="flex justify-center gap-2 pt-1">
          <button
            class="jr-btn-primary px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
            @click="emit('refresh-page')"
          >
            立即读取当前页
          </button>
          <button
            class="jr-card px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
            @click="mode = 'manual'"
          >
            手动粘贴 JD
          </button>
        </div>
      </div>

      <template v-else>
        <!-- 1. 岗位摘要卡 -->
        <div class="jr-card p-3.5 space-y-2">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <h2 class="text-sm font-bold leading-snug truncate" :title="job.title">{{ job.title }}</h2>
              <div class="text-xs mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5" style="color: var(--text-secondary)">
                <span class="font-semibold" style="color: var(--accent-text)">{{ job.salary }}</span>
                <span>· {{ job.city }}</span>
                <span>· {{ job.company }}</span>
                <span v-if="job.companyScale">({{ job.companyScale }})</span>
              </div>
            </div>
            <span
              class="shrink-0 px-2 py-0.5 rounded-full text-[11px] font-medium"
              style="background-color: var(--accent-soft); color: var(--accent-text)"
            >
              {{ sourceLabel }}
            </span>
          </div>

          <!-- 本地 0ms 规则预筛条 -->
          <div v-if="localRule" class="pt-2 border-t space-y-2" style="border-color: var(--border-card)">
            <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span
                v-if="job.hrActiveText"
                class="px-2 py-0.5 rounded-full font-medium"
                :style="
                  localRule.hrActivityLevel === 'hot'
                    ? { backgroundColor: 'rgba(16,185,129,0.14)', color: 'var(--score-high)' }
                    : localRule.hrActivityLevel === 'cold'
                      ? { backgroundColor: 'rgba(220,38,38,0.12)', color: 'var(--score-danger)' }
                      : { backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }
                "
              >
                HR：{{ job.hrActiveText }}
              </span>

              <span
                v-if="localRule.outsourcingRisk === 'none'"
                class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-medium"
                style="background-color: rgba(16,185,129,0.12); color: var(--score-high)"
              >
                <ShieldCheck class="w-3 h-3" />
                未命中外包词
              </span>
              <span
                v-else
                class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-medium"
                :style="
                  localRule.outsourcingRisk === 'high'
                    ? { backgroundColor: 'rgba(220,38,38,0.14)', color: 'var(--score-danger)' }
                    : { backgroundColor: 'rgba(217,119,6,0.14)', color: 'var(--score-warn)' }
                "
              >
                <ShieldAlert class="w-3 h-3" />
                {{ localRule.outsourcingRisk === 'high' ? '高风险外包' : '避坑提示' }}：{{ localRule.outsourcingHits.slice(0, 3).join(' / ') }}
              </span>
            </div>

            <div
              v-if="localRule.salaryWarning"
              class="text-[11px] flex items-center gap-1"
              style="color: var(--score-warn)"
            >
              <AlertTriangle class="w-3.5 h-3.5 shrink-0" />
              <span>{{ localRule.salaryWarning }}</span>
            </div>

            <div v-if="localRule.matchedSkills.length > 0" class="flex flex-wrap gap-1">
              <span
                v-for="sk in localRule.matchedSkills.slice(0, 8)"
                :key="sk"
                class="px-1.5 py-0.5 rounded text-[10px] font-medium jr-subtle"
                style="color: var(--text-secondary)"
              >
                {{ sk }}
              </span>
            </div>
          </div>
        </div>

        <!-- 2. AI 触发按钮 / 报错提示 -->
        <div v-if="!hasApiKey" class="jr-card p-3 flex items-center justify-between gap-2">
          <div class="text-xs" style="color: var(--text-secondary)">
            尚未配置 DeepSeek / OpenAI API Key，仅显示本地 0ms 规则预筛。
          </div>
          <button
            class="jr-btn-primary shrink-0 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
            @click="emit('goto-settings')"
          >
            去配置
          </button>
        </div>

        <div v-else class="flex gap-2">
          <button
            class="jr-btn-primary flex-1 py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            :disabled="analyzing"
            @click="emit('analyze')"
          >
            <Sparkles class="w-3.5 h-3.5" :class="{ 'animate-spin': analyzing }" />
            {{ analyzing ? 'AI 正在结合你的简历深度诊断...' : aiResult ? '重新 AI 深度诊断' : 'AI 深度匹配打分 & 生成招呼语' }}
          </button>
          <button
            v-if="analyzing"
            class="jr-card px-3 py-2 rounded-xl text-xs font-medium cursor-pointer"
            style="color: var(--score-danger)"
            @click="emit('cancel-analyze')"
          >
            取消
          </button>
        </div>

        <div
          v-if="errorMsg"
          class="jr-card p-3 flex items-start gap-2 text-xs"
          style="border-color: var(--score-danger); color: var(--score-danger)"
        >
          <XCircle class="w-4 h-4 shrink-0 mt-0.5" />
          <div class="leading-relaxed">{{ errorMsg }}</div>
        </div>

        <!-- 3. AI 雷达评分卡 -->
        <div v-if="aiResult" class="jr-card p-3.5 space-y-3">
          <div class="flex items-center gap-3.5">
            <div class="relative w-16 h-16 shrink-0 flex items-center justify-center">
              <svg class="w-16 h-16 -rotate-90" viewBox="0 0 64 64">
                <circle cx="32" cy="32" r="26" fill="none" stroke="var(--border-card)" stroke-width="5" />
                <circle
                  cx="32"
                  cy="32"
                  r="26"
                  fill="none"
                  :stroke="scoreColor"
                  stroke-width="5"
                  stroke-linecap="round"
                  :stroke-dasharray="2 * Math.PI * 26"
                  :stroke-dashoffset="ringDashOffset"
                />
              </svg>
              <div class="absolute inset-0 flex flex-col items-center justify-center">
                <span class="text-lg font-bold leading-none" :style="{ color: scoreColor }">{{ aiResult.score }}</span>
                <span class="text-[10px] mt-0.5" style="color: var(--text-muted)">匹配分</span>
              </div>
            </div>

            <div class="min-w-0 flex-1 space-y-1">
              <div class="flex items-center gap-2">
                <span class="px-2 py-0.5 rounded-md text-xs font-bold text-white" :style="{ backgroundColor: scoreColor }">
                  {{ verdictText }}
                </span>
              </div>
              <p class="text-xs leading-relaxed" style="color: var(--text-secondary)">
                {{ aiResult.summary }}
              </p>
            </div>
          </div>

          <div v-if="aiResult.matchHighlights.length" class="space-y-1">
            <div class="text-[11px] font-semibold" style="color: var(--score-high)">核心契合点</div>
            <ul class="space-y-1 text-xs" style="color: var(--text-secondary)">
              <li v-for="(item, idx) in aiResult.matchHighlights" :key="idx" class="flex items-start gap-1.5">
                <span class="mt-0.5" style="color: var(--score-high)">•</span>
                <span>{{ item }}</span>
              </li>
            </ul>
          </div>

          <div v-if="aiResult.riskAlerts.length" class="p-2.5 rounded-lg space-y-1" style="background-color: rgba(217,119,6,0.1)">
            <div class="text-[11px] font-semibold flex items-center gap-1" style="color: var(--score-warn)">
              <AlertTriangle class="w-3.5 h-3.5" />
              避坑与核查建议
            </div>
            <ul class="space-y-1 text-xs" style="color: var(--text-secondary)">
              <li v-for="(risk, idx) in aiResult.riskAlerts" :key="idx" class="flex items-start gap-1.5">
                <span>•</span>
                <span>{{ risk }}</span>
              </li>
            </ul>
          </div>
        </div>

        <!-- 4. 千岗千面招呼语生成器 -->
        <div v-if="aiResult" class="jr-card p-3.5 space-y-2.5">
          <div class="flex items-center justify-between">
            <span class="text-xs font-bold">定制打招呼文案（人工确认发送）</span>
            <div class="inline-flex rounded-lg p-0.5 jr-subtle">
              <button
                class="px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer"
                :style="greetingStyle === 'technical' ? { backgroundColor: 'var(--bg-card)', color: 'var(--accent-text)' } : { color: 'var(--text-muted)' }"
                @click="greetingStyle = 'technical'"
              >
                技术亮点版
              </button>
              <button
                class="px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer"
                :style="greetingStyle === 'concise' ? { backgroundColor: 'var(--bg-card)', color: 'var(--accent-text)' } : { color: 'var(--text-muted)' }"
                @click="greetingStyle = 'concise'"
              >
                简洁直球版
              </button>
            </div>
          </div>

          <textarea v-model="editableGreeting" rows="4" class="jr-input w-full p-2.5 text-xs leading-relaxed resize-none" />

          <div class="flex gap-2">
            <button
              class="jr-btn-primary flex-1 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              @click="copyGreeting"
            >
              <Check v-if="copied" class="w-3.5 h-3.5" />
              <Copy v-else class="w-3.5 h-3.5" />
              {{ copied ? '已复制，快去粘贴发给 HR' : '一键复制招呼语' }}
            </button>

            <button
              class="jr-card px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-1 cursor-pointer"
              :style="isSavedInFunnel ? { color: 'var(--score-high)', borderColor: 'var(--score-high)' } : { color: 'var(--text-secondary)' }"
              @click="emit('save-funnel')"
            >
              <BookmarkCheck v-if="isSavedInFunnel" class="w-3.5 h-3.5" />
              <BookmarkPlus v-else class="w-3.5 h-3.5" />
              {{ isSavedInFunnel ? '已收藏' : '存漏斗' }}
            </button>
          </div>
        </div>

        <div v-else class="flex justify-end">
          <button
            class="jr-card px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1 cursor-pointer"
            :style="isSavedInFunnel ? { color: 'var(--score-high)' } : { color: 'var(--text-secondary)' }"
            @click="emit('save-funnel')"
          >
            <BookmarkCheck v-if="isSavedInFunnel" class="w-3.5 h-3.5" />
            <BookmarkPlus v-else class="w-3.5 h-3.5" />
            {{ isSavedInFunnel ? '已收藏到本机漏斗' : '收藏当前岗位到漏斗' }}
          </button>
        </div>
      </template>
    </template>
  </div>
</template>
