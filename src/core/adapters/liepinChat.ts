import type { ChatStatusSignal } from '../../types';
import { CHAT_INTERVIEW_REGEX, CHAT_REJECT_REGEX } from './bossChat';
import { cleanText, queryFirstText } from './utils';

/** 猎聘「我的沟通」里常见的系统/我方提示前缀，不能误判为对方已回复 */
const LIEPIN_NON_REPLY_REGEX =
  /^(\[(已读|未读|优先沟通)\]|您的简历已隐藏|我们为您生成了合适的打招呼语|您可以修改打招呼语)/;

/** 判断当前页面是否位于猎聘域名（猎聘「我的沟通」抽屉可在首页/搜索页/详情页直接浮层打开） */
export function isLiepinSite(url: string): boolean {
  try {
    return new URL(url).hostname.includes('liepin.com');
  } catch {
    return false;
  }
}

/**
 * 猎聘「我的沟通」抽屉 / 聊天窗口只读状态扫描（零点击、零轮询）
 * 输出的信号严格标记 source: 'liepin'，仅更新猎聘漏斗记录。
 */
export function extractLiepinChatSignals(doc: Document): ChatStatusSignal[] {
  const signals: ChatStatusSignal[] = [];

  // 1. 尝试定位猎聘「我的沟通」浮窗/聊天主容器
  const chatRoot =
    doc.querySelector('[class*="im-container"], [class*="chat-drawer"], [class*="im-chat"], [class*="communication"]') ??
    doc.querySelector('[class*="im-list"], [class*="contact-list"]');

  if (!chatRoot) return signals;

  // 2. 扫描左侧/抽屉内的联系人列表项
  const listItems = Array.from(
    chatRoot.querySelectorAll<HTMLElement>(
      '[class*="contact-item"], [class*="session-item"], [class*="chat-item"], [class*="im-item"], li',
    ),
  );

  for (const item of listItems) {
    const fullText = cleanText(item.textContent);
    if (!fullText || fullText.length < 4) continue;

    // 猎聘联系人副标题通常为 “HR·华望系统” 或 “人事专员·今是科...”
    const headerText = queryFirstText(item, [
      '[class*="name"]',
      '[class*="title"]',
      '[class*="company"]',
      '[class*="sub"]',
    ]);
    const dotMatch = (headerText || fullText).match(/[·•]\s*([^\s\d:：]{2,20})/);
    const company = dotMatch?.[1] || queryFirstText(item, ['[class*="company"]']) || '';

    const snippet = queryFirstText(item, [
      '[class*="last-msg"]',
      '[class*="msg"]',
      '[class*="desc"]',
      '[class*="content"]',
    ]);

    const hasRejectedTag = CHAT_REJECT_REGEX.test(fullText);
    const hasInterviewCard = CHAT_INTERVIEW_REGEX.test(fullText);

    if (!company && !hasRejectedTag && !hasInterviewCard) continue;

    // 过滤我方/系统提示，仅保留有效对方回复或明确状态词
    const effectiveSnippet = LIEPIN_NON_REPLY_REGEX.test(snippet) ? '' : snippet;

    if (effectiveSnippet || hasRejectedTag || hasInterviewCard) {
      signals.push({
        source: 'liepin',
        company,
        title: '',
        snippet: effectiveSnippet,
        hasInterviewCard,
        hasRejectedTag,
      });
    }
  }

  return signals;
}
