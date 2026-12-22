import {
  extractJobFromDocument,
  extractJobListFromDocument,
  queryListCardElements,
} from '../src/core/adapters';
import { extractBossChatSignals, isBossChatPage } from '../src/core/adapters/bossChat';
import type { GreetActionType, RuntimeMessage } from '../src/types';

/**
 * 识别用户真实点击的 Boss直聘 原生沟通动作：
 * 1. start_chat：点击「立即沟通」
 * 2. continue_chat：点击「继续沟通」（补录未用插件时已打过招呼的岗位）
 * 3. switch_job：同一 HR 换岗确认弹窗里点击「更换职位 / 确定 / 继续沟通」
 */
function detectGreetAction(target: EventTarget | null): GreetActionType | null {
  if (!(target instanceof Element)) return null;
  const btn = target.closest(
    'a.btn-startchat, button.btn-startchat, [ka*="start_chat"], .op-btn-chat, .btn-sure, .sure-btn, a, button, span.btn',
  );
  if (!btn) return null;
  const text = (btn.textContent || '').replace(/\s+/g, '');

  // 1. 优先检测是否在「更换沟通职位」确认弹窗中点击确认
  const dialog = btn.closest(
    '.dialog-wrap, .boss-dialog, .greet-boss-dialog, [class*="dialog"], [class*="modal"]',
  );
  if (dialog) {
    const dialogText = (dialog.textContent || '').replace(/\s+/g, '');
    const isSwitchDialog =
      /(更换|切换|其他职位|沟通过|已与该)/.test(dialogText) &&
      /(职位|岗位|沟通)/.test(dialogText);
    const isConfirmBtn =
      /(确定|确认|更换|继续沟通|切换)/.test(text) && !/(取消|关闭|暂不)/.test(text);
    if (isSwitchDialog && isConfirmBtn) {
      return 'switch_job';
    }
  }

  // 2. 详情页/卡片原生「继续沟通」按钮（之前已打过招呼未用插件记录）
  if (text.includes('继续沟通')) {
    return 'continue_chat';
  }

  // 3. 详情页/卡片原生「立即沟通」（Boss直聘）或「聊一聊」（猎聘）按钮
  if (
    text.includes('立即沟通') ||
    text.includes('聊一聊') ||
    btn.classList.contains('btn-startchat')
  ) {
    return 'start_chat';
  }

  return null;
}

export default defineContentScript({
  matches: [
    'https://www.zhipin.com/*',
    'https://*.zhipin.com/*',
    'https://www.liepin.com/*',
    'https://*.liepin.com/*',
    'https://www.lagou.com/*',
    'https://*.lagou.com/*',
  ],
  runAt: 'document_idle',
  main() {
    let lastJobId = '';
    let lastListSig = '';
    let lastChatSig = '';
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    let highlightedEl: HTMLElement | null = null;

    const highlightCard = (domIndex: number, title: string) => {
      const cards = queryListCardElements(document, window.location.href);
      const target =
        cards[domIndex] ??
        cards.find((el) => (el.textContent || '').includes(title));
      if (!target) return;

      if (highlightedEl) {
        highlightedEl.style.outline = '';
        highlightedEl.style.outlineOffset = '';
      }
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      target.style.outline = '2.5px solid #4f46e5';
      target.style.outlineOffset = '2px';
      highlightedEl = target;
      setTimeout(() => {
        if (highlightedEl === target) {
          target.style.outline = '';
          target.style.outlineOffset = '';
        }
      }, 4000);
    };

    const notifyIfChanged = () => {
      const url = window.location.href;

      // 1. 聊天页被动只读状态同步（零轮询、零点击）
      if (isBossChatPage(url)) {
        const signals = extractBossChatSignals(document);
        const chatSig = signals
          .map((s) => `${s.company}|${s.title}|${s.hasInterviewCard}|${s.hasRejectedTag}|${s.snippet.slice(-24)}`)
          .join(';;');
        if (signals.length > 0 && chatSig !== lastChatSig) {
          lastChatSig = chatSig;
          chrome.runtime
            .sendMessage({ type: 'CHAT_STATUS_SIGNALS', payload: signals } satisfies RuntimeMessage)
            .catch(() => {});
        }
        return;
      }

      // 2. 岗位详情与整页列表被动感知
      const job = extractJobFromDocument(document, url);
      if (job && job.id !== lastJobId) {
        lastJobId = job.id;
        chrome.runtime
          .sendMessage({ type: 'PAGE_JOB_UPDATED', payload: job } satisfies RuntimeMessage)
          .catch(() => {});
      }

      const list = extractJobListFromDocument(document, url);
      const sig = list.map((i) => `${i.title}|${i.company}|${i.salary}`).join(';;');
      if (list.length > 0 && sig !== lastListSig) {
        lastListSig = sig;
        chrome.runtime
          .sendMessage({ type: 'PAGE_LIST_UPDATED', payload: list } satisfies RuntimeMessage)
          .catch(() => {});
      }
    };

    // 被动捕获：仅当用户本人真实点击原生「立即沟通 / 继续沟通 / 更换岗位确认」（event.isTrusted === true）时自动收录漏斗
    document.addEventListener(
      'click',
      (event: MouseEvent) => {
        if (!event.isTrusted) return;
        const action = detectGreetAction(event.target);
        if (!action) return;

        const job = extractJobFromDocument(document, window.location.href);
        if (job) {
          chrome.runtime
            .sendMessage({
              type: 'USER_GREETED_JOB',
              payload: job,
              action,
            } satisfies RuntimeMessage)
            .catch(() => {});
        }
      },
      true,
    );

    // 响应侧边栏主动拉取当前岗位 / 整页列表 / 平滑滚动定位高亮
    chrome.runtime.onMessage.addListener((message: RuntimeMessage, _sender, sendResponse) => {
      if (message?.type === 'EXTRACT_ACTIVE_JOB') {
        const job = extractJobFromDocument(document, window.location.href);
        if (job) lastJobId = job.id;
        sendResponse({
          type: 'JOB_EXTRACTED',
          payload: job,
          reason: job
            ? undefined
            : '当前页面未检测到完整岗位 JD，请先点击选中一个岗位或切换到万能粘贴模式。',
        } satisfies RuntimeMessage);
        return true;
      }

      if (message?.type === 'EXTRACT_JOB_LIST') {
        const list = extractJobListFromDocument(document, window.location.href);
        lastListSig = list.map((i) => `${i.title}|${i.company}|${i.salary}`).join(';;');
        sendResponse({
          type: 'JOB_LIST_EXTRACTED',
          payload: list,
        } satisfies RuntimeMessage);
        return true;
      }

      if (message?.type === 'HIGHLIGHT_LIST_ITEM') {
        highlightCard(message.domIndex, message.title);
        return false;
      }

      return false;
    });

    const observer = new MutationObserver(() => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(notifyIfChanged, 700);
    });

    if (document.body) {
      observer.observe(document.body, {
        childList: true,
        subtree: true,
      });
    }

    setTimeout(notifyIfChanged, 1000);
  },
});
