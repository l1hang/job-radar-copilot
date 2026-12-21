import type { JobPosting } from '../../types';
import { buildJobPosting, queryFirstText } from './utils';

/**
 * 猎聘网页端只读 DOM 提取适配器
 */
export function extractLiepinJob(doc: Document, url: string): JobPosting | null {
  const title = queryFirstText(doc, [
    '.job-apply-content .name-box .name',
    '.job-title-box h1',
    'h1',
  ]);
  const salary = queryFirstText(doc, [
    '.job-apply-content .salary',
    '.job-title-box .salary',
    '[class*="salary"]',
  ]);
  const jdText = queryFirstText(doc, [
    '.job-intro-container dd[data-selector="job-intro-content"]',
    '.job-intro-container .paragraph-box',
    '[class*="job-intro"] dd',
  ]);

  if (!title || !jdText || jdText.length < 15) {
    return null;
  }

  const company =
    queryFirstText(doc, [
      '.company-info-container .name',
      '.company-card .company-name',
      '[class*="company-name"]',
    ]) || '未知公司';

  const city = queryFirstText(doc, [
    '.job-properties span:first-child',
    '.job-dq',
  ]);

  const hrActiveText = queryFirstText(doc, [
    '.recruiter-info-box .active-tag',
    '[class*="active-time"]',
  ]);

  return buildJobPosting({
    source: 'liepin',
    url,
    title,
    salary: salary || '薪资未标明',
    city: city || '城市未标明',
    company,
    hrActiveText: hrActiveText || undefined,
    jdText,
  });
}
