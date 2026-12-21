import type { JobListItem, JobPosting, LocalRuleResult, UserPreferences } from '../types';

/**
 * 解析中文招聘平台常见薪资文本（如 "25-40K·15薪"、"18-25k"、"2万-3万"、"400-600元/天"）
 * 返回以 K（千元/月）为单位的上下限；日薪或面议返回 undefined。
 */
export function parseSalaryRangeK(salaryText: string): { minK?: number; maxK?: number } {
  if (!salaryText) return {};
  const normalized = salaryText.replace(/\s+/g, '');

  // 排除明显日薪/时薪
  if (/元\/天|元\/日|元\/小时|\/天|\/时/.test(normalized)) {
    return {};
  }

  // 匹配 "25-40K" / "25k-40k"
  const kMatch = normalized.match(/(\d+(?:\.\d+)?)\s*[kK]?\s*[-~至]\s*(\d+(?:\.\d+)?)\s*[kK]/);
  if (kMatch) {
    return {
      minK: Math.round(Number(kMatch[1])),
      maxK: Math.round(Number(kMatch[2])),
    };
  }

  // 匹配 "2-3万" / "1.5万-2.5万"
  const wanMatch = normalized.match(/(\d+(?:\.\d+)?)\s*万?\s*[-~至]\s*(\d+(?:\.\d+)?)\s*万/);
  if (wanMatch) {
    return {
      minK: Math.round(Number(wanMatch[1]) * 10),
      maxK: Math.round(Number(wanMatch[2]) * 10),
    };
  }

  return {};
}

/**
 * 解析 HR 活跃度文本为分级标签
 */
export function classifyHrActivity(hrActiveText?: string): LocalRuleResult['hrActivityLevel'] {
  if (!hrActiveText || !hrActiveText.trim()) return 'unknown';
  const text = hrActiveText.trim();

  if (/刚刚活跃|在线|今日活跃|刚刚/.test(text)) {
    return 'hot';
  }
  if (/昨日活跃|3日内活跃|本周活跃|近7天|一周内/.test(text)) {
    return 'normal';
  }
  if (/本月活跃|半月前|1个月|一月前|2个月|半年前|一年前|近半年/.test(text)) {
    return 'cold';
  }
  return 'unknown';
}

/**
 * 执行本地 0ms 规则预筛引擎（不消耗任何 Token）
 */
export function evaluateLocalRules(job: JobPosting, prefs: UserPreferences): LocalRuleResult {
  const fullText = `${job.title}\n${job.company}\n${job.jdText}`;
  const lowerText = fullText.toLowerCase();

  // 1. 外包 / 避坑词检测
  const companyHits: string[] = [];
  for (const corp of prefs.outsourcingCompanies) {
    const kw = corp.trim();
    if (kw && job.company.toLowerCase().includes(kw.toLowerCase())) {
      companyHits.push(`公司:${kw}`);
    }
  }

  const keywordHits: string[] = [];
  for (const avoid of prefs.avoidKeywords) {
    const kw = avoid.trim();
    if (!kw) continue;
    // 对短英文词（如 OD）采用边界匹配，避免误伤 Node / Good
    if (/^[a-zA-Z0-9]+$/.test(kw) && kw.length <= 3) {
      const reg = new RegExp(`(^|[^a-zA-Z0-9])${kw}([^a-zA-Z0-9]|$)`, 'i');
      if (reg.test(fullText)) {
        keywordHits.push(kw);
      }
    } else if (lowerText.includes(kw.toLowerCase())) {
      keywordHits.push(kw);
    }
  }

  const outsourcingHits = Array.from(new Set([...companyHits, ...keywordHits]));
  let outsourcingRisk: LocalRuleResult['outsourcingRisk'] = 'none';
  if (
    companyHits.length > 0 ||
    keywordHits.some((k) => /外包|驻场|劳务派遣|人力外派|^OD$/i.test(k))
  ) {
    outsourcingRisk = companyHits.length > 0 || keywordHits.length >= 2 ? 'high' : 'suspected';
  } else if (keywordHits.length > 0) {
    outsourcingRisk = 'suspected';
  }

  // 2. HR 活跃度
  const hrActivityLevel = classifyHrActivity(job.hrActiveText);

  // 3. 技能词命中统计
  const matchedSkills: string[] = [];
  const missingSkills: string[] = [];
  for (const skill of prefs.coreSkills) {
    const kw = skill.trim();
    if (!kw) continue;
    if (/^[a-zA-Z0-9.+#]+$/.test(kw) && kw.length <= 3) {
      const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const reg = new RegExp(`(^|[^a-zA-Z0-9])${escaped}([^a-zA-Z0-9]|$)`, 'i');
      if (reg.test(fullText)) {
        matchedSkills.push(kw);
      } else {
        missingSkills.push(kw);
      }
    } else if (lowerText.includes(kw.toLowerCase())) {
      matchedSkills.push(kw);
    } else {
      missingSkills.push(kw);
    }
  }

  // 4. 薪资下限校验
  const { minK, maxK } = parseSalaryRangeK(job.salary);
  let salaryWarning: string | undefined;
  if (prefs.minSalaryK > 0 && typeof maxK === 'number' && maxK < prefs.minSalaryK) {
    salaryWarning = `岗位上限 ${maxK}K 低于你的薪资底线 ${prefs.minSalaryK}K`;
  } else if (prefs.minSalaryK > 0 && typeof minK === 'number' && minK < prefs.minSalaryK * 0.8) {
    salaryWarning = `起薪 ${minK}K 偏低，建议先确认定级薪资范围`;
  }

  // 5. 期望城市匹配
  const cityMatched =
    prefs.targetCities.length === 0 ||
    !job.city ||
    prefs.targetCities.some(
      (c) =>
        job.city.includes(c.trim()) ||
        (c.trim() === '远程' && /远程|居家|Remote/i.test(fullText)),
    );

  return {
    outsourcingRisk,
    outsourcingHits,
    hrActivityLevel,
    matchedSkills,
    missingSkills,
    salaryMinK: minK,
    salaryMaxK: maxK,
    salaryWarning,
    cityMatched,
  };
}

/**
 * 批量对整页扫描到的岗位摘要执行 0ms 本地规则初筛并按契合优先级排序
 */
export function evaluateJobList(items: JobListItem[], prefs: UserPreferences): JobListItem[] {
  const enriched = items.map((item) => {
    const pseudoJob: JobPosting = {
      id: item.id,
      source: item.source,
      url: '',
      title: item.title,
      salary: item.salary,
      city: item.city,
      company: item.company,
      jdText: `${item.title} ${item.tags.join(' ')}`,
      extractedAt: Date.now(),
    };
    const localRule = evaluateLocalRules(pseudoJob, prefs);
    return { ...item, localRule };
  });

  const priorityScore = (it: JobListItem): number => {
    const r = it.localRule;
    if (!r) return 0;
    let score = 0;
    if (r.outsourcingRisk === 'none') score += 100;
    else if (r.outsourcingRisk === 'suspected') score -= 40;
    else score -= 120;

    if (!r.salaryWarning) score += 30;
    if (r.cityMatched) score += 20;
    score += r.matchedSkills.length * 15;
    if (typeof r.salaryMaxK === 'number') score += Math.min(r.salaryMaxK, 80) * 0.5;
    return score;
  };

  return enriched.sort((a, b) => priorityScore(b) - priorityScore(a));
}
