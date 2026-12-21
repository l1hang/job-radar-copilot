import type {
  AiAnalysisResult,
  AiVerdict,
  BatchScreenItem,
  JobListItem,
  JobPosting,
  LlmConfig,
  LocalRuleResult,
  UserPreferences,
} from '../types';

const VALID_VERDICTS: AiVerdict[] = ['strong_recommend', 'worth_trying', 'cautious', 'skip'];

export const SYSTEM_PROMPT = `你是一位拥有 10 年经验的资深互联网技术招聘顾问与求职策略专家，专精国内中高端技术岗（前端架构、AI 全栈、后端、产品研发）的 JD 拆解与简历匹配评估。

你的任务是：严格对照【求职者简历画像】与【目标岗位 JD】，完成客观的匹配度评估、风险/避坑诊断，并撰写 2 条高回复率的 Boss直聘首轮打招呼文案。

必须遵守以下硬性规则：
1. 绝对诚实与防幻觉：所有匹配亮点和招呼语中提及的技术栈、项目成果与数据，必须严格出自【求职者简历画像】，严禁编造任何简历中不存在的经历或数据。
2. 客观避坑优先：如果岗位存在明显外包/劳务派遣/驻场特征、核心技术栈严重错位、薪资倒挂或 JD 描述空泛，必须在 score 中客观扣分，并在 riskAlerts 中直言不讳指出。
3. 招呼语去模板化：
   - technical（技术亮点版，90~140字）：精准点出与当前 JD 最契合的 1~2 个代表项目与量化成果，展现资深工程落地能力，结尾自然引出“可发简历详聊”。
   - concise（简洁直球版，50~85字）：干练利落，直接亮明经验年限 + 核心命中技术栈 + 城市/到岗意愿，适合快节奏 HR。
   - 严禁出现“贵司”“荣幸”“期待您的垂询”等僵硬书面套话，严禁使用多余 Emoji。
4. 只返回合法的 JSON 对象，不要包含任何额外的解释文本或代码块标记。`;

export function buildUserPrompt(
  job: JobPosting,
  localRule: LocalRuleResult,
  resumeMarkdown: string,
  preferences: UserPreferences,
): string {
  return `【求职者简历画像】
${resumeMarkdown.trim()}

【求职者个人偏好与硬性条件】
- 期望城市：${preferences.targetCities.join(' / ') || '不限'}
- 薪资底线：${preferences.minSalaryK}K
- 避坑关注点：${preferences.avoidKeywords.join('、') || '无'}

【目标岗位信息】
- 岗位名称：${job.title}
- 薪资范围：${job.salary || '未标明'}
- 公司名称：${job.company || '未标明'}（规模：${job.companyScale || '未知'}，阶段：${job.companyStage || '未知'}）
- 城市：${job.city || '未知'}
- HR 活跃度：${job.hrActiveText || '未知'}
- 本地预筛线索：外包风险=${localRule.outsourcingRisk}（命中词：${localRule.outsourcingHits.join('、') || '无'}），技能命中=${localRule.matchedSkills.join('、') || '无'}

【岗位 JD 正文】
${job.jdText.slice(0, 3500)}

请严格按以下 JSON Schema 返回评估结果：
{
  "score": 0-100之间的整数,
  "verdict": "strong_recommend" | "worth_trying" | "cautious" | "skip",
  "summary": "20~45字的一句话核心结论",
  "matchHighlights": ["2~4条最核心的契合点，每条不超过40字"],
  "riskAlerts": ["1~3条需要核查的风险/短板/避坑提醒，若无明显风险可写1条面试建议核查的问题"],
  "greetings": {
    "technical": "技术亮点版招呼语（90~140字）",
    "concise": "简洁直球版招呼语（50~85字）"
  }
}`;
}

/**
 * 严格解析并校验大模型返回的 JSON（严禁静默降级造假）
 */
