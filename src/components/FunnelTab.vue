<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { ChevronDown, ChevronUp, ExternalLink, Trash2 } from 'lucide-vue-next';
import { getSiteProfile } from '../core/siteConfig';
import type { FunnelRecord, FunnelStatus, JobSource } from '../types';

const props = defineProps<{
  activeSite: JobSource | null;
  records: FunnelRecord[];
}>();

const emit = defineEmits<{
  (e: 'update-status', id: string, status: FunnelStatus): void;
  (e: 'update-note', id: string, note: string): void;
  (e: 'delete-record', id: string): void;
}>();

const filterSource = ref<'all' | JobSource>(props.activeSite ?? 'all');
const filterStatus = ref<'all' | FunnelStatus>('all');
const expandedId = ref<string | null>(null);

// 当用户切换浏览器标签页进入不同招聘网站时，漏斗自动切换到对应网站独立仓
watch(
  () => props.activeSite,
  (nextSite) => {
    filterSource.value = nextSite ?? 'all';
    filterStatus.value = 'all';
  },
);

const SOURCE_OPTIONS: Array<{ value: 'all' | JobSource; label: string }> = [
  { value: 'boss', label: 'Boss直聘' },
  { value: 'liepin', label: '猎聘' },
  { value: 'lagou', label: '拉勾' },
  { value: 'manual', label: '手动' },
  { value: 'all', label: '全部汇总' },
];

const STATUS_OPTIONS: Array<{ value: FunnelStatus; label: string }> = [
  { value: 'saved', label: '待沟通' },
  { value: 'greeted', label: '已打招呼' },
  { value: 'chatting', label: '沟通中' },
  { value: 'interviewing', label: '已约面' },
  { value: 'rejected', label: '已结束' },
  { value: 'archived', label: '已归档' },
];

/** 当前平台分仓下的全部记录 */
const sourceScopedRecords = computed(() => {
  if (filterSource.value === 'all') return props.records;
  return props.records.filter((r) => r.job.source === filterSource.value);
});

const filteredRecords = computed(() => {
  if (filterStatus.value === 'all') return sourceScopedRecords.value;
  return sourceScopedRecords.value.filter((r) => r.status === filterStatus.value);
});

/** 只展示当前活跃平台、已有数据的平台、以及「全部汇总」，保持界面清爽 */
const visibleSourceOptions = computed(() =>
  SOURCE_OPTIONS.filter((opt) => {
    if (opt.value === 'all') return true;
    if (opt.value === props.activeSite) return true;
    if (opt.value === 'boss' || opt.value === 'liepin') return true;
    return props.records.some((r) => r.job.source === opt.value);
  }),
);

function countBySource(src: 'all' | JobSource): number {
  if (src === 'all') return props.records.length;
  return props.records.filter((r) => r.job.source === src).length;
}

function toggleExpand(id: string) {
  expandedId.value = expandedId.value === id ? null : id;
}

