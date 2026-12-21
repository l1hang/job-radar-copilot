import type { JobPosting } from '../../types';
import { buildJobPosting, queryFirstText } from './utils';

/**
 * 拉勾网页端只读 DOM 提取适配器
 */
export function extractLagouJob(doc: Document, url: string): JobPosting | null {
  const title = queryFirstText(doc, [
    '.position-head .position-content-l .name',
    '.job-name h1',
    'h1',
  ]);
  const salary = queryFirstText(doc, [
    '.position-head .salary',
    '.job_request .salary',
  ]);
  const jdText = queryFirstText(doc, [
    '.job_bt .job-detail',
    '#job_detail .job_bt',
  ]);

  if (!title || !jdText || jdText.length < 15) {
    return null;
  }

  const company =
    queryFirstText(doc, [
      '.job_company .fl-cn',
      '.position-head .company',
    ]) || '未知公司';

  const city = queryFirstText(doc, [
    '.job_request span:nth-child(2)',
  ]).replace(/\//g, '').trim();

  return buildJobPosting({
    source: 'lagou',
    url,
    title,
    salary: salary || '薪资未标明',
    city: city || '城市未标明',
    company,
    jdText,
  });
}
