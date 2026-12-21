import { describe, expect, it } from 'vitest';
import { DEFAULT_PREFERENCES, DEFAULT_SAMPLE_RESUME } from '../src/constants/defaults';
import { analyzeJobWithLlm, parseAndValidateAiResponse } from '../src/core/llmClient';
import { evaluateLocalRules } from '../src/core/ruleEngine';
import type { JobPosting } from '../src/types';

const sampleJob: JobPosting = {
  id: 'boss_1',
  source: 'boss',
  url: 'https://www.zhipin.com/job_detail/1.html',
  title: 'AI 前端全栈工程师',
  salary: '25-38K',
  city: '成都',
  company: '智云科技',
  jdText: '负责企业级 AI Copilot 前端流式交互、NestJS BFF 与 RAG 检索工具链研发。',
  extractedAt: Date.now(),
};

describe('LLM 推理客户端与严格 Schema 校验（No Silent Fallback）', () => {
  it('能够正常解析被 Markdown 代码块包裹的合法 JSON', () => {
    const raw = '```json\n' + JSON.stringify({
      score: 88,
      verdict: 'strong_recommend',
      summary: '技术栈与企业级 AI 全栈经验高度契合，建议优先投递。',
      matchHighlights: ['Vue3 + NestJS + RAG 全链路吻合'],
      riskAlerts: ['面试时可确认团队当前 AI 业务商业化阶段'],
      greetings: {
        technical: '您好，我有 6 年前端与 AI 全栈落地经验，主导过 Vue3+NestJS+RAG 企业级 Copilot 工作台，可发简历详聊。',
        concise: '您好，6 年 Vue3/TS/NestJS 与 AI Copilot 实战经验，人已在成都，期待进一步沟通。',
      },
    }) + '\n```';

    const result = parseAndValidateAiResponse(raw);
    expect(result.score).toBe(88);
    expect(result.verdict).toBe('strong_recommend');
    expect(result.greetings.technical).toContain('Copilot');
  });

  it('模型返回非法 JSON 或越界分数时严格抛错拦截，绝不静默降级造假', () => {
    expect(() => parseAndValidateAiResponse('抱歉，我无法分析这个岗位')).toThrow('拒绝静默降级');
    expect(() =>
      parseAndValidateAiResponse(
        JSON.stringify({
          score: 150,
          verdict: 'strong_recommend',
          summary: 'x',
          matchHighlights: [],
          riskAlerts: [],
          greetings: { technical: 'a', concise: 'b' },
        }),
      ),
    ).toThrow('score 字段非法');
  });

  it('缺少 API Key 时直接给出明确提示', async () => {
    const rule = evaluateLocalRules(sampleJob, DEFAULT_PREFERENCES);
    await expect(
      analyzeJobWithLlm({
        job: sampleJob,
        localRule: rule,
        resumeMarkdown: DEFAULT_SAMPLE_RESUME,
        preferences: DEFAULT_PREFERENCES,
        llm: { baseUrl: 'https://api.deepseek.com', model: 'deepseek-chat', apiKey: '' },
      }),
    ).rejects.toThrow('API Key');
  });

  it('遇到 401 鉴权失败立即中止不盲目重试', async () => {
    const rule = evaluateLocalRules(sampleJob, DEFAULT_PREFERENCES);
    let callCount = 0;
    const mockFetch = (async () => {
      callCount++;
      return new Response('Unauthorized', { status: 401 });
    }) as typeof fetch;

    await expect(
      analyzeJobWithLlm({
        job: sampleJob,
        localRule: rule,
        resumeMarkdown: DEFAULT_SAMPLE_RESUME,
        preferences: DEFAULT_PREFERENCES,
        llm: { baseUrl: 'https://api.deepseek.com', model: 'deepseek-chat', apiKey: 'sk-invalid' },
        fetchImpl: mockFetch,
      }),
    ).rejects.toThrow('401');
    expect(callCount).toBe(1);
  });
});
