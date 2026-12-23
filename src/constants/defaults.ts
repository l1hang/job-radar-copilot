import type { AppSettings, UserPreferences } from '../types';

/**
 * 100% 脱敏示例简历（公开仓库默认占位数据）
 * 用户请在侧边栏「简历配置」页替换为自己的真实简历，数据仅存本机 chrome.storage.local。
 */
export const DEFAULT_SAMPLE_RESUME = `# 张示例（脱敏演示简历）
**目标岗位**：AI 前端全栈工程师 / 高级前端架构师
**工作年限**：6 年研发经验 | 本科 · 软件工程
**期望城市**：成都 / 上海 / 深圳 / 远程

## 核心技术栈
- **前端架构**：Vue 3、TypeScript、React、Vite、Tailwind CSS、qiankun 微前端、ECharts / Three.js 可视化
- **AI 与全栈**：SSE 流式交互、Generative UI、MCP 协议、RAG（混合检索 + Rerank）、Node.js、NestJS、FastAPI、PostgreSQL、Redis、Docker

## 代表项目经历
1. **企业级智能问答 Copilot 工作台（AI 全栈负责人）**
   - 主导 Vue 3 + NestJS BFF + FastAPI + pgvector 全栈架构落地，实现 SSE 流式渲染、动态表单/图表卡片与文档溯源。
   - 通过混合检索 + Rerank 阈值截断，将知识库拒答准确率提升 80%，并建立自动化回归评测体系。
2. **多机构业务协同微前端底座（前端负责人）**
   - 基于 qiankun 拆分子应用并沉淀通用业务组件库，覆盖 50+ 业务节点，团队页面研发效率提升 35%。
`;

/** 常见外包 / 劳务派遣高风险特征词（行业公开通用词库，用户可自由增删） */
export const DEFAULT_OUTSOURCING_COMPANIES: string[] = [
  '中软国际',
  '软通动力',
  '法本信息',
  '博彦科技',
  '诚迈科技',
  '德科',
  '外企德科',
  '科锐国际',
  '人瑞',
  '万宝盛华',
  '纬创软件',
  '文思海辉',
  '易思博',
  '润和软件',
  '佰钧成',
  '奥博杰天',
  '微创软件',
  '东软外包',
  '神州信息',
  '汉克时代',
  '慧博云通',
];

export const DEFAULT_AVOID_KEYWORDS: string[] = [
  '外包',
  '驻场',
  '劳务派遣',
  '人力外派',
  'OD',
  '大小周',
  '单休',
  '接受加班',
];

export const DEFAULT_CORE_SKILLS: string[] = [
  'Vue',
  'Vue3',
  'TypeScript',
  'React',
  'Node.js',
  'NestJS',
  'Python',
  'FastAPI',
  'AI',
  'LLM',
  'RAG',
  'MCP',
  'Agent',
  'SSE',
  '微前端',
  'qiankun',
  'Three.js',
  'ECharts',
  'Docker',
];

export const DEFAULT_PREFERENCES: UserPreferences = {
  targetCities: ['成都', '上海', '深圳', '武汉', '远程'],
  minSalaryK: 20,
  coreSkills: [...DEFAULT_CORE_SKILLS],
  avoidKeywords: [...DEFAULT_AVOID_KEYWORDS],
  outsourcingCompanies: [...DEFAULT_OUTSOURCING_COMPANIES],
};

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  resumeMarkdown: DEFAULT_SAMPLE_RESUME,
  preferences: DEFAULT_PREFERENCES,
  llm: {
    baseUrl: 'https://api.deepseek.com',
    model: 'deepseek-chat',
    apiKey: '',
  },
};
