import type { JobListItem, JobPosting } from '../../types';
import {
  decodeBossSalary,
  extractBossJob,
  extractBossJobList,
  queryBossListCardElements,
} from './boss';
import { extractLagouJob } from './lagou';
import {
  extractLiepinJob,
  extractLiepinJobFromCard,
  extractLiepinJobList,
  queryLiepinListCardElements,
} from './liepin';
import { detectJobSource } from './utils';

export { detectJobSource, buildJobPosting, cleanText, stableHash } from './utils';
export {
  decodeBossSalary,
  queryBossListCardElements,
  queryLiepinListCardElements,
  extractLiepinJobFromCard,
};

/**
 * 根据当前页面 URL 自动分发到对应招聘平台只读详情适配器
 */
export function extractJobFromDocument(doc: Document, url: string): JobPosting | null {
  const source = detectJobSource(url);
  if (source === 'boss') return extractBossJob(doc, url);
  if (source === 'liepin') return extractLiepinJob(doc, url);
  if (source === 'lagou') return extractLagouJob(doc, url);
  return null;
}

/**
 * 只读扫描当前页所有可见岗位列表卡片（支持 Boss直聘 + 猎聘）
 */
export function extractJobListFromDocument(doc: Document, url: string): JobListItem[] {
  const source = detectJobSource(url);
  if (source === 'boss') return extractBossJobList(doc);
  if (source === 'liepin') return extractLiepinJobList(doc, url);
  return [];
}

/**
 * 根据站点获取当前页列表卡片 DOM（用于平滑滚动高亮定位）
 */
export function queryListCardElements(doc: Document, url: string): HTMLElement[] {
  const source = detectJobSource(url);
  if (source === 'boss') return queryBossListCardElements(doc);
  if (source === 'liepin') return queryLiepinListCardElements(doc);
  return [];
}
