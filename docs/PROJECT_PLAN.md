# Job Radar Copilot · 项目规划与架构设计文档（PROJECT_PLAN）

> **项目定位**：面向国内求职者、100% 合规且零封号风险的 **Chrome / Edge 双端浏览器侧边栏 AI 求职决策 Copilot**。  
> **核心理念**：坚决不做“模拟点击/自动群发外挂”，而是用 **Human-in-the-Loop（人在回路）** 架构，把最耗时的 **JD 提取 → 外包/僵尸岗避坑 → AI 简历匹配打分 → 千岗千面招呼语生成 → 求职漏斗管理** 全面自动化，将“点击发送”这一步安全交还给用户本人。

---

## 一、 真实痛点与量化成功指标

### 1.1 求职者日常痛点（国内招聘网页端）
1. **信息噪音极大**：每天在 Boss直聘 / 猎聘 / 拉勾刷几十上百个岗位，大量夹杂劳务外包、驻场、已停招僵尸岗或“挂羊头卖狗肉”（标着 AI 全栈实则招传统 Java 维护）的职位，人工逐字读 JD 极耗心力。
2. **千篇一律的招呼语转化率低**：平台默认招呼语极易被 HR 忽略，但针对每个岗位手动提炼自身最契合的项目亮点（例如投 AI 岗推 RAG/MCP/SSE、投架构岗推微前端与可视化）成本太高。
3. **自动打招呼外挂风控极高**：市面上主流自动投递脚本存在高频点击、协议裸调与指纹异常问题，极易触发人机验证、限流甚至封禁主力求职账号。
4. **投递记录碎片化**：投过的岗位下架后就找不到原 JD，约到面试时难以复盘当初的岗位要求。

### 1.2 可量化成功指标（MVP 验收标准）
| 维度 | 目标指标 |
| :--- | :--- |
| **账号安全性** | **0 自动点击、0 平台私密接口调用、0 封号风险**（纯读取当前可见 DOM + 手动复制发送） |
| **单岗决策耗时** | 从打开 JD 到完成“避坑初筛 + AI 评分 + 复制定制招呼语” **≤ 8 秒**（端到端流式首字反馈 ≤ 1.5 秒） |
| **双端兼容性** | 同一份构建产物（`dist/`）在 **Microsoft Edge** 与 **Google Chrome**（MV3 Side Panel）无差异运行 |
| **规则引擎准确性** | 本地预筛规则（外包识别、HR 活跃度解析、薪资下限校验、关键词命中）自动化单测通过率 **100%** |
| **隐私安全红线** | 全仓库默认数据 100% 脱敏；用户真实简历、API Key 与投递记录仅存本机 `chrome.storage.local`，零服务端留存 |

---

## 二、 技术方案选型与成本对比

### 2.1 插件工程框架对比
| 方案 | 优势 | 劣势 | 结论 |
| :--- | :--- | :--- | :--- |
| **方案 1：WXT + Vue 3 + TypeScript + Tailwind CSS（推荐）** | 专为现代 MV3 浏览器扩展打造；原生支持 Vue 3 热更新、自动生成 `manifest.json`、开箱兼容 Chrome/Edge 双端构建；工程结构清爽，面试辨识度高 | 需遵循 WXT 目录约定（`entrypoints/`） | **✅ 采用** |
| 方案 2：Vite + `@crxjs/vite-plugin` | 接近纯 Vite 习惯 | 插件生态维护频率偏慢，对 Vite 6 + MV3 Side Panel 兼容性偶发坑点 | 备选 |
| 方案 3：原生 Webpack 手写 Manifest V3 | 零框架封装 | 样板代码繁琐、开发热更新体验差、不利于 2~3 天快速交付 | 淘汰 |

### 2.2 AI 推理引擎与成本/费用熔断
| 模型方案 | 计费与额度边界 | 国内直连可用性 | 费用熔断提醒 |
| :--- | :--- | :--- | :--- |
| **DeepSeek API（默认推荐：`deepseek-chat`）** | 按 Token 预付费，单次 JD 深度分析 + 双风格招呼语约消耗 `1500~2200` tokens，约合 **¥0.003~0.005 / 岗**（分析 100 个岗位不到 5 毛钱） | ✅ 国内直连极稳，响应快 | 已在 DeepSeek 控制台关闭自动扣费并开启余额预警；插件内采用 **BYOK（自带密钥）** 存本机 `chrome.storage.local` |
| **任意 OpenAI 兼容接口** | 支持用户自由切换硅基流动（SiliconFlow）、通义千问、GLM、Kimi 或本地 Ollama | ✅ 灵活可控 | 插件配置页开放 `Base URL` / `Model` / `API Key` 自定义，并内置**请求节流与报错直显** |

