import type { JobPosting, JobSource } from '../../types';

/** 简单稳定的短 hash，用于生成岗位去重主键 */
export function stableHash(input: string): string {
  let hash = 5381;
  for (let i = 0; i < input.length; i++) {
    hash = ((hash << 5) + hash + input.charCodeAt(i)) >>> 0;
  }
  return hash.toString(36);
}

/** 规范化提取的文本（去除多余换行和空白） */
export function cleanText(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** 按优先级列表查询第一个非空文本节点 */
export function queryFirstText(root: ParentNode, selectors: string[]): string {
  for (const sel of selectors) {
    const el = root.querySelector(sel);
    const text = cleanText(el?.textContent);
    if (text) return text;
  }
  return '';
}

/** 根据 URL 识别招聘平台 */
export function detectJobSource(url: string): JobSource | null {
  try {
    const host = new URL(url).hostname.toLowerCase();
    if (host.includes('zhipin.com')) return 'boss';
    if (host.includes('liepin.com')) return 'liepin';
    if (host.includes('lagou.com')) return 'lagou';
    return null;
  } catch {
    return null;
  }
}

/** 构造统一岗位对象 */
export function buildJobPosting(
  partial: Omit<JobPosting, 'id' | 'extractedAt'>,
): JobPosting {
  const key = `${partial.source}:${partial.company}:${partial.title}:${partial.salary}:${partial.url.split('?')[0]}`;
  return {
    ...partial,
    id: `${partial.source}_${stableHash(key)}`,
    extractedAt: Date.now(),
  };
}
