import type { JobSource } from '../types';

export interface SiteProfile {
  source: JobSource;
  label: string;
  modeName: string;
  badgeColor: string;
  badgeBg: string;
  /** 列表页专属交互提示 */
  listInteractionHint: string;
  /** 列表空态引导提示 */
  emptyListHint: string;
  /** 详情空态引导提示 */
  emptyDetailHint: string;
  /** 平台原生沟通按钮名称（用于漏斗收录文案与提示） */
  greetButtonLabel: string;
  continueButtonLabel: string;
  /** 是否以“点击卡片新开独立详情页”为主要交互模式 */
  opensDetailInNewTab: boolean;
}

export const SITE_PROFILES: Record<JobSource, SiteProfile> = {
  boss: {
    source: 'boss',
    label: 'Boss直聘',
    modeName: 'Boss直聘模式',
    badgeColor: '#0f766e',
    badgeBg: 'rgba(15, 118, 110, 0.12)',
    listInteractionHint: '点「定位」滚到对应卡片，左侧点开看详情，点「立即沟通」自动收录到 Boss 漏斗',
    emptyListHint: '请在 Boss直聘「推荐」或「搜索列表」页点击上方「刷新」；若在详情页请切「当前岗位」。',
    emptyDetailHint: '请在左侧 Boss直聘 列表点选一个岗位，右侧展开 JD 后即可自动感知。',
    greetButtonLabel: '立即沟通',
    continueButtonLabel: '继续沟通',
    opensDetailInNewTab: false,
  },
  liepin: {
    source: 'liepin',
    label: '猎聘',
    modeName: '猎聘模式',
    badgeColor: '#c2410c',
    badgeBg: 'rgba(234, 88, 12, 0.12)',
    listInteractionHint:
      '猎聘模式：点「定位」后悬停卡片点「聊一聊 / 继续聊」直接收录；点击卡片新开详情页后侧栏自动切到精析',
    emptyListHint: '请在猎聘首页推荐流或「职位搜索」列表页点击上方「刷新」；若在独立详情页请切「当前岗位」。',
    emptyDetailHint: '猎聘岗位详情在新标签页展示，点击列表卡片打开详情页后侧边栏会自动感知完整 JD。',
    greetButtonLabel: '聊一聊',
    continueButtonLabel: '继续聊',
    opensDetailInNewTab: true,
  },
  lagou: {
    source: 'lagou',
    label: '拉勾',
    modeName: '拉勾模式',
    badgeColor: '#047857',
    badgeBg: 'rgba(4, 120, 87, 0.12)',
    listInteractionHint: '拉勾模式：打开具体职位详情页后即可自动感知 JD 并存入拉勾独立漏斗',
    emptyListHint: '拉勾当前支持独立职位详情页自动感知，请点开具体岗位后切到「当前岗位」。',
    emptyDetailHint: '请在拉勾打开一个具体职位详情页，或切换到「粘贴」模式导入 JD。',
    greetButtonLabel: '立即沟通',
    continueButtonLabel: '继续沟通',
    opensDetailInNewTab: true,
  },
  manual: {
    source: 'manual',
    label: '手动粘贴',
    modeName: '通用粘贴模式',
    badgeColor: '#4f46e5',
    badgeBg: 'rgba(79, 70, 229, 0.12)',
    listInteractionHint: '当前页面非已适配招聘站点，可使用「粘贴」模式分析任意 JD',
    emptyListHint: '请打开 Boss直聘 / 猎聘 / 拉勾 岗位页，或直接切换到「粘贴」模式。',
    emptyDetailHint: '当前页面未检测到已适配招聘网站岗位，可切换到「粘贴」模式手动导入 JD。',
    greetButtonLabel: '打招呼',
    continueButtonLabel: '继续沟通',
    opensDetailInNewTab: false,
  },
};

export function getSiteProfile(source: JobSource | null | undefined): SiteProfile {
  return SITE_PROFILES[source ?? 'manual'];
}
