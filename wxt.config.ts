import { defineConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  extensionApi: 'chrome',
  modules: ['@wxt-dev/module-vue'],
  outDir: 'dist',
  vite: () => ({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    plugins: [tailwindcss() as any],
  }),
  manifest: {
    name: 'Job Radar Copilot · AI 求职雷达',
    short_name: 'JobRadar',
    description:
      '100% 合规零封号风险的 Chrome/Edge 侧边栏 AI 求职决策助手：本地避坑预筛、AI 简历匹配打分、千岗千面招呼语与本机求职漏斗。',
    permissions: ['sidePanel', 'storage', 'activeTab', 'tabs'],
    host_permissions: [
      'https://www.zhipin.com/*',
      'https://*.zhipin.com/*',
      'https://www.liepin.com/*',
      'https://*.liepin.com/*',
      'https://www.lagou.com/*',
      'https://*.lagou.com/*',
      'https://api.deepseek.com/*',
      'https://api.siliconflow.cn/*',
      'https://dashscope.aliyuncs.com/*',
      'https://open.bigmodel.cn/*',
      'https://api.moonshot.cn/*',
      'https://api.openai.com/*',
      'http://localhost/*',
      'http://127.0.0.1/*',
    ],
    optional_host_permissions: ['https://*/*'],
    action: {
      default_title: '打开 Job Radar Copilot 侧边栏',
    },
    side_panel: {
      default_path: 'sidepanel.html',
    },
  },
});
