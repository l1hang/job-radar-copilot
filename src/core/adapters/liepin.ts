import type { JobListItem, JobPosting } from '../../types';
import { buildJobPosting, cleanText, queryFirstText, stableHash } from './utils';

const LIEPIN_SALARY_REGEX = /\d+(?:\.\d+)?\s*[-~]\s*\d+(?:\.\d+)?\s*[kK万]/;

/**
 * 获取猎聘左侧当前页可见的所有岗位卡片 DOM 节点
 * 兼容常规类名与 React CSS Modules 哈希类名
 */
export function queryLiepinListCardElements(doc: Document): HTMLElement[] {
  const selectors = [
    '.job-list-box .job-card-pc-container',
    '[class*="job-card-pc-container"]',
    '[class*="job-list-item"]',
    '[data-selector="job-card"]',
    '.left-list-box [class*="job-card"]',
    '[class*="rec-job-list"] [class*="job-card"]',
  ];
  for (const sel of selectors) {
    const nodes = Array.from(doc.querySelectorAll<HTMLElement>(sel));
    if (nodes.length > 0) {
      return nodes;
    }
  }
  return [];
}

/**
 * 猎聘整页列表只读扫描（支持新版左列表右详情分栏与搜索列表页）
 */
export function extractLiepinJobList(doc: Document): JobListItem[] {
  const cards = queryLiepinListCardElements(doc);
  const items: JobListItem[] = [];

  cards.forEach((card, index) => {
    const title = queryFirstText(card, [
      '[class*="job-title"] .ellipsis-1',
      '[class*="job-title"]',
      '.job-title-box',
      'a[href*="/job/"]',
    ]);
    if (!title) return;

    const salary =
      queryFirstText(card, [
        '[class*="job-salary"]',
        '[class*="salary"]',
      ]) ||
      cleanText(card.textContent).match(LIEPIN_SALARY_REGEX)?.[0] ||
      '薪资未标明';

    const company =
      queryFirstText(card, [
        '[class*="company-name"]',
        '[class*="comp-name"]',
        '.company-name',
      ]) || '未知公司';

    const city =
      queryFirstText(card, [
        '[class*="job-dq"]',
        '[class*="dq"]',
        '[class*="city"]',
        '[class*="area"]',
      ]) || '未知地区';

    const labelNodes = Array.from(
      card.querySelectorAll('[class*="labels-tag"], [class*="job-labels"] span, .tag-list li'),
    );
    const tags = Array.from(
      new Set(
        labelNodes
          .map((el) => cleanText(el.textContent))
          .filter((t) => t.length > 0 && t.length <= 20),
      ),
    );

    const isActive =
      card.classList.contains('active') ||
      card.className.toLowerCase().includes('active') ||
      Boolean(card.closest('[class*="active"]'));

    items.push({
      id: `liepin_list_${stableHash(`${company}:${title}:${salary}:${index}`)}`,
      domIndex: index,
      source: 'liepin',
      title,
      salary,
      company,
      city,
      tags,
      isActive,
    });
  });

  return items;
}

/** 通过“职位描述”标题锚点兜底提取 JD 正文（抗 CSS Modules 哈希改版） */
function extractJdByHeadingAnchor(root: ParentNode): string {
  const candidates = Array.from(root.querySelectorAll('h2, h3, h4, dt, div, section'));
  for (const el of candidates) {
    const ownText = cleanText(el.textContent);
    if (ownText === '职位描述' || ownText === '职位介绍' || ownText === '岗位职责') {
      const siblingText = cleanText(el.nextElementSibling?.textContent);
      if (siblingText.length >= 20) return siblingText;
      const parentText = cleanText(el.parentElement?.textContent)
        .replace(/^职位描述|^职位介绍|^岗位职责/, '')
        .trim();
      if (parentText.length >= 20) return parentText;
    }
  }
  return '';
}

/**
 * 猎聘网页端只读 DOM 提取适配器（同时兼容老版独立详情页 + 新版分栏右侧详情）
 */
export function extractLiepinJob(doc: Document, url: string): JobPosting | null {
  const detailRoot: ParentNode =
    doc.querySelector('[class*="job-detail-container"]') ??
    doc.querySelector('[class*="detail-container"]') ??
    doc.querySelector('.job-apply-container') ??
    doc;

  const title = queryFirstText(detailRoot, [
    '.job-apply-content .name-box .name',
    '.job-title-box h1',
    '[class*="job-title"] h1',
    '[class*="detail-title"]',
    '[class*="job-name"]',
    'h1',
  ]);

  const salary =
    queryFirstText(detailRoot, [
      '.job-apply-content .salary',
      '.job-title-box .salary',
      '[class*="job-salary"]',
      '[class*="salary"]',
    ]) || '薪资未标明';

  const jdText =
    queryFirstText(detailRoot, [
      '.job-intro-container dd[data-selector="job-intro-content"]',
      '.job-intro-container .paragraph-box',
      '[data-selector="job-intro-content"]',
      '[class*="job-intro"] dd',
      '[class*="job-desc"]',
      '[class*="paragraph-box"]',
    ]) || extractJdByHeadingAnchor(detailRoot);

  if (!title || !jdText || jdText.length < 15) {
    return null;
  }

  const company =
    queryFirstText(detailRoot, [
      '.company-info-container .name',
      '.company-card .company-name',
      '[class*="company-name"]',
      '[class*="recruiter-info"] [class*="company"]',
    ]) || '未知公司';

  const city =
    queryFirstText(detailRoot, [
      '.job-properties span:first-child',
      '[class*="job-properties"] span:first-child',
      '.job-dq',
      '[class*="job-dq"]',
    ]) || '城市未标明';

  const hrActiveText = queryFirstText(detailRoot, [
    '.recruiter-info-box .active-tag',
    '[class*="online-status"]',
    '[class*="active-tag"]',
    '[class*="active-time"]',
  ]);

  return buildJobPosting({
    source: 'liepin',
    url,
    title,
    salary,
    city,
    company,
    hrActiveText: hrActiveText || undefined,
    jdText,
  });
}