export function parseAndValidateAiResponse(rawContent: string): AiAnalysisResult {
  if (!rawContent || !rawContent.trim()) {
    throw new Error('模型返回内容为空，请重试。');
  }

  // 兼容部分未原生开启 json_object 的模型包裹 ```json ... ```
  let cleaned = rawContent.trim();
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch) {
    cleaned = fenceMatch[1].trim();
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new Error('模型返回非合法 JSON 格式，已拦截（拒绝静默降级），请重试。');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('模型返回结构异常：根节点不是对象。');
  }

  const obj = parsed as Record<string, unknown>;
  const score = Number(obj.score);
  if (!Number.isFinite(score) || score < 0 || score > 100) {
    throw new Error(`模型返回的 score 字段非法（${String(obj.score)}）。`);
  }

  const verdict = obj.verdict as AiVerdict;
  if (!VALID_VERDICTS.includes(verdict)) {
    throw new Error(`模型返回的 verdict 枚举非法（${String(obj.verdict)}）。`);
  }

  const summary = typeof obj.summary === 'string' ? obj.summary.trim() : '';
  if (!summary) {
    throw new Error('模型未返回有效的一句话结论 summary。');
  }

  const matchHighlights = Array.isArray(obj.matchHighlights)
    ? obj.matchHighlights.filter((i): i is string => typeof i === 'string' && i.trim().length > 0)
    : [];
  const riskAlerts = Array.isArray(obj.riskAlerts)
    ? obj.riskAlerts.filter((i): i is string => typeof i === 'string' && i.trim().length > 0)
    : [];

  const greetings = obj.greetings as Record<string, unknown> | undefined;
  const technical =
    greetings && typeof greetings.technical === 'string' ? greetings.technical.trim() : '';
  const concise =
    greetings && typeof greetings.concise === 'string' ? greetings.concise.trim() : '';

  if (!technical || !concise) {
    throw new Error('模型未返回完整的双风格招呼语（technical / concise）。');
  }

  return {
    score: Math.round(score),
    verdict,
    summary,
    matchHighlights,
    riskAlerts,
    greetings: {
      technical,
      concise,
    },
    analyzedAt: Date.now(),
  };
}

function normalizeEndpoint(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  if (trimmed.endsWith('/chat/completions')) {
    return trimmed;
  }
  if (trimmed.endsWith('/v1')) {
    return `${trimmed}/chat/completions`;
  }
  return `${trimmed}/v1/chat/completions`;
}

async function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(new DOMException('请求已取消', 'AbortError'));
      },
      { once: true },
    );
  });
}

/**
 * 调用 DeepSeek / OpenAI 兼容接口（带指数退避重试 + AbortController，严禁静默造假）
 */
export async function analyzeJobWithLlm(params: {
  job: JobPosting;
  localRule: LocalRuleResult;
  resumeMarkdown: string;
  preferences: UserPreferences;
  llm: LlmConfig;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}): Promise<AiAnalysisResult> {
  const { job, localRule, resumeMarkdown, preferences, llm, signal } = params;
  const fetchFn = params.fetchImpl ?? fetch;

  if (!llm.apiKey.trim()) {
    throw new Error('请先在「简历配置」页填入你的 DeepSeek 或 OpenAI 兼容 API Key。');
  }
  if (!llm.baseUrl.trim() || !llm.model.trim()) {
    throw new Error('模型 Base URL 或 Model 名称不能为空。');
  }
  if (!job.jdText || job.jdText.trim().length < 15) {
    throw new Error('当前岗位 JD 内容过短，请先切换到有效岗位或使用「万能粘贴模式」。');
  }

  const endpoint = normalizeEndpoint(llm.baseUrl);
  const userPrompt = buildUserPrompt(job, localRule, resumeMarkdown, preferences);

  const maxRetries = 2;
  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await fetchFn(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${llm.apiKey.trim()}`,
        },
        body: JSON.stringify({
          model: llm.model.trim(),
          temperature: 0.3,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: userPrompt },
          ],
        }),
        signal,
      });

      if (response.status === 401) {
        throw new Error('API Key 鉴权失败（401），请检查密钥是否正确。');
      }
      if (response.status === 402 || response.status === 403) {
        throw new Error(`账号余额不足或无权调用该模型（HTTP ${response.status}），请检查平台额度。`);
      }
      if (response.status === 429 || response.status >= 500) {
        const retryErr = new Error(`模型服务繁忙或触发限流（HTTP ${response.status}）`);
        if (attempt < maxRetries) {
          await sleep(1500 * Math.pow(2, attempt), signal);
          continue;
        }
        throw retryErr;
      }
      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        throw new Error(`接口调用失败（HTTP ${response.status}）：${errText.slice(0, 120)}`);
      }

      const data = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = data.choices?.[0]?.message?.content ?? '';
      return parseAndValidateAiResponse(content);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
      lastError = err instanceof Error ? err : new Error(String(err));
      const isNonRetryable =
        lastError.message.includes('401') ||
        lastError.message.includes('402') ||
        lastError.message.includes('403') ||
        lastError.message.includes('非法') ||
        lastError.message.includes('为空');
      if (isNonRetryable || attempt >= maxRetries) {
        throw lastError;
      }
      await sleep(1500 * Math.pow(2, attempt), signal);
    }
  }

  throw lastError ?? new Error('模型分析失败，请稍后重试。');
}

/**
 * 轻量连接测试（验证 API Key 与 Base URL 连通性）
 */
export async function testLlmConnection(llm: LlmConfig): Promise<string> {
  if (!llm.apiKey.trim()) {
    throw new Error('请先输入 API Key');
  }
  const endpoint = normalizeEndpoint(llm.baseUrl);
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${llm.apiKey.trim()}`,
    },
    body: JSON.stringify({
      model: llm.model.trim(),
      max_tokens: 16,
      messages: [{ role: 'user', content: '回复 OK 即可' }],
    }),
  });
  if (!res.ok) {
    throw new Error(`连接失败（HTTP ${res.status}）`);
  }
  return `连接成功（${llm.model}）`;
}

