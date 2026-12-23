/** 支持的招聘站点来源 */
export type JobSource = 'boss' | 'liepin' | 'lagou' | 'manual';

/** 提取到的岗位载荷（只读 DOM 或手动粘贴） */
export interface JobPosting {
  /** 站点 + 关键特征生成的去重主键 */
  id: string;
  source: JobSource;
  url: string;
  title: string;
  salary: string;
  city: string;
  company: string;
  companyScale?: string;
  companyStage?: string;
  hrName?: string;
  hrActiveText?: string;
  jdText: string;
  extractedAt: number;
}

/** 本地 0ms 规则预筛结果 */
export interface LocalRuleResult {
  outsourcingRisk: 'none' | 'suspected' | 'high';
  outsourcingHits: string[];
  hrActivityLevel: 'hot' | 'normal' | 'cold' | 'unknown';
  matchedSkills: string[];
  missingSkills: string[];
  salaryMinK?: number;
  salaryMaxK?: number;
  salaryWarning?: string;
  cityMatched: boolean;
}

/** AI 评估档位 */
export type AiVerdict = 'strong_recommend' | 'worth_trying' | 'cautious' | 'skip';

/** AI 深度分析结果（Structured Output） */
export interface AiAnalysisResult {
  score: number;
  verdict: AiVerdict;
  summary: string;
  matchHighlights: string[];
  riskAlerts: string[];
  greetings: {
    technical: string;
    concise: string;
  };
  analyzedAt: number;
}

/** 投递漏斗状态 */
export type FunnelStatus =
  | 'saved'
  | 'greeted'
  | 'chatting'
  | 'interviewing'
  | 'rejected'
  | 'archived';

/** 本机求职漏斗记录 */
export interface FunnelRecord {
  job: JobPosting;
  localRule: LocalRuleResult;
  aiResult?: AiAnalysisResult;
  status: FunnelStatus;
  note?: string;
  /** 自动同步来源说明（如“点击立即沟通自动收录”/“消息页同步：已约面”） */
  autoSyncedReason?: string;
  updatedAt: number;
}

/** 大模型配置（BYOK，仅存本机） */
export interface LlmConfig {
  baseUrl: string;
  model: string;
  apiKey: string;
}

/** 个人求职偏好与本地规则配置 */
export interface UserPreferences {
  targetCities: string[];
  minSalaryK: number;
  coreSkills: string[];
  avoidKeywords: string[];
  outsourcingCompanies: string[];
}

/** 侧边栏主题：方案 A（极简浅色）与方案 B（极客暗夜） */
export type ThemeMode = 'light' | 'dark';

/** 完整应用本机配置 */
export interface AppSettings {
  theme: ThemeMode;
  resumeMarkdown: string;
  preferences: UserPreferences;
  llm: LlmConfig;
}

/** 跨浏览器（Edge ↔ Chrome）JSON 备份结构 */
export interface BackupPayload {
  schemaVersion: 1;
  exportedAt: number;
  includesApiKey: boolean;
  settings: AppSettings;
  funnel: FunnelRecord[];
}

/** 页面列表中扫描到的岗位摘要卡片（只读列表 DOM，零点击） */
export interface JobListItem {
  id: string;
  /** 当前页面列表中的 DOM 序号（用于平滑滚动高亮定位） */
  domIndex: number;
  source: JobSource;
  /** 可选：岗位独立详情页链接（如猎聘点击卡片新开标签页） */
  url?: string;
  title: string;
  salary: string;
  company: string;
  city: string;
  tags: string[];
  isActive: boolean;
  /** 列表卡片上是否已显示“继续聊 / 继续沟通” */
  alreadyChatted?: boolean;
  /** 本地规则预筛结果 */
  localRule?: LocalRuleResult;
  /** 可选：AI 整页批量初筛结果 */
  batchAi?: BatchScreenItem;
}

/** AI 整页批量初筛单条结论 */
export interface BatchScreenItem {
  id: string;
  tier: 'top' | 'maybe' | 'skip';
  reason: string;
}

/** 聊天页被动只读扫描到的单条沟通状态信号 */
export interface ChatStatusSignal {
  /** 信号所属招聘平台，确保按平台隔离同步 */
  source?: JobSource;
  company: string;
  title: string;
  snippet: string;
  hasInterviewCard: boolean;
  hasRejectedTag: boolean;
}

/** 用户真实触发的打招呼/续聊/换岗动作类型 */
export type GreetActionType = 'start_chat' | 'continue_chat' | 'switch_job';

/** 插件内部消息协议 */
export type RuntimeMessage =
  | { type: 'EXTRACT_ACTIVE_JOB' }
  | { type: 'JOB_EXTRACTED'; payload: JobPosting | null; reason?: string }
  | { type: 'PAGE_JOB_UPDATED'; payload: JobPosting }
  | { type: 'EXTRACT_JOB_LIST' }
  | { type: 'JOB_LIST_EXTRACTED'; payload: JobListItem[] }
  | { type: 'PAGE_LIST_UPDATED'; payload: JobListItem[] }
  | { type: 'HIGHLIGHT_LIST_ITEM'; domIndex: number; title: string }
  | { type: 'USER_GREETED_JOB'; payload: JobPosting; action?: GreetActionType }
  | { type: 'CHAT_STATUS_SIGNALS'; payload: ChatStatusSignal[] };
