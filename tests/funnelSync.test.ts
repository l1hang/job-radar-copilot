import { describe, expect, it } from 'vitest';
import { DEFAULT_PREFERENCES } from '../src/constants/defaults';
import {
  applyChatSyncSignals,
  classifyChatSignalStatus,
  upsertGreetedJob,
} from '../src/core/funnelSync';
import { evaluateLocalRules } from '../src/core/ruleEngine';
import type { ChatStatusSignal, FunnelRecord, JobPosting } from '../src/types';

function makeJob(partial: Partial<JobPosting> = {}): JobPosting {
  return {
    id: 'boss_crm_1',
    source: 'boss',
    url: 'https://www.zhipin.com/job_detail/crm1.html',
    title: 'AI全栈开发工程师',
    salary: '25-40K·15薪',
    city: '成都',
    company: '星辰智能科技',
    jdText: '负责 Vue3、NestJS 与 RAG / MCP 企业级工作台研发。',
    extractedAt: Date.now(),
    ...partial,
  };
}

describe('被动感知求职 CRM 漏斗自动同步（v0.3.0）', () => {
  it('真实点击「立即沟通」自动收录为 greeted，且已约面岗位绝不倒退', () => {
    const job = makeJob();
    const rule = evaluateLocalRules(job, DEFAULT_PREFERENCES);

    const first = upsertGreetedJob([], job, rule);
    expect(first.changed).toBe(true);
    expect(first.isNew).toBe(true);
    expect(first.records[0].status).toBe('greeted');
    expect(first.records[0].autoSyncedReason).toContain('立即沟通');

    // 模拟已手动推进到 interviewing，再次点击不会倒退回 greeted
    const promoted: FunnelRecord[] = [{ ...first.records[0], status: 'interviewing' }];
    const second = upsertGreetedJob(promoted, job, rule);
    expect(second.records[0].status).toBe('interviewing');
  });

  it('支持「继续沟通」历史补录与「更换沟通岗位」确认收录且幂等去重', () => {
    const oldJob = makeJob({ id: 'j_old', title: '前端架构师' });
    const newJob = makeJob({ id: 'j_new', title: 'AI 应用架构师' });
    const rule = evaluateLocalRules(oldJob, DEFAULT_PREFERENCES);

    const cont = upsertGreetedJob([], oldJob, rule, null, 'continue_chat');
    expect(cont.records).toHaveLength(1);
    expect(cont.records[0].status).toBe('greeted');
    expect(cont.records[0].autoSyncedReason).toContain('继续沟通');

    // 先点立即沟通再点换岗弹窗确认，同一岗位保持幂等 1 条且原因更新为换岗确认
    const startNew = upsertGreetedJob(cont.records, newJob, rule, null, 'start_chat');
    const switchConfirm = upsertGreetedJob(startNew.records, newJob, rule, null, 'switch_job');
    expect(switchConfirm.records).toHaveLength(2);
    expect(switchConfirm.records[0].job.title).toBe('AI 应用架构师');
    expect(switchConfirm.records[0].autoSyncedReason).toContain('更换沟通岗位');
  });

  it('准确识别聊天页信号对应的漏斗状态（interviewing > rejected > chatting）', () => {
    expect(
      classifyChatSignalStatus({
        company: '星辰智能科技',
        title: 'AI全栈开发工程师',
        snippet: '对方发来面试邀请：本周四下午3点视频面试',
        hasInterviewCard: true,
        hasRejectedTag: false,
      }),
    ).toBe('interviewing');

    expect(
      classifyChatSignalStatus({
        company: '星辰智能科技',
        title: 'AI全栈开发工程师',
        snippet: '非常遗憾，当前岗位暂不匹配',
        hasInterviewCard: false,
        hasRejectedTag: true,
      }),
    ).toBe('rejected');

    expect(
      classifyChatSignalStatus({
        company: '星辰智能科技',
        title: 'AI全栈开发工程师',
        snippet: '您好，方便发一份附件简历吗？',
        hasInterviewCard: false,
        hasRejectedTag: false,
      }),
    ).toBe('chatting');

    // BUG-006 回归：HR 礼貌婉拒“不好意思，不太合适哦”应精准归类为 rejected
    expect(
      classifyChatSignalStatus({
        company: '中码科技',
        title: '中高级开发工程师（Python / AI 方向）',
        snippet: '不好意思，不太合适哦',
        hasInterviewCard: false,
        hasRejectedTag: false,
      }),
    ).toBe('rejected');

    // 我方刚发出的 [送达]/[已读] 消息不应误判为 chatting
    expect(
      classifyChatSignalStatus({
        company: '远海国际',
        title: '',
        snippet: '[送达]您好，8年资深前端，具备全栈与AI应用实践',
        hasInterviewCard: false,
        hasRejectedTag: false,
      }),
    ).toBeNull();
  });

  it('聊天页批量信号自动推进漏斗状态，不倒退、不覆写已归档', () => {
    const job1 = makeJob({ id: 'j1', company: '星辰智能科技', title: 'AI全栈开发工程师' });
    const job2 = makeJob({ id: 'j2', company: '云端数据', title: '高级前端架构师' });
    const rule = evaluateLocalRules(job1, DEFAULT_PREFERENCES);

    const records: FunnelRecord[] = [
      { job: job1, localRule: rule, status: 'greeted', updatedAt: 1000 },
      { job: job2, localRule: rule, status: 'archived', updatedAt: 1000 },
    ];

    const signals: ChatStatusSignal[] = [
      {
        company: '星辰智能科技',
        title: 'AI全栈开发工程师',
        snippet: '邀请您面试，请查收面试邀请卡片',
        hasInterviewCard: true,
        hasRejectedTag: false,
      },
      {
        company: '云端数据',
        title: '高级前端架构师',
        snippet: '您好，方便发一份简历吗',
        hasInterviewCard: false,
        hasRejectedTag: false,
      },
    ];

    const res = applyChatSyncSignals(records, signals);
    expect(res.updatedCount).toBe(1);
    expect(res.records[0].status).toBe('interviewing');
    expect(res.records[0].autoSyncedReason).toContain('已约面');
    // 已归档记录保持原样
    expect(res.records[1].status).toBe('archived');
  });

  it('按招聘平台严格隔离漏斗数据：Boss 与猎聘同公司同岗位互不覆盖、消息信号绝不跨平台污染', () => {
    const bossJob = makeJob({
      id: 'boss_same_1',
      source: 'boss',
      company: '星辰智能科技',
      title: '前端开发工程师',
    });
    const liepinJob = makeJob({
      id: 'liepin_same_1',
      source: 'liepin',
      url: 'https://www.liepin.com/job/1987215917.shtml',
      company: '星辰智能科技',
      title: '前端开发工程师',
    });
    const rule = evaluateLocalRules(bossJob, DEFAULT_PREFERENCES);

    const step1 = upsertGreetedJob([], bossJob, rule, null, 'start_chat');
    const step2 = upsertGreetedJob(step1.records, liepinJob, rule, null, 'continue_chat');

    // 两平台记录各自独立保存，不互相覆盖
    expect(step2.records).toHaveLength(2);
    expect(step2.records[0].job.source).toBe('liepin');
    expect(step2.records[0].autoSyncedReason).toContain('继续聊');
    expect(step2.records[1].job.source).toBe('boss');
    expect(step2.records[1].autoSyncedReason).toContain('立即沟通');

    // 猎聘沟通抽屉发来婉拒信号时，只更新猎聘记录，绝不改动 Boss 记录
    const synced = applyChatSyncSignals(step2.records, [
      {
        source: 'liepin',
        company: '星辰智能科技',
        title: '',
        snippet: '不好意思，不太合适哦',
        hasInterviewCard: false,
        hasRejectedTag: true,
      },
    ]);
    expect(synced.updatedCount).toBe(1);
    expect(synced.records.find((r) => r.job.source === 'liepin')?.status).toBe('rejected');
    expect(synced.records.find((r) => r.job.source === 'boss')?.status).toBe('greeted');

    // 猎聘 [未读] / [优先沟通] / 简历隐藏提示不应误判为对方已回复
    expect(
      classifyChatSignalStatus({
        source: 'liepin',
        company: '华望系统',
        title: '',
        snippet: '[未读] 您好，8年资深前端',
        hasInterviewCard: false,
        hasRejectedTag: false,
      }),
    ).toBeNull();
    expect(
      classifyChatSignalStatus({
        source: 'liepin',
        company: '华望系统',
        title: '',
        snippet: '您的简历已隐藏，当前企业招聘方无法查看',
        hasInterviewCard: false,
        hasRejectedTag: false,
      }),
    ).toBeNull();
  });
});
