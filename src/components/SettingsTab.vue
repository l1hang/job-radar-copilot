<script setup lang="ts">
import { ref, watch } from 'vue';
import { CheckCircle2, Coffee, Download, Heart, PlugZap, Save, Star, Upload, XCircle } from 'lucide-vue-next';
import { testLlmConnection } from '../core/llmClient';
import { buildBackupPayload, parseBackupPayload } from '../core/storage';
import type { AppSettings, FunnelRecord } from '../types';

const props = defineProps<{
  settings: AppSettings;
  funnel: FunnelRecord[];
}>();

const emit = defineEmits<{
  (e: 'save-settings', settings: AppSettings): void;
  (e: 'import-backup', settings: AppSettings, funnel: FunnelRecord[]): void;
}>();

const resumeMarkdown = ref('');
const targetCitiesText = ref('');
const minSalaryK = ref(20);
const coreSkillsText = ref('');
const avoidKeywordsText = ref('');
const outsourcingText = ref('');
const baseUrl = ref('');
const model = ref('');
const apiKey = ref('');

const includeKeyInExport = ref(false);
const saveStatus = ref('');
const testStatus = ref<{ ok: boolean; msg: string } | null>(null);
const testing = ref(false);
const importMsg = ref('');
const showCoffeeBox = ref(false);

function syncFromProps(s: AppSettings) {
  resumeMarkdown.value = s.resumeMarkdown;
  targetCitiesText.value = s.preferences.targetCities.join(', ');
  minSalaryK.value = s.preferences.minSalaryK;
  coreSkillsText.value = s.preferences.coreSkills.join(', ');
  avoidKeywordsText.value = s.preferences.avoidKeywords.join(', ');
  outsourcingText.value = s.preferences.outsourcingCompanies.join(', ');
  baseUrl.value = s.llm.baseUrl;
  model.value = s.llm.model;
  apiKey.value = s.llm.apiKey;
}

watch(() => props.settings, syncFromProps, { immediate: true, deep: true });

