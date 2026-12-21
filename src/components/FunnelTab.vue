<script setup lang="ts">
import { computed, ref } from 'vue';
import { ChevronDown, ChevronUp, ExternalLink, Trash2 } from 'lucide-vue-next';
import type { FunnelRecord, FunnelStatus } from '../types';

const props = defineProps<{
  records: FunnelRecord[];
}>();

const emit = defineEmits<{
  (e: 'update-status', id: string, status: FunnelStatus): void;
  (e: 'update-note', id: string, note: string): void;
  (e: 'delete-record', id: string): void;
}>();

const filterStatus = ref<'all' | FunnelStatus>('all');
const expandedId = ref<string | null>(null);

const STATUS_OPTIONS: Array<{ value: FunnelStatus; label: string }> = [
  { value: 'saved', label: '待沟通' },
  { value: 'greeted', label: '已打招呼' },
  { value: 'chatting', label: '沟通中' },
  { value: 'interviewing', label: '已约面' },
  { value: 'rejected', label: '已结束' },
  { value: 'archived', label: '已归档' },
];

const filteredRecords = computed(() => {
  if (filterStatus.value === 'all') return props.records;
  return props.records.filter((r) => r.status === filterStatus.value);
});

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
    <!-- 状态过滤胶囊 -->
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
        全部 ({{ records.length }})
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
        {{ opt.label }} ({{ records.filter((r) => r.status === opt.value).length }})
      </button>
    </div>

    <!-- 空态 -->
    <div v-if="filteredRecords.length === 0" class="jr-card p-6 text-center space-y-1.5">
      <div class="text-xs font-semibold">当前分组暂无岗位记录</div>
      <p class="text-[11px]" style="color: var(--text-muted)">
        在「岗位雷达」页点击「存漏斗」，即可把原 JD 快照与 AI 诊断永久保存在本机，面试前随时回看。
      </p>
    </div>

    <!-- 漏斗列表 -->
    <div v-else class="space-y-2.5">
      <div v-for="rec in filteredRecords" :key="rec.job.id" class="jr-card p-3 space-y-2">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5">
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
