import type { JobListItem, JobPosting } from '../../types';
import { buildJobPosting, cleanText, queryFirstText, stableHash } from './utils';

const LIEPIN_SALARY_REGEX = /\d+(?:\.\d+)?\s*[-~]\s*\d+(?:\.\d+)?\s*[kK万](?:[·•.]\d+薪)?|面议/;

/** 清洗猎聘标题（去掉混入的【城市】、急聘角标及薪资尾巴） */
function sanitizeLiepinTitle(raw: string): string {
  return cleanText(raw)
    .replace(/【[^】]*】/g, '')
    .replace(LIEPIN_SALARY_REGEX, '')
    .replace(/\s*(急聘|热招)\s*$/g, '')
    .trim();
}

/** 清洗猎聘城市名（过滤孤立的【】符号，兼容“成都-锦江区”格式） */
function sanitizeLiepinCity(raw: string): string {
  const cleaned = cleanText(raw).replace(/[【】[\]]/g, '').trim();
  return cleaned && cleaned.length <= 20 ? cleaned : '';
}

/** 清洗猎聘公司名（去掉招聘者卡片中的前导“· ”） */
function sanitizeLiepinCompany(raw: string): string {
  return cleanText(raw).replace(/^[·•\s]+/, '').trim();
}

/**
 * 获取猎聘当前页可见的所有岗位卡片 DOM 节点
 * 优先匹配实机验证的稳定语义类名 .jobCardPcContainer 与 data-tlg-elem-id
 */
export function queryLiepinListCardElements(doc: Document): HTMLElement[] {
  const selectors = [
    '.job-list-box .jobCardPcContainer',
    '.jobCardPcContainer',
    '[data-tlg-elem-id*="job_listcard"]',
    '[class*="jobCardPcContainer"]',
    '[class*="job-card-pc-container"]',
    '[class*="job-list-item"]',
    '[data-selector="job-card"]',
  ];
  for (const sel of selectors) {
    const nodes = Array.from(doc.querySelectorAll<HTMLElement>(sel));
    if (nodes.length > 0) {
      return nodes;
    }
  }
  return [];
}

