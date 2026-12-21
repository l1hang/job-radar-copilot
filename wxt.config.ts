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
    default_locale: 'zh_CN',
    name: '__MSG_extName__',
    short_name: 'JobRadar',
    description: '__MSG_extDesc__',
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
