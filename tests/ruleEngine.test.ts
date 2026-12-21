import { describe, expect, it } from 'vitest';
import { DEFAULT_PREFERENCES } from '../src/constants/defaults';
import {
  classifyHrActivity,
  evaluateJobList,
  evaluateLocalRules,
  parseSalaryRangeK,
} from '../src/core/ruleEngine';
import type { JobListItem, JobPosting } from '../src/types';

function makeJob(partial: Partial<JobPosting>): JobPosting {
  return {
    id: 'boss_test1',
    source: 'boss',
    url: 'https://www.zhipin.com/job_detail/test.html',
    title: 'AI 前端全栈工程师',
    salary: '25-40K·15薪',
    city: '成都',
    company: '星辰智能科技',
    hrActiveText: '刚刚活跃',
    jdText: '负责 Vue3、TypeScript、NestJS 与 RAG / MCP 医疗 AI 工作台落地开发。',
    extractedAt: Date.now(),
    ...partial,
  };
}

describe('本地 0ms 规则预筛引擎', () => {
  it('正确解析 K 与 万 两种薪资格式，忽略日薪', () => {
    expect(parseSalaryRangeK('25-40K·15薪')).toEqual({ minK: 25, maxK: 40 });
    expect(parseSalaryRangeK('2万-3.5万')).toEqual({ minK: 20, maxK: 35 });
    expect(parseSalaryRangeK('400-500元/天')).toEqual({});
  });

  it('准确分级 HR 活跃度', () => {
    expect(classifyHrActivity('刚刚活跃')).toBe('hot');
    expect(classifyHrActivity('本周活跃')).toBe('normal');
    expect(classifyHrActivity('半年前活跃')).toBe('cold');
    expect(classifyHrActivity('')).toBe('unknown');
  });

  it('高质量自研 AI 全栈岗：零外包风险 + 命中核心技能', () => {
    const res = evaluateLocalRules(makeJob({}), DEFAULT_PREFERENCES);
    expect(res.outsourcingRisk).toBe('none');
    expect(res.hrActivityLevel).toBe('hot');
    expect(res.cityMatched).toBe(true);
    expect(res.salaryWarning).toBeUndefined();
    expect(res.matchedSkills).toEqual(expect.arrayContaining(['Vue3', 'TypeScript', 'NestJS', 'RAG', 'MCP']));
  });

  it('外包公司黑名单 + 驻场关键词触发 high 高风险预警', () => {
    const res = evaluateLocalRules(
      makeJob({
        company: '中软国际科技服务有限公司',
        jdText: '负责前端页面开发，需驻场甲方银行项目组，接受加班。',
      }),
      DEFAULT_PREFERENCES,
    );
    expect(res.outsourcingRisk).toBe('high');
    expect(res.outsourcingHits).toEqual(expect.arrayContaining(['公司:中软国际', '驻场', '接受加班']));
  });

  it('短词 OD 采用边界匹配，不会误伤 Node.js / Good', () => {
    const safeRes = evaluateLocalRules(
      makeJob({ jdText: '精通 Node.js 与 Good architecture 设计模式' }),
      DEFAULT_PREFERENCES,
    );
    expect(safeRes.outsourcingHits).not.toContain('OD');

    const hitRes = evaluateLocalRules(
      makeJob({ jdText: '诚聘大厂 OD 前端工程师，Vue3 方向' }),
      DEFAULT_PREFERENCES,
    );
    expect(hitRes.outsourcingHits).toContain('OD');
  });

  it('薪资上限低于底线时给出明确预警', () => {
    const res = evaluateLocalRules(makeJob({ salary: '12-16K' }), DEFAULT_PREFERENCES);
    expect(res.salaryWarning).toContain('低于你的薪资底线');
  });

  it('整页列表本地初筛：高匹配自研岗自动排在外包/低薪岗前面', () => {
    const items: JobListItem[] = [
      {
        id: '1',
        domIndex: 0,
        source: 'boss',
        title: '前端开发外包',
        salary: '14-18K',
        company: '中软国际',
        city: '成都',
        tags: ['Vue'],
        isActive: false,
      },
      {
        id: '2',
        domIndex: 1,
        source: 'boss',
        title: 'AI 全栈工程师',
        salary: '30-45K·15薪',
        company: 'Moka',
        city: '成都',
        tags: ['Vue3', 'TypeScript', 'AI', 'Node.js'],
        isActive: false,
      },
    ];
    const sorted = evaluateJobList(items, DEFAULT_PREFERENCES);
    expect(sorted[0].id).toBe('2');
    expect(sorted[0].localRule?.outsourcingRisk).toBe('none');
    expect(sorted[1].localRule?.outsourcingRisk).toBe('high');
  });
});