/** 从单张猎聘卡片 DOM 中精准提取结构化字段 */
function parseLiepinCardFields(card: HTMLElement, pageUrl: string): {
  title: string;
  salary: string;
  company: string;
  city: string;
  tags: string[];
  url: string;
  hrName: string;
  hrActiveText: string;
  alreadyChatted: boolean;
} | null {
  const jobLinkEl = card.querySelector<HTMLAnchorElement>(
    'a[data-nick="job-detail-job-info"], a[href*="/job/"], a[href*="/a/"]',
  );

  // 1. 岗位名：优先 .jobTitleBox 下纯标题节点，避免把整条 <a> 的城市/薪资/经验拼在一起
  const rawTitle =
    queryFirstText(card, [
      '.jobTitleBox > div.ellipsis-1',
      '.jobTitleBox > div[title]',
      '[class*="jobTitleBox"] > div.ellipsis-1',
      '[class*="jobTitleBox"] > div[title]',
      '[class*="job-title"] .ellipsis-1',
      '[class*="job-title"] > div',
    ]) ||
    queryFirstText(card, ['.jobTitleBox', '[class*="job-title"]']);

  const title = sanitizeLiepinTitle(rawTitle);
  if (!title) return null;

  // 2. 城市：优先 .jobTitleBox 内带 ellipsis-1 的城市 span（跳过纯“【”符号）
  let city = '';
  const cityCandidates = Array.from(
    card.querySelectorAll(
      '.jobTitleBox span.ellipsis-1, [class*="jobTitleBox"] span.ellipsis-1, [class*="job-dq"], [class*="city"]',
    ),
  );
  for (const el of cityCandidates) {
    const c = sanitizeLiepinCity(el.textContent || '');
    if (c && c !== title) {
      city = c;
      break;
    }
  }
  if (!city) {
    const bracketMatch = cleanText(
      card.querySelector('.jobTitleBox, [class*="jobTitleBox"]')?.textContent || rawTitle,
    ).match(/【([^】]+)】/);
    if (bracketMatch?.[1]) {
      city = sanitizeLiepinCity(bracketMatch[1]);
    }
  }
  if (!city) city = '未知地区';

  // 3. 薪资：优先显式薪资类名，再从链接首行 span 中匹配薪资正则
  let salary = queryFirstText(card, [
    '[class*="job-salary"]',
    '[class*="jobSalary"]',
    '[class*="salary"]',
  ]);
  if (!salary && jobLinkEl) {
    const firstRowSpans = Array.from(jobLinkEl.querySelectorAll('div:first-child span'));
    for (const sp of firstRowSpans) {
      const t = cleanText(sp.textContent);
      if (LIEPIN_SALARY_REGEX.test(t)) {
        salary = t;
        break;
      }
    }
  }
  if (!salary) {
    salary = cleanText(card.textContent).match(LIEPIN_SALARY_REGEX)?.[0] || '薪资未标明';
  }

  // 4. 公司名：优先 data-nick="job-detail-company-info" 下的 .companyName
  const company =
    sanitizeLiepinCompany(
      queryFirstText(card, [
        '[data-nick="job-detail-company-info"] .companyName',
        '.jobCompanyInfoBox .companyName',
        '.companyName',
        '[class*="companyName"]',
        '[class*="company-name"]',
        '[class*="comp-name"]',
      ]),
    ) || '未知公司';

  // 5. 经验/学历/公司标签
  const labelNodes = Array.from(
    card.querySelectorAll(
      'a[data-nick="job-detail-job-info"] > div:nth-child(2) span, [class*="labels-tag"], [class*="job-labels"] span, .tag-list li',
    ),
  );
  const tags = Array.from(
    new Set(
      labelNodes
        .map((el) => cleanText(el.textContent))
        .filter(
          (t) =>
            t.length > 0 &&
            t.length <= 20 &&
            t !== '急聘' &&
            !LIEPIN_SALARY_REGEX.test(t) &&
            t !== city,
        ),
    ),
  );

  // 6. 详情页 URL（点击新开标签页用）
  let url = pageUrl;
  const href = jobLinkEl?.getAttribute('href') || '';
  if (href) {
    try {
      url = new URL(href, 'https://www.liepin.com').href;
    } catch {
      url = pageUrl;
    }
  }

  // 7. 招聘者信息 & 是否已显示「继续聊」
  const hrName = queryFirstText(card, ['.jobCardRightBox .recruiterName', '.recruiterName']);
  const hrActiveText = queryFirstText(card, [
    '.jobCardRightBox [class*="online"]',
    '.recruiter-info-box [class*="online"]',
  ]);
  const chatBtnText = queryFirstText(card, [
    '[data-nick="recruiter-info-box-chat-btn"]',
    '.chatBtnBox',
    '.jobCardRightBox button',
  ]);
  const alreadyChatted = chatBtnText.includes('继续聊');

  return {
    title,
    salary,
    company,
    city,
    tags,
    url,
    hrName,
    hrActiveText,
    alreadyChatted,
  };
}

/**
 * 猎聘整页列表只读扫描（支持首页推荐流 + 职位搜索页 + 分栏页）
 */
export function extractLiepinJobList(doc: Document, pageUrl = 'https://www.liepin.com/'): JobListItem[] {
  const cards = queryLiepinListCardElements(doc);
  const items: JobListItem[] = [];

  cards.forEach((card, index) => {
    const parsed = parseLiepinCardFields(card, pageUrl);
    if (!parsed) return;

    const isActive =
      card.classList.contains('active') ||
      card.className.toLowerCase().includes('active');

    items.push({
      id: `liepin_list_${stableHash(`${parsed.company}:${parsed.title}:${parsed.salary}:${index}`)}`,
      domIndex: index,
      source: 'liepin',
      url: parsed.url !== pageUrl ? parsed.url : undefined,
      title: parsed.title,
      salary: parsed.salary,
      company: parsed.company,
      city: parsed.city,
      tags: parsed.tags,
      isActive,
      alreadyChatted: parsed.alreadyChatted,
    });
  });

  return items;
}

/**
 * 从被点击「聊一聊 / 继续聊」的猎聘列表卡片中直接构造 JobPosting
 * 解决猎聘在列表页直接点击沟通按钮时，页面没有展开完整 JD 的问题
 */