function splitList(raw: string): string[] {
  return raw
    .split(/[,，、\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function buildCurrentSettings(): AppSettings {
  return {
    theme: props.settings.theme,
    resumeMarkdown: resumeMarkdown.value,
    preferences: {
      targetCities: splitList(targetCitiesText.value),
      minSalaryK: Number(minSalaryK.value) || 0,
      coreSkills: splitList(coreSkillsText.value),
      avoidKeywords: splitList(avoidKeywordsText.value),
      outsourcingCompanies: splitList(outsourcingText.value),
    },
    llm: {
      baseUrl: baseUrl.value.trim() || 'https://api.deepseek.com',
      model: model.value.trim() || 'deepseek-chat',
      apiKey: apiKey.value.trim(),
    },
  };
}

function handleSave() {
  emit('save-settings', buildCurrentSettings());
  saveStatus.value = '已保存到本机浏览器';
  setTimeout(() => {
    saveStatus.value = '';
  }, 2000);
}

async function handleTestConnection() {
  testing.value = true;
  testStatus.value = null;
  try {
    const msg = await testLlmConnection({
      baseUrl: baseUrl.value,
      model: model.value,
      apiKey: apiKey.value,
    });
    testStatus.value = { ok: true, msg };
  } catch (err) {
    testStatus.value = {
      ok: false,
      msg: err instanceof Error ? err.message : String(err),
    };
  } finally {
    testing.value = false;
  }
}

function handleExportJson() {
  const payload = buildBackupPayload(
    buildCurrentSettings(),
    props.funnel,
    includeKeyInExport.value,
  );
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `job-radar-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

async function handleImportFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const backup = parseBackupPayload(text);
    // 若导入文件未含 API Key，保留当前已填的 Key 避免被清空
    if (!backup.includesApiKey && apiKey.value.trim()) {
      backup.settings.llm.apiKey = apiKey.value.trim();
    }
    emit('import-backup', backup.settings, backup.funnel);
    importMsg.value = `导入成功：已恢复配置与 ${backup.funnel.length} 条漏斗记录`;
  } catch (err) {
    importMsg.value = `导入失败：${err instanceof Error ? err.message : String(err)}`;
  } finally {
    input.value = '';
  }
}
</script>

<template>
  <div class="space-y-3 pb-4">
    <!-- 1. 模型与 BYOK 密钥配置 -->
    <div class="jr-card p-3.5 space-y-2.5">
      <div class="flex items-center justify-between">
        <h3 class="text-xs font-bold">大模型推理配置（BYOK 本机存储）</h3>
        <span class="text-[10px]" style="color: var(--text-muted)">默认 DeepSeek</span>
      </div>

      <div class="space-y-2">
        <div>
          <label class="block text-[11px] mb-1" style="color: var(--text-muted)">Base URL（兼容 OpenAI 格式）</label>
          <input v-model="baseUrl" class="jr-input w-full px-2.5 py-1.5 text-xs" placeholder="https://api.deepseek.com" />
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="block text-[11px] mb-1" style="color: var(--text-muted)">Model 名称</label>
            <input v-model="model" class="jr-input w-full px-2.5 py-1.5 text-xs" placeholder="deepseek-chat" />
          </div>
          <div>
            <label class="block text-[11px] mb-1" style="color: var(--text-muted)">API Key（仅存本机）</label>
            <input
              v-model="apiKey"
              type="password"
              class="jr-input w-full px-2.5 py-1.5 text-xs"
              placeholder="sk-..."
            />
          </div>
        </div>
      </div>

      <div class="flex items-center justify-between gap-2 pt-1">
        <button
          class="jr-card px-2.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
          :disabled="testing"
          @click="handleTestConnection"
        >
          <PlugZap class="w-3.5 h-3.5" />
          {{ testing ? '测试中...' : '测试连通性' }}
        </button>

        <div v-if="testStatus" class="text-[11px] inline-flex items-center gap-1">
          <CheckCircle2 v-if="testStatus.ok" class="w-3.5 h-3.5" style="color: var(--score-high)" />
          <XCircle v-else class="w-3.5 h-3.5" style="color: var(--score-danger)" />
          <span :style="{ color: testStatus.ok ? 'var(--score-high)' : 'var(--score-danger)' }">
            {{ testStatus.msg }}
          </span>
        </div>
      </div>
    </div>

    <!-- 2. 个人简历画像 -->
    <div class="jr-card p-3.5 space-y-2">
      <div class="flex items-center justify-between">
        <h3 class="text-xs font-bold">个人简历画像（Markdown）</h3>
        <span class="text-[10px]" style="color: var(--text-muted)">仅存本机，不上传第三方</span>
      </div>
      <textarea
        v-model="resumeMarkdown"
        rows="7"
        class="jr-input w-full p-2.5 text-xs font-mono leading-relaxed resize-y"
        placeholder="粘贴你的精简版 Markdown 简历，AI 将严格基于此内容打分与生成招呼语..."
      />
    </div>

    <!-- 3. 本地 0ms 硬性规则 -->
    <div class="jr-card p-3.5 space-y-2.5">
      <h3 class="text-xs font-bold">本地预筛规则（0ms · 0 Token）</h3>
      <div class="grid grid-cols-2 gap-2">
        <div>
          <label class="block text-[11px] mb-1" style="color: var(--text-muted)">期望城市（逗号分隔）</label>
          <input v-model="targetCitiesText" class="jr-input w-full px-2.5 py-1.5 text-xs" />
        </div>
        <div>
          <label class="block text-[11px] mb-1" style="color: var(--text-muted)">薪资底线（K / 月）</label>
          <input v-model.number="minSalaryK" type="number" min="0" class="jr-input w-full px-2.5 py-1.5 text-xs" />
        </div>
      </div>
      <div>
        <label class="block text-[11px] mb-1" style="color: var(--text-muted)">核心技能词（逗号分隔）</label>
        <input v-model="coreSkillsText" class="jr-input w-full px-2.5 py-1.5 text-xs" />
      </div>
      <div>
        <label class="block text-[11px] mb-1" style="color: var(--text-muted)">避坑 / 预警词（逗号分隔）</label>
        <input v-model="avoidKeywordsText" class="jr-input w-full px-2.5 py-1.5 text-xs" />
      </div>
      <div>
        <label class="block text-[11px] mb-1" style="color: var(--text-muted)">外包公司黑名单（逗号分隔）</label>
        <textarea v-model="outsourcingText" rows="2" class="jr-input w-full p-2 text-xs resize-none" />
      </div>
    </div>

    <!-- 保存按钮 -->
    <button
      class="jr-btn-primary w-full py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
      @click="handleSave"
    >
      <Save class="w-4 h-4" />
      {{ saveStatus || '保存全部配置到本机' }}
    </button>

    <!-- 4. Edge ↔ Chrome 跨浏览器 JSON 同步 -->
    <div class="jr-card p-3.5 space-y-2.5">
      <div>
        <h3 class="text-xs font-bold">Edge ↔ Chrome 数据迁移（JSON 备份）</h3>
        <p class="text-[11px] mt-0.5" style="color: var(--text-muted)">
          双浏览器账号不互通，可通过 JSON 快照 3 秒同步简历、规则与投递漏斗。
        </p>
      </div>
      <label class="flex items-center gap-2 text-[11px] cursor-pointer" style="color: var(--text-secondary)">
        <input v-model="includeKeyInExport" type="checkbox" class="rounded" />
        导出文件包含 API Key（默认不勾选，更安全）
      </label>
      <div class="flex gap-2">
        <button
          class="jr-card flex-1 py-1.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
          @click="handleExportJson"
        >
          <Download class="w-3.5 h-3.5" />
          导出 JSON
        </button>
        <label
          class="jr-card flex-1 py-1.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
        >
          <Upload class="w-3.5 h-3.5" />
          导入 JSON
          <input type="file" accept="application/json" class="hidden" @change="handleImportFile" />
        </label>
      </div>
      <div v-if="importMsg" class="text-[11px]" style="color: var(--accent-text)">{{ importMsg }}</div>
    </div>

    <!-- 5. 克制诙谐的开源赞赏角（放在配置页最底，零打扰日常刷岗） -->
    <div class="jr-card p-3.5 space-y-2.5">
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-1.5 text-xs font-bold">
          <Coffee class="w-3.5 h-3.5" style="color: var(--score-warn)" />
          <span>开源免费 · 请作者喝杯冰美式</span>
        </div>
        <span class="text-[10px]" style="color: var(--text-muted)">v0.3.1 · 我一枪不开</span>
      </div>

      <p class="text-[11px] leading-relaxed" style="color: var(--text-muted)">
        如果这个小雷达帮你避开了一个外包坑、或者省下了半小时写招呼语的精力，欢迎随缘投喂一杯瑞幸，祝你早日拿下高薪 Offer、好人一生平安。
      </p>

      <div class="flex gap-2">
        <a
          href="https://github.com/l1hang/job-radar-copilot"
          target="_blank"
          class="jr-card flex-1 py-1.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1 hover:opacity-85"
          style="color: var(--text-secondary)"
        >
          <Star class="w-3.5 h-3.5" style="color: var(--score-warn)" />
          白嫖点个 Star
        </a>
        <button
          class="jr-card flex-1 py-1.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1 cursor-pointer hover:opacity-85"
          style="color: var(--accent-text)"
          @click="showCoffeeBox = !showCoffeeBox"
        >
          <Heart class="w-3.5 h-3.5" />
          {{ showCoffeeBox ? '收起投喂位' : '随缘请喝咖啡' }}
        </button>
      </div>

      <div
        v-if="showCoffeeBox"
        class="p-2.5 rounded-lg jr-subtle text-center space-y-1.5 text-[11px]"
        style="color: var(--text-secondary)"
      >
        <div class="font-semibold">🙏 感谢大佬续命 · 祝 Offer 拿到手软</div>
        <p style="color: var(--text-muted)">
          本插件 100% 开源免费且无任何付费墙。去 GitHub 仓库点颗 Star 就是最好的冰美式；若你已配置专属赞赏主页（如爱发电），可直接在仓库 README 查看赞赏入口。
        </p>
        <a
          href="https://github.com/l1hang/job-radar-copilot#-%E8%AF%B7%E4%BD%9C%E8%80%85%E5%96%9D%E6%9D%AF%E5%92%96%E5%95%A1"
          target="_blank"
          class="inline-block underline font-medium"
          style="color: var(--accent-text)"
        >
          前往 GitHub 投喂 / 赞赏页 →
        </a>
      </div>
    </div>
  </div>
</template>