---

## 三、 系统架构与核心数据流

```mermaid
flowchart LR
    subgraph Browser["Chrome / Edge 浏览器（本机运行 · 零后端）"]
        WebPage["招聘网站当前标签页\n(Boss直聘 / 猎聘 / 拉勾)"]
        CS["Content Script\n(只读 DOM 抽取 · 零点击注入)"]
        BG["Background Service Worker\n(消息路由 / SidePanel 托管)"]
        SP["Side Panel 侧边栏 (Vue 3 + TS)\n① 实时雷达  ② 投递漏斗  ③ 画像与配置"]
        RuleEngine["本地规则引擎\n(外包预警 / 活跃度 / 薪资 / 技能命中)"]
        Store["本机存储\n(chrome.storage.local + JSON 导出/导入)"]
    end

    LLM["DeepSeek / OpenAI 兼容 API\n(Structured JSON 输出)"]

    WebPage -->|"用户浏览时只读提取 JD"| CS
    CS -->|"JobPayload 消息"| BG
    BG -->|"同步当前岗位"| SP
    SP -->|"秒级本地初筛"| RuleEngine
    SP -->|"读取简历画像与配置"| Store
    SP -->|"用户触发/自动分析 (含熔断重试)"| LLM
    LLM -->|"匹配分 + 亮点 + 避坑 + 双版招呼语"| SP
    SP -->|"一键复制，人工粘贴发送"| WebPage
```

### 架构设计亮点（面向 AI 前端全栈 / 架构师面试复盘）
1. **双引擎混合分析（Local Rule Engine + LLM Structured Output）**：
   - **第一层（0ms · 0 Token 成本）**：纯前端规则引擎瞬间完成外包关键词检测、HR 活跃度分级、薪资区间校验与技能词命中率统计。
   - **第二层（LLM 深度语义诊断）**：结合用户本地简历画像调用大模型，严格校验 JSON Schema 结构化输出，给出 `0~100` 匹配分、核心匹配依据、岗位风险提示与双风格定制招呼语。
2. **No Silent Fallback（严禁静默降级造假）**：
   - 若页面 DOM 未能提取到完整 JD（如网站改版或非支持站点），明确提示并一键切换到**「万能粘贴 JD 模式」**，绝不编造虚假 JD。
   - 若 API Key 缺失、余额不足、限流（429）或超时，明确展示错误原因与可操作引导，内置指数退避重试与单任务防重复点击锁（AbortController 支持随时中断）。
3. **跨浏览器平滑迁移（Chrome ↔ Edge 互通）**：
   - 鉴于 Chrome 与 Edge 的账号云同步不互通，内置 **一键导出 / 导入 JSON 快照**（可选择是否排除 API Key 以保证导出文件安全），3 秒同步简历画像、自定义避坑词与投递漏斗。

---

## 四、 关键架构取舍（ADR）

| 编号 | 决策主题 | 最终选择 | 取舍理由 |
| :--- | :--- | :--- | :--- |
| **ADR-01** | 是否支持自动点击“立即沟通” | **坚决不支持（只做 Human-in-the-Loop）** | 彻底规避招聘平台风控与封号隐患；保持开源作品集的高级合规人设；人工确认发送转化率更高 |
| **ADR-02** | 交互承载形态 | **MV3 `sidePanel` 原生侧边栏** | 相比页面注入悬浮窗，不污染原网页样式、不被网站 CSP 拦截、在 Chrome 和 Edge 双端体验完全一致 |
| **ADR-03** | 存储与后端方案 | **纯前端本地存储（Zero Backend）** | 0 服务器运维成本；求职者简历和 API Key 永不经过第三方中转服务器，隐私安全拉满 |
| **ADR-04** | 多平台适配策略 | **Adapter 适配器模式 + 万能粘贴兜底** | `boss.ts` / `liepin.ts` / `lagou.ts` 独立解耦，单个平台改版不影响全局；任何未知网站均可粘贴 JD 兜底 |
| **ADR-05** | 仓库默认数据脱敏 | **内置虚构示例简历与脱敏 Demo** | 严禁将个人真实简历、手机号、邮箱、API Key 写入代码仓库；真实简历仅在本地浏览器配置页导入 |