function formatDate(ts: number): string {
  const d = new Date(ts);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const h = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${m}-${day} ${h}:${min}`;
}
</script>

<template>
  <div class="space-y-3 pb-4">
    <!-- 平台分仓切换栏（各招聘网站数据严格独立，互不混用） -->
    <div class="jr-card p-2 space-y-1.5">
      <div class="flex items-center justify-between text-[10px]" style="color: var(--text-muted)">
        <span>招聘平台独立数据仓</span>
        <span v-if="activeSite">已自动锁定：{{ getSiteProfile(activeSite).label }}</span>
      </div>
      <div class="flex flex-wrap gap-1.5">
        <button
          v-for="opt in visibleSourceOptions"
          :key="opt.value"
          class="px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer border transition-colors"
          :style="
            filterSource === opt.value
              ? opt.value === 'all'
                ? { backgroundColor: 'var(--accent-primary)', color: '#fff', borderColor: 'var(--accent-primary)' }
                : {
                    backgroundColor: getSiteProfile(opt.value).badgeColor,
                    color: '#fff',
                    borderColor: getSiteProfile(opt.value).badgeColor,
                  }
              : { backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)', borderColor: 'var(--border-card)' }
          "
          @click="filterSource = opt.value"
        >
          {{ opt.label }} ({{ countBySource(opt.value) }})
        </button>
      </div>
    </div>

    <!-- 状态过滤胶囊（统计数字仅针对当前所选平台仓） -->
    <div class="flex flex-wrap gap-1.5">
      <button
        class="px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer border transition-colors"
        :style="
          filterStatus === 'all'
            ? { backgroundColor: 'var(--accent-primary)', color: '#fff', borderColor: 'var(--accent-primary)' }
            : { backgroundColor: 'var(--bg-card)', color: 'var(--text-secondary)', borderColor: 'var(--border-card)' }
        "
        @click="filterStatus = 'all'"
      >
        全部 ({{ sourceScopedRecords.length }})
      </button>
      <button
        v-for="opt in STATUS_OPTIONS"
        :key="opt.value"
        class="px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer border transition-colors"
        :style="
          filterStatus === opt.value
            ? { backgroundColor: 'var(--accent-primary)', color: '#fff', borderColor: 'var(--accent-primary)' }
            : { backgroundColor: 'var(--bg-card)', color: 'var(--text-secondary)', borderColor: 'var(--border-card)' }
        "
        @click="filterStatus = opt.value"
      >
        {{ opt.label }} ({{ sourceScopedRecords.filter((r) => r.status === opt.value).length }})
      </button>
    </div>

    <!-- 空态 -->
    <div v-if="filteredRecords.length === 0" class="jr-card p-6 text-center space-y-1.5">
      <div class="text-xs font-semibold">
        {{ filterSource === 'all' ? '当前分组暂无岗位记录' : `${getSiteProfile(filterSource).label} 仓暂无该状态记录` }}
      </div>
      <p class="text-[11px]" style="color: var(--text-muted)">
        {{
          filterSource === 'liepin'
            ? '在猎聘列表悬停卡片点「聊一聊 / 继续聊」，或在详情页点「存漏斗 / 聊一聊」，都会自动归档到猎聘独立漏斗。'
            : '在招聘网页点击原生沟通按钮或在「岗位雷达」点击「存漏斗」，即可自动按平台独立归档。'
        }}
      </p>
    </div>

    <!-- 漏斗列表 -->
    <div v-else class="space-y-2.5">
      <div v-for="rec in filteredRecords" :key="rec.job.id" class="jr-card p-3 space-y-2">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5">
              <span
                v-if="filterSource === 'all'"
                class="shrink-0 px-1.5 py-0.5 rounded text-[10px] font-semibold"
                :style="{
                  backgroundColor: getSiteProfile(rec.job.source).badgeBg,
                  color: getSiteProfile(rec.job.source).badgeColor,
                }"
              >
                {{ getSiteProfile(rec.job.source).label }}
              </span>
              <span class="text-xs font-bold truncate">{{ rec.job.title }}</span>
              <span
                v-if="rec.aiResult"
                class="shrink-0 px-1.5 py-0.5 rounded text-[10px] font-bold text-white"
                :style="{
                  backgroundColor:
                    rec.aiResult.score >= 80
                      ? 'var(--score-high)'
                      : rec.aiResult.score >= 60
                        ? 'var(--score-mid)'
                        : 'var(--score-warn)',
                }"
              >
                {{ rec.aiResult.score }}分
              </span>
            </div>
            <div class="text-[11px] mt-0.5" style="color: var(--text-muted)">
              {{ rec.job.company }} · {{ rec.job.salary }} · {{ rec.job.city }}
            </div>
            <div
              v-if="rec.autoSyncedReason"
              class="inline-block mt-1 px-1.5 py-0.5 rounded text-[10px]"
              style="background-color: var(--accent-soft); color: var(--accent-text)"
            >
              {{ rec.autoSyncedReason }}
            </div>
          </div>

          <select
            :value="rec.status"
            class="jr-input px-2 py-1 text-[11px] cursor-pointer"
            @change="emit('update-status', rec.job.id, ($event.target as HTMLSelectElement).value as FunnelStatus)"
          >
            <option v-for="opt in STATUS_OPTIONS" :key="opt.value" :value="opt.value">
              {{ opt.label }}
            </option>
          </select>
        </div>

        <div class="flex items-center justify-between text-[11px]" style="color: var(--text-muted)">
          <span>更新于 {{ formatDate(rec.updatedAt) }}</span>
          <div class="flex items-center gap-2">
            <a
              v-if="rec.job.url && rec.job.url.startsWith('http')"
              :href="rec.job.url"
              target="_blank"
              class="inline-flex items-center gap-0.5 hover:underline"
              style="color: var(--accent-text)"
            >
              原链接 <ExternalLink class="w-3 h-3" />
            </a>
            <button
              class="inline-flex items-center gap-0.5 cursor-pointer"
              @click="toggleExpand(rec.job.id)"
            >
              {{ expandedId === rec.job.id ? '收起快照' : 'JD 快照' }}
              <ChevronUp v-if="expandedId === rec.job.id" class="w-3.5 h-3.5" />
              <ChevronDown v-else class="w-3.5 h-3.5" />
            </button>
            <button
              class="hover:opacity-80 cursor-pointer"
              style="color: var(--score-danger)"
              title="删除记录"
              @click="emit('delete-record', rec.job.id)"
            >
              <Trash2 class="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <!-- 展开 JD 快照与备注 -->
        <div
          v-if="expandedId === rec.job.id"
          class="pt-2 border-t space-y-2"
          style="border-color: var(--border-card)"
        >
          <div v-if="rec.aiResult" class="text-[11px] p-2 rounded-lg jr-subtle" style="color: var(--text-secondary)">
            <strong>AI 总结：</strong>{{ rec.aiResult.summary }}
          </div>
          <div>
            <div class="text-[11px] font-medium mb-1" style="color: var(--text-muted)">个人跟进备注</div>
            <input
              :value="rec.note || ''"
              class="jr-input w-full px-2 py-1.5 text-xs"
              placeholder="记录一面时间、薪资沟通情况..."
              @blur="emit('update-note', rec.job.id, ($event.target as HTMLInputElement).value)"
            />
          </div>
          <div>
            <div class="text-[11px] font-medium mb-1" style="color: var(--text-muted)">已保存的 JD 原文快照</div>
            <pre
              class="text-[11px] whitespace-pre-wrap p-2 rounded-lg jr-subtle max-h-40 overflow-y-auto font-sans leading-relaxed"
              style="color: var(--text-secondary)"
            >{{ rec.job.jdText }}</pre>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
