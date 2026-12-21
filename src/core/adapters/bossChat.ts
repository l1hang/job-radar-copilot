import type { ChatStatusSignal } from '../../types';
import { cleanText, queryFirstText } from './utils';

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
 * 1. 读取左侧可见会话列表中的公司名、岗位名、最近摘要与“不合适”标签；
 * 2. 若右侧当前打开了某条会话，一并读取当前会话的面试卡片/最近消息上下文。
 */
export function extractBossChatSignals(doc: Document): ChatStatusSignal[] {
  const signals: ChatStatusSignal[] = [];

  // 1. 左侧会话列表项
  const listSelectors = [
    '.user-list .friend-content',
    '.chat-user .friend-content',
    'li[role="listitem"]',
    '.geek-item',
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
      /不合适/.test(fullItemText);
    const hasInterviewCard = /面试邀请|邀请面试|已约面/.test(fullItemText);

    if (company || title) {
      signals.push({
        company: company || fullItemText.slice(0, 20),
        title: title || '',
        snippet: snippet || fullItemText.slice(0, 80),
        hasInterviewCard,
        hasRejectedTag,
      });
    }
  }

  // 2. 右侧当前打开的会话详情窗口（精度最高）
  const activeHeader =
    doc.querySelector('.chat-conversation .top-info') ??
    doc.querySelector('.conversation-box .position-content') ??
    doc.querySelector('.chat-record .position-info');

  if (activeHeader) {
    const activeTitle = queryFirstText(activeHeader, [
      '.position-name',
      '.job-name',
      'a[href*="job_detail"]',
    ]);
    const activeCompany = queryFirstText(activeHeader, [
      '.company-name',
      '.boss-info .company',
      '.base-info span:nth-child(2)',
    ]);

    const chatBody =
      doc.querySelector('.chat-message') ??
      doc.querySelector('.message-content') ??
      doc.querySelector('.chat-conversation');
    const bodyText = cleanText(chatBody?.textContent);
    const hasInterviewCard =
      Boolean(chatBody?.querySelector('[class*="interview"]')) ||
      /邀请您面试|面试邀请|已接受面试/.test(bodyText);
    const hasRejectedTag = /不合适|已结束招聘|暂不匹配/.test(bodyText);

    // 仅取最后 300 字作为最新动向摘要
    const recentSnippet = bodyText.slice(-300);

    if (activeTitle || activeCompany) {
      signals.unshift({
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