---

## 五、 核心数据结构（TypeScript 契约草案）

```ts
// 1. 提取到的岗位载荷
export interface JobPosting {
  id: string;                 // 站点 + URL hash 去重主键
  source: 'boss' | 'liepin' | 'lagou' | 'manual';
  url: string;
  title: string;
  salary: string;             // 如 "25-40K·15薪"
  city: string;
  company: string;
  companyScale?: string;      // 如 "500-999人"
  companyStage?: string;      // 如 "B轮 / 已上市"
  hrName?: string;
  hrActiveText?: string;      // 如 "刚刚活跃" / "本周活跃" / "半年前活跃"
  jdText: string;             // 岗位职责与任职要求正文
  extractedAt: number;
}

// 2. 本地规则预筛结果（0 Token）
export interface LocalRuleResult {
  outsourcingRisk: 'none' | 'suspected' | 'high';
  outsourcingHits: string[];  // 命中的外包/驻场预警词
  hrActivityLevel: 'hot' | 'normal' | 'cold' | 'unknown';
  matchedSkills: string[];    // 命中的个人核心技能词
  missingSkills: string[];
  salaryWarning?: string;     // 低于期望薪资下限时提示
}

// 3. AI 深度分析结果（Structured Output）
export interface AiAnalysisResult {
  score: number;              // 0 - 100
  verdict: 'strong_recommend' | 'worth_trying' | 'cautious' | 'skip';
  summary: string;            // 一句话定性总结
  matchHighlights: string[];  // 2~4 条核心契合点（引用简历与 JD）
  riskAlerts: string[];       // 1~3 条避坑/待核查风险点
  greetings: {
    technical: string;        // 技术亮点版招呼语（80~140字）
    concise: string;          // 简洁直球版招呼语（50~90字）
  };
  analyzedAt: number;
}

// 4. 本机求职漏斗记录
export interface FunnelRecord {
  job: JobPosting;
  localRule: LocalRuleResult;
  aiResult?: AiAnalysisResult;
  status: 'saved' | 'greeted' | 'interviewing' | 'rejected' | 'archived';
  note?: string;
  updatedAt: number;
}
```

---

## 六、 研发里程碑与 QA 质量门禁

| 阶段 | 核心交付物 | 验收标准 |
| :--- | :--- | :--- |
| **Phase 0（当前）** | `PROJECT_PLAN.md`、`AI_PROMPTS.md`、`UI_PROTOTYPES.md` + 3 套高保真视觉原型 | 用户过目确认视觉风格与功能范围 |
| **Phase 1：工程基建与双端骨架** | WXT + Vue 3 + TS + Tailwind 初始化、MV3 `sidePanel`、Content Script 通信通道 | Chrome & Edge 双端加载 `dist/` 均可正常唤起侧边栏 |
| **Phase 2：提取适配器 + 本地规则引擎** | Boss直聘/猎聘/拉勾 DOM Adapter、万能粘贴模式、外包/活跃度/薪资/技能规则引擎 | 规则引擎核心单测覆盖 100% 边界用例 |
| **Phase 3：AI 推理服务与漏斗看板** | DeepSeek/OpenAI 客户端（含 AbortController/节流重试/严格 JSON 校验）、招呼语复制、求职漏斗 CRUD、JSON 导入导出 | 端到端在 Edge 实测 Boss直聘岗位打分与文案生成丝滑可用 |
| **Phase 4：QA 门禁与开源交付** | `npm run test:qa` 自动化回归、`npm run build` 零报错、隐私脱敏扫描、`README.md`、`docs/QA_TEST_REPORT.md` | 同步更新全局总档案，经用户确认后推送 GitHub |

---

Crafted with ✨ by **我一枪不开** ([@l1hang](https://github.com/l1hang))
