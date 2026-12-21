import { applyChatSyncSignals, upsertGreetedJob } from '../src/core/funnelSync';
import { evaluateLocalRules } from '../src/core/ruleEngine';
import { loadFunnelRecords, loadSettings, saveFunnelRecords } from '../src/core/storage';
import type { RuntimeMessage } from '../src/types';

export default defineBackground(() => {
  // 点击浏览器右上角插件图标时，直接打开 Chrome/Edge 原生侧边栏
  if (chrome.sidePanel?.setPanelBehavior) {
    chrome.sidePanel
      .setPanelBehavior({ openPanelOnActionClick: true })
      .catch((err) => console.warn('[JobRadar] setPanelBehavior warning:', err));
  }

  // 即使侧边栏处于关闭状态，也在后台静默响应「真实点击立即沟通」与「消息页状态同步」并写入本机漏斗
  chrome.runtime.onMessage.addListener((message: RuntimeMessage) => {
    if (message?.type === 'USER_GREETED_JOB' && message.payload) {
      void (async () => {
        const [settings, records] = await Promise.all([loadSettings(), loadFunnelRecords()]);
        const localRule = evaluateLocalRules(message.payload, settings.preferences);
        const { records: nextRecords, changed } = upsertGreetedJob(
          records,
          message.payload,
          localRule,
          null,
          message.action ?? 'start_chat',
        );
        if (changed) {
          await saveFunnelRecords(nextRecords);
        }
      })();
    }

    if (message?.type === 'CHAT_STATUS_SIGNALS' && Array.isArray(message.payload)) {
      void (async () => {
        const records = await loadFunnelRecords();
        const { records: nextRecords, updatedCount } = applyChatSyncSignals(
          records,
          message.payload,
        );
        if (updatedCount > 0) {
          await saveFunnelRecords(nextRecords);
        }
      })();
    }

    return false;
  });
});
