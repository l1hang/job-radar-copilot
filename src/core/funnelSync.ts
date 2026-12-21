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
  const text = signal.snippet || '';

  if (
    signal.hasInterviewCard ||
    /邀请您面试|面试邀请|已接受面试|面试时间|约您面试|安排一面|线上面试|视频面试/.test(text)
  ) {
    return 'interviewing';
  }

  if (
    signal.hasRejectedTag ||
    /不合适|暂不匹配|已结束招聘|岗位已关闭|非常遗憾/.test(text)
  ) {
    return 'rejected';
  }

  if (
    /发来简历|方便发一份简历|加个微信|发一下简历|什么时候方便|聊聊|可以发简历|已读|回复了/.test(
      text,
    ) ||
    text.trim().length >= 4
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

  let updatedCount = 0;
  const next = records.map((rec) => {
    const recCompany = normalizeMatchKey(rec.job.company);
    const recTitle = normalizeMatchKey(rec.job.title);
    if (!recCompany && !recTitle) return rec;

    const matched = signals.find((sig) => {
      const sigCompany = normalizeMatchKey(sig.company);
      const sigTitle = normalizeMatchKey(sig.title);
      const companyHit =
        Boolean(recCompany && sigCompany) &&
        (recCompany.includes(sigCompany) || sigCompany.includes(recCompany));
      const titleHit =
        Boolean(recTitle && sigTitle) &&
        (recTitle.includes(sigTitle) || sigTitle.includes(recTitle));
      return companyHit && titleHit;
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