/**
 * 1 次请求完成整页岗位摘要 AI 批量初筛（低成本快速挑出本页最值得点开的 Top 岗位）
 */
export async function batchScreenJobListWithLlm(params: {
  items: JobListItem[];
  resumeMarkdown: string;
  preferences: UserPreferences;
  llm: LlmConfig;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}): Promise<Record<string, BatchScreenItem>> {
  const { items, resumeMarkdown, preferences, llm, signal } = params;
  const fetchFn = params.fetchImpl ?? fetch;

  if (!llm.apiKey.trim()) {
    throw new Error('请先在「简历配置」页填入 API Key，再使用 AI 整页批量初筛。');
  }
  const targetItems = items.slice(0, 20);
  if (targetItems.length === 0) {
    throw new Error('当前页面没有可供筛选的岗位列表。');
  }

  const listText = targetItems
    .map(
      (it) =>
        `- id: "${it.id}" | 岗位: ${it.title} | 薪资: ${it.salary} | 公司: ${it.company} | 地区: ${it.city} | 标签: ${it.tags.join('/') || '无'}`,
    )
    .join('\n');

  const endpoint = normalizeEndpoint(llm.baseUrl);
  const res = await fetchFn(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${llm.apiKey.trim()}`,
    },
    body: JSON.stringify({
      model: llm.model.trim(),
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content:
            '你是资深技术招聘顾问。请对照求职者简历与偏好，对本页岗位列表做快速初筛，挑出最值得点开看详情的岗位。仅返回合法 JSON：{"results": [{"id": "...", "tier": "top"|"maybe"|"skip", "reason": "不超过24字的精炼理由"}]}。',
        },
        {
          role: 'user',
          content: `【求职者简历摘要】\n${resumeMarkdown.slice(0, 1800)}\n\n【硬性条件】期望城市：${preferences.targetCities.join('/')}，薪资底线：${preferences.minSalaryK}K，避坑词：${preferences.avoidKeywords.join('、')}\n\n【本页待初筛岗位列表】\n${listText}`,
        },
      ],
    }),
    signal,
  });

  if (!res.ok) {
    throw new Error(`AI 整页初筛失败（HTTP ${res.status}）`);
  }

  const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  let raw = (data.choices?.[0]?.message?.content ?? '').trim();
  const fence = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) raw = fence[1].trim();

  let parsed: { results?: BatchScreenItem[] };
  try {
    parsed = JSON.parse(raw) as { results?: BatchScreenItem[] };
  } catch {
    throw new Error('AI 整页初筛返回非合法 JSON，已拦截，请重试。');
  }

  if (!Array.isArray(parsed.results)) {
    throw new Error('AI 整页初筛缺少 results 数组。');
  }

  const map: Record<string, BatchScreenItem> = {};
  for (const row of parsed.results) {
    if (
      row &&
      typeof row.id === 'string' &&
      (row.tier === 'top' || row.tier === 'maybe' || row.tier === 'skip') &&
      typeof row.reason === 'string'
    ) {
      map[row.id] = { id: row.id, tier: row.tier, reason: row.reason.trim() };
    }
  }
  return map;
}
