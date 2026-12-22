import { CHAT_INTERVIEW_REGEX, CHAT_REJECT_REGEX } from './adapters/bossChat';
import type {
  AiAnalysisResult,
  ChatStatusSignal,
  FunnelRecord,
  FunnelStatus,
  GreetActionType,
  JobPosting,
  LocalRuleResult,
} from '../types';

/** 漏斗状态推进权重（防止自动同步把已约面/已结束的状态倒退回已打招呼） */
const STATUS_RANK: Record<FunnelStatus, number> = {
  saved: 0,
  greeted: 1,
  chatting: 2,
  interviewing: 3,
  rejected: 4,
  archived: 5,
};

function normalizeMatchKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\s·•\-_()（）【】[\]]/g, '')
    .trim();
}

const GREET_REASON_MAP: Record<GreetActionType, string> = {
  start_chat: '点击「立即沟通」自动收录',
  continue_chat: '点击「继续沟通」自动补录',
  switch_job: '确认「更换沟通岗位」自动收录',
};

/**
 * 当用户亲手点击网页原生「立即沟通 / 继续沟通 / 更换沟通岗位确认」（isTrusted === true）时：
 * 自动收录进本机漏斗并标记为 greeted（已打招呼）；幂等去重且若已处于更后期状态绝不倒退。
 */
export function upsertGreetedJob(
  records: FunnelRecord[],
  job: JobPosting,
  localRule: LocalRuleResult,
  aiResult?: AiAnalysisResult | null,
  action: GreetActionType = 'start_chat',
): { records: FunnelRecord[]; changed: boolean; isNew: boolean } {
  const idx = records.findIndex(
    (r) =>
      r.job.id === job.id ||
      (normalizeMatchKey(r.job.company) === normalizeMatchKey(job.company) &&
        normalizeMatchKey(r.job.title) === normalizeMatchKey(job.title)),
  );

  const now = Date.now();
  const reasonText = GREET_REASON_MAP[action] ?? GREET_REASON_MAP.start_chat;

  if (idx === -1) {
    const created: FunnelRecord = {
      job,
      localRule,
      aiResult: aiResult ?? undefined,
      status: 'greeted',
      autoSyncedReason: reasonText,
      updatedAt: now,
    };
    return { records: [created, ...records], changed: true, isNew: true };
  }

  const existing = records[idx];
  const nextStatus: FunnelStatus =
    STATUS_RANK[existing.status] < STATUS_RANK.greeted ? 'greeted' : existing.status;

  const shouldUpdateReason =
    (nextStatus === 'greeted' && existing.status !== 'greeted') ||
    (action === 'switch_job' && existing.status === 'greeted');

  const updated: FunnelRecord = {
    ...existing,
    job: job.jdText.length >= existing.job.jdText.length ? job : existing.job,
    localRule,
    aiResult: aiResult ?? existing.aiResult,
    status: nextStatus,
    autoSyncedReason: shouldUpdateReason ? reasonText : existing.autoSyncedReason,
    updatedAt: now,
  };

  const next = [...records];
  next[idx] = updated;
  return {
    records: next,
    changed:
      nextStatus !== existing.status ||
      shouldUpdateReason ||
      Boolean(aiResult && !existing.aiResult),
    isNew: false,
  };
}

/**
 * 根据聊天页只读提取的信号判定目标漏斗状态
 */
export function classifyChatSignalStatus(signal: ChatStatusSignal): FunnelStatus | null {
  const text = (signal.snippet || '').trim();

  if (signal.hasInterviewCard || CHAT_INTERVIEW_REGEX.test(text)) {
    return 'interviewing';
  }

  if (signal.hasRejectedTag || CHAT_REJECT_REGEX.test(text)) {
    return 'rejected';
  }

  // 左侧列表里以 [送达] / [已读] 开头的是我方刚发出的消息，不能误判为对方已回复进入沟通中
  if (/^\[(送达|已读)\]/.test(text)) {
    return null;
  }

  if (
    /发来简历|方便发一份简历|加个微信|发一下简历|什么时候方便|聊聊|可以发简历|回复了/.test(
      text,
    ) ||
    text.length >= 4
  ) {
    return 'chatting';
  }

  return null;
}

const STATUS_LABEL_MAP: Record<FunnelStatus, string> = {
  saved: '待沟通',
  greeted: '已打招呼',
  chatting: '沟通中',
  interviewing: '已约面',
  rejected: '已结束',
  archived: '已归档',
};

/**
 * 将聊天页被动扫描到的状态信号批量同步到漏斗记录（只向前推进，绝不倒退覆盖）
 */
export function applyChatSyncSignals(
  records: FunnelRecord[],
  signals: ChatStatusSignal[],
): { records: FunnelRecord[]; updatedCount: number } {
  if (records.length === 0 || signals.length === 0) {
    return { records, updatedCount: 0 };
  }

  // 统计每家公司在漏斗中的非归档记录数，用于“仅公司名”安全兜底匹配
  const companyCount = new Map<string, number>();
  for (const r of records) {
    if (r.status === 'archived') continue;
    const key = normalizeMatchKey(r.job.company);
    if (key) companyCount.set(key, (companyCount.get(key) ?? 0) + 1);
  }

  let updatedCount = 0;
  const next = records.map((rec) => {
    const recCompany = normalizeMatchKey(rec.job.company);
    const recTitle = normalizeMatchKey(rec.job.title);
    if (!recCompany && !recTitle) return rec;

    // 优先公司 + 岗位双命中；若信号未带岗位名（如左侧聊天列表），且该公司在漏斗仅 1 条活跃记录，则允许按公司命中
    const matched =
      signals.find((sig) => {
        const sigCompany = normalizeMatchKey(sig.company);
        const sigTitle = normalizeMatchKey(sig.title);
        const companyHit =
          Boolean(recCompany && sigCompany) &&
          (recCompany.includes(sigCompany) || sigCompany.includes(recCompany));
        const titleHit =
          Boolean(recTitle && sigTitle) &&
          (recTitle.includes(sigTitle) || sigTitle.includes(recTitle));
        return companyHit && titleHit;
      }) ??
      signals.find((sig) => {
        const sigCompany = normalizeMatchKey(sig.company);
        const sigTitle = normalizeMatchKey(sig.title);
        if (sigTitle) return false;
        const companyHit =
          Boolean(recCompany && sigCompany) &&
          (recCompany.includes(sigCompany) || sigCompany.includes(recCompany));
        return companyHit && (companyCount.get(recCompany) ?? 0) === 1;
      });

    if (!matched) return rec;
    const targetStatus = classifyChatSignalStatus(matched);
    if (!targetStatus) return rec;

    // 仅向前推进，不倒退，也不覆写已归档
    if (rec.status === 'archived' || STATUS_RANK[targetStatus] <= STATUS_RANK[rec.status]) {
      return rec;
    }

    updatedCount++;
    return {
      ...rec,
      status: targetStatus,
      autoSyncedReason: `消息页自动同步：${STATUS_LABEL_MAP[targetStatus]}`,
      updatedAt: Date.now(),
    };
  });

  return { records: next, updatedCount };
}
