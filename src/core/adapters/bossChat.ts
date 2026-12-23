import type { ChatStatusSignal } from '../../types';
import { cleanText, queryFirstText } from './utils';

export const CHAT_REJECT_REGEX =
  /(不合适|不太合适|不太匹配|不太符合|不太相符|不匹配|不符合|暂不匹配|暂不考虑|暂时不考虑|先不考虑|已结束招聘|岗位已关闭|停止招聘|已招满|已招到|人员已满|非常遗憾|很遗憾|不招了)/;

export const CHAT_INTERVIEW_REGEX =
  /(邀请您面试|面试邀请|已接受面试|面试时间|约您面试|安排一面|线上面试|视频面试|已约面)/;

/** 判断当前是否为 Boss直聘 聊天/消息页 */
export function isBossChatPage(url: string): boolean {
  try {
    const u = new URL(url);
    return u.hostname.includes('zhipin.com') && u.pathname.includes('/chat');
  } catch {
    return false;
  }
}

/**
 * Boss直聘「消息」页纯只读状态扫描（零点击、零额外请求）
 * 1. 读取右侧当前打开的会话窗口（公司名、岗位名与对方发来的消息内容，精度最高）；
 * 2. 读取左侧可见会话列表（公司名、岗位名、最近摘要与“不合适”标签）。
 */
export function extractBossChatSignals(doc: Document): ChatStatusSignal[] {
  const signals: ChatStatusSignal[] = [];

  // 1. 左侧会话列表项
  const listSelectors = [
    '.user-list .friend-content',
    '.chat-user .friend-content',
    '.geek-item',
    'li[role="listitem"]',
  ];
  let listItems: HTMLElement[] = [];
  for (const sel of listSelectors) {
    const found = Array.from(doc.querySelectorAll<HTMLElement>(sel));
    if (found.length > 0) {
      listItems = found;
      break;
    }
  }

  for (const item of listItems) {
    const company = queryFirstText(item, [
      '.company-name',
      '.name-box .company',
      '.title-box .gray',
      '.name-box span:nth-child(2)',
      '.extra-info',
    ]);
    const title = queryFirstText(item, [
      '.job-name',
      '.position-name',
      '.name-box .job',
    ]);
    const snippet = queryFirstText(item, [
      '.last-msg-text',
      '.last-msg',
      '.msg-text',
      '.gray.last-msg',
    ]);
    const fullItemText = cleanText(item.textContent);
    const hasRejectedTag =
      Boolean(item.querySelector('[class*="inappropriate"], [class*="reject"]')) ||
      CHAT_REJECT_REGEX.test(fullItemText);
    const hasInterviewCard = CHAT_INTERVIEW_REGEX.test(fullItemText);

    if (company || title) {
      signals.push({
        source: 'boss',
        company: company || fullItemText.slice(0, 24),
        title: title || '',
        snippet: snippet || '',
        hasInterviewCard,
        hasRejectedTag,
      });
    }
  }

  // 2. 右侧当前打开的会话详情窗口（以整块右侧会话容器为根，避免 top-info 与 position-content 兄弟节点隔离导致漏抓）
  const convRoot: ParentNode | null =
    doc.querySelector('.chat-conversation') ??
    doc.querySelector('.conversation-box') ??
    doc.querySelector('.chat-record');

  if (convRoot) {
    const activeTitle = queryFirstText(convRoot, [
      '.position-content .position-name',
      '.position-main .position-name',
      '.position-info .position-name',
      '.position-name',
      '.job-name',
      'a[href*="job_detail"]',
    ]);

    let activeCompany = queryFirstText(convRoot, [
      '.top-info .company-name',
      '.base-info .company-name',
      '.boss-info .company',
      '.top-info .base-info span:nth-child(2)',
      '.base-info span:nth-child(2)',
      '.company-name',
    ]);

    // 兜底：若顶部栏以“朱云雪 中码科技 人力资源经理”纯文本呈现，直接取顶部栏文本供子串匹配
    if (!activeCompany) {
      activeCompany = queryFirstText(convRoot, [
        '.top-info .base-info',
        '.top-info',
        '.base-info',
      ]);
    }

    const chatBody =
      convRoot.querySelector('.chat-message') ??
      convRoot.querySelector('.message-content') ??
      convRoot;

    // 优先只提取对方（HR）发来的消息气泡，避免把我方打招呼内容误判为对方回复
    const friendNodes = Array.from(
      chatBody.querySelectorAll('.item-friend, [class*="item-friend"], .message-item:not(.item-myself)'),
    );
    const friendText = cleanText(friendNodes.map((n) => n.textContent || '').join('\n'));
    const allBodyText = cleanText(chatBody.textContent);
    const effectiveText = friendText || allBodyText;

    const hasInterviewCard =
      Boolean(chatBody.querySelector('[class*="interview"]')) ||
      CHAT_INTERVIEW_REGEX.test(allBodyText);
    const hasRejectedTag = CHAT_REJECT_REGEX.test(effectiveText);

    const recentSnippet = effectiveText.slice(-300);

    if (activeTitle || activeCompany) {
      signals.unshift({
        source: 'boss',
        company: activeCompany,
        title: activeTitle,
        snippet: recentSnippet,
        hasInterviewCard,
        hasRejectedTag,
      });
    }
  }

  return signals;
}
