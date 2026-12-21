import type { JobListItem, JobPosting } from '../../types';
import { buildJobPosting, cleanText, queryFirstText, stableHash } from './utils';

/**
 * 解码 Boss直聘 薪资私有字区（PUA Unicode U+E031 ~ U+E03A -> '0' ~ '9'）
 * 彻底解决读取 textContent 时数字显示为豆腐块乱码的问题。
 */
export function decodeBossSalary(raw: string): string {
  if (!raw) return '';
  return raw.replace(/[\uE031-\uE03A]/g, (ch) => {
    const digit = ch.charCodeAt(0) - 0xe031;
    return String(digit);
  });
}

/**
 * Boss直聘只读 DOM 提取适配器（当前选中岗位详情）
 * 严禁任何点击/写 DOM/调用平台私密接口操作。
 */
export function extractBossJob(doc: Document, url: string): JobPosting | null {
  const detailRoot: ParentNode =
    doc.querySelector('.job-detail-box') ??
    doc.querySelector('.job-detail-container') ??
    doc.querySelector('#main') ??
    doc;

  const title = queryFirstText(detailRoot, [
    '.job-detail-header .job-name',
    '.job-banner .name h1',
    '.job-name',
    'h1[title]',
    'h1',
  ]);

  const rawSalary = queryFirstText(detailRoot, [
    '.job-detail-header .job-salary',
    '.job-banner .salary',
    '.salary',
  ]);
  const salary = decodeBossSalary(rawSalary);

  const jdText = queryFirstText(detailRoot, [
    '.job-detail-body .desc',
    '.job-sec-text',
    '.job-detail-section .text',
    '[class*="job-sec-text"]',
  ]);

  if (!title || !jdText || jdText.length < 15) {
    return null;
  }

  const company =
    queryFirstText(detailRoot, [
      '.boss-info-attr',
      '.sider-company .company-info a[title]',
      '.sider-company .company-info',
      '.company-name',
    ])
      .split(/[·•\n]/)[0]
      ?.trim() || '未知公司';

  const city = queryFirstText(detailRoot, [
    '.job-detail-header .tag-list li:first-child',
    '.job-banner .text-city',
    '.location-address',
    '.job-area',
  ]);

  const hrName = queryFirstText(detailRoot, [
    '.boss-name',
    '.job-boss-info .name',
  ]);

  const hrActiveText = queryFirstText(detailRoot, [
    '.boss-active-time',
    '.boss-online-tag',
    '[class*="active-time"]',
  ]);

  const companyMeta = cleanText(
    doc.querySelector('.sider-company')?.textContent ||
      detailRoot.querySelector('.job-boss-info .boss-info-attr')?.textContent ||
      '',
  );
  const scaleMatch = companyMeta.match(/(\d+-\d+人|\d+人以上|少于\d+人)/);
  const stageMatch = companyMeta.match(/(已上市|不需要融资|未融资|[A-D]\+?轮|天使轮|战略融资)/);

  return buildJobPosting({
    source: 'boss',
    url,
    title,
    salary: salary || '薪资未标明',
    city: city || '城市未标明',
    company,
    companyScale: scaleMatch?.[1],
    companyStage: stageMatch?.[1],
    hrName: hrName || undefined,
    hrActiveText: hrActiveText || undefined,
    jdText,
  });
}

/** 获取 Boss直聘 左侧当前页可见的所有岗位卡片 DOM 节点 */
export function queryBossListCardElements(doc: Document): HTMLElement[] {
  const selectors = [
    '.rec-job-list .job-card-box',
    '.job-list-box .job-card-wrapper',
    '.search-job-result .job-card-wrapper',
    'li.job-card-wrapper',
    '.job-card-box',
    '.card-area',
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
 * Boss直聘只读整页列表扫描（一次提取当前页所有可见岗位卡片，0 点击、0 接口调用）
 */
export function extractBossJobList(doc: Document): JobListItem[] {
  const cards = queryBossListCardElements(doc);
  const items: JobListItem[] = [];

  cards.forEach((card, index) => {
    const title = queryFirstText(card, [
      '.job-name',
      '.job-title',
      'a[class*="job-name"]',
    ]);
    if (!title) return;

    const rawSalary = queryFirstText(card, [
      '.job-salary',
      '.salary',
      '[class*="salary"]',
    ]);
    const salary = decodeBossSalary(rawSalary) || '薪资未标明';

    const company =
      queryFirstText(card, [
        '.boss-name',
        '.company-name a',
        '.company-name',
        '[class*="company-name"]',
      ]) || '未知公司';

    const city =
      queryFirstText(card, [
        '.company-location',
        '.job-area',
        '.job-area-wrapper',
      ]) || '未知地区';

    const tagEls = Array.from(
      card.querySelectorAll('.tag-list li, .job-card-footer .tag-list li, ul.tag-list li, .job-info .tag-list li'),
    );
    const tags = Array.from(
      new Set(tagEls.map((el) => cleanText(el.textContent)).filter((t) => t.length > 0 && t.length <= 24)),
    );

    const isActive =
      card.classList.contains('active') ||
      card.classList.contains('is-active') ||
      Boolean(card.closest('.active'));

    items.push({
      id: `boss_list_${stableHash(`${company}:${title}:${salary}:${index}`)}`,
      domIndex: index,
      source: 'boss',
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