export function extractLiepinJobFromCard(card: HTMLElement, pageUrl: string): JobPosting | null {
  const parsed = parseLiepinCardFields(card, pageUrl);
  if (!parsed) return null;

  const summaryParts = [
    `岗位：${parsed.title}`,
    `公司：${parsed.company}`,
    `薪资：${parsed.salary}`,
    `地区：${parsed.city}`,
  ];
  if (parsed.tags.length > 0) summaryParts.push(`标签：${parsed.tags.join(' / ')}`);
  if (parsed.hrName) summaryParts.push(`招聘者：${parsed.hrName}`);
  summaryParts.push('（来源：猎聘列表页直接沟通收录，打开详情页后可自动补全完整 JD）');

  return buildJobPosting({
    source: 'liepin',
    url: parsed.url,
    title: parsed.title,
    salary: parsed.salary,
    city: parsed.city,
    company: parsed.company,
    hrName: parsed.hrName || undefined,
    hrActiveText: parsed.hrActiveText || undefined,
    jdText: summaryParts.join('\n'),
  });
}

/** 通过“职位介绍 / 职位描述”标题锚点兜底提取 JD 正文 */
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
 * 猎聘独立详情页 & 分栏右侧详情只读 DOM 提取适配器
 * 兼容企业直招（/job/xxx.shtml）与猎头职位（/a/xxx.shtml）
 */
export function extractLiepinJob(doc: Document, url: string): JobPosting | null {
  // 独立详情页的顶部概要、招聘者、JD、公司卡分属不同 section/aside，需在合适范围内查找
  const isDetailContainer =
    doc.querySelector('[class*="job-detail-container"]') ??
    doc.querySelector('[class*="detail-container"]');
  const root: ParentNode = isDetailContainer ?? doc;

  const rawTitle = queryFirstText(root, [
    'section.job-apply-container .job-title',
    '.job-apply-content .name-box .job-title',
    '.job-apply-content .name-box .name',
    '.job-title-box h1',
    '[class*="job-title"] h1',
    '[class*="detail-title"]',
    'h1',
  ]);
  const title = sanitizeLiepinTitle(rawTitle);

  const salary =
    queryFirstText(root, [
      'section.job-apply-container .salary',
      '.job-apply-content .salary',
      '.job-title-box .salary',
      '[class*="job-salary"]',
      '[class*="salary"]',
    ]) || '薪资未标明';

  const jdText =
    queryFirstText(root, [
      'section.job-intro-container dd[data-selector="job-intro-content"]',
      '.job-intro-container dd[data-selector="job-intro-content"]',
      '[data-selector="job-intro-content"]',
      '.job-intro-container .paragraph-box',
      '[class*="job-intro"] dd',
      '[class*="job-desc"]',
    ]) || extractJdByHeadingAnchor(root);

  if (!title || !jdText || jdText.length < 15) {
    return null;
  }

  const company =
    sanitizeLiepinCompany(
      queryFirstText(root, [
        'div.company-info-container .company-card .name',
        '.company-info-container .name',
        'section.recruiter-container .title-box > span:nth-child(2)',
        '.company-card .company-name',
        '[class*="companyName"]',
        '[class*="company-name"]',
      ]),
    ) || '未知公司';

  const city =
    sanitizeLiepinCity(
      queryFirstText(root, [
        'section.job-apply-container .job-properties > span:first-child',
        '.job-properties span:first-child',
        '[class*="job-properties"] span:first-child',
        '.job-dq',
        '[class*="job-dq"]',
      ]),
    ) || '城市未标明';

  const hrName = queryFirstText(root, [
    'section.recruiter-container .name-box .name',
    'section.recruiter-container .name',
  ]);

  const hrActiveText = queryFirstText(root, [
    'section.recruiter-container .online',
    '.recruiter-info-box .active-tag',
    '[class*="online-status"]',
    '[class*="active-tag"]',
  ]);

  return buildJobPosting({
    source: 'liepin',
    url,
    title,
    salary,
    city,
    company,
    hrName: hrName || undefined,
    hrActiveText: hrActiveText || undefined,
    jdText,
  });
}
