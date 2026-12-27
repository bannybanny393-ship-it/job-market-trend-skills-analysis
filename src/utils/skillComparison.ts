import { CleanPosting, ExperienceLevel, SkillDictEntry } from '../types';

export interface MonthlySkillPoint {
  month: string;
  label: string;
  totalPostings: number;
  count: number;
  pct: number;
}

export interface SalaryRangeStats {
  count: number;
  coveragePct: number;
  isLowSample: boolean;
  overallMinLpa: number | null;
  overallMaxLpa: number | null;
  avgMinLpa: number | null;
  avgMaxLpa: number | null;
  avgMidpointLpa: number | null;
  medianMidpointLpa: number | null;
}

export interface ExperienceSharePoint {
  level: ExperienceLevel;
  count: number;
  total: number;
  pct: number;
}

export interface SkillComparisonMetrics {
  skill: SkillDictEntry;
  totalMatches: number;
  sharePct: number;
  monthly: MonthlySkillPoint[];
  firstHalfPct: number;
  secondHalfPct: number;
  demandGrowthPp: number;
  demandGrowthRelPct: number | null;
  firstMonthPct: number;
  lastMonthPct: number;
  earliestToLatestPp: number;
  canComputeTrend: boolean;
  salary: SalaryRangeStats;
  byExperience: ExperienceSharePoint[];
  topRole: { role: string; pct: number; count: number } | null;
}

export interface BothSkillsStats {
  count: number;
  sharePct: number;
  salaryCount: number;
  avgMidpointLpa: number | null;
  avgMinLpa: number | null;
  avgMaxLpa: number | null;
  isLowSample: boolean;
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatShortMonth(ym: string): string {
  const parts = ym.split('-');
  if (parts.length !== 2) return ym;
  const idx = parseInt(parts[1], 10) - 1;
  const yr = parts[0].slice(-2);
  return `${MONTH_SHORT[idx] ?? parts[1]} '${yr}`;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1] + sorted[mid]) / 2;
  }
  return sorted[mid];
}

function round1(val: number): number {
  return Number(val.toFixed(1));
}

export function computeSalaryStats(subset: CleanPosting[]): SalaryRangeStats {
  const withSalary = subset.filter(
    (p) =>
      p.has_salary &&
      p.salary_min_inr !== null &&
      p.salary_max_inr !== null &&
      p.salary_midpoint_lpa !== null
  );
  const count = withSalary.length;
  const coveragePct = subset.length > 0 ? round1((count / subset.length) * 100) : 0;

  if (count === 0) {
    return {
      count: 0,
      coveragePct,
      isLowSample: true,
      overallMinLpa: null,
      overallMaxLpa: null,
      avgMinLpa: null,
      avgMaxLpa: null,
      avgMidpointLpa: null,
      medianMidpointLpa: null,
    };
  }

  let overallMin = Infinity;
  let overallMax = -Infinity;
  let sumMin = 0;
  let sumMax = 0;
  let sumMid = 0;
  const mids: number[] = [];

  for (const p of withSalary) {
    const minLpa = p.salary_min_inr! / 100000;
    const maxLpa = p.salary_max_inr! / 100000;
    const midLpa = p.salary_midpoint_lpa!;
    if (minLpa < overallMin) overallMin = minLpa;
    if (maxLpa > overallMax) overallMax = maxLpa;
    sumMin += minLpa;
    sumMax += maxLpa;
    sumMid += midLpa;
    mids.push(midLpa);
  }

  const med = median(mids);

  return {
    count,
    coveragePct,
    isLowSample: count < 30,
    overallMinLpa: round1(overallMin),
    overallMaxLpa: round1(overallMax),
    avgMinLpa: round1(sumMin / count),
    avgMaxLpa: round1(sumMax / count),
    avgMidpointLpa: round1(sumMid / count),
    medianMidpointLpa: med !== null ? round1(med) : null,
  };
}

export function computeSkillComparison(
  skill: SkillDictEntry,
  postings: CleanPosting[],
  allMonths: string[]
): SkillComparisonMetrics {
  const denom = postings.length;
  const matched = postings.filter((p) => p.skills.includes(skill.skill_name));
  const totalMatches = matched.length;
  const sharePct = denom > 0 ? round1((totalMatches / denom) * 100) : 0;

  // Monthly series aligned across allMonths
  const monthTotals = new Map<string, number>();
  const monthHits = new Map<string, number>();
  for (const m of allMonths) {
    monthTotals.set(m, 0);
    monthHits.set(m, 0);
  }
  for (const p of postings) {
    monthTotals.set(p.posting_month, (monthTotals.get(p.posting_month) ?? 0) + 1);
    if (p.skills.includes(skill.skill_name)) {
      monthHits.set(p.posting_month, (monthHits.get(p.posting_month) ?? 0) + 1);
    }
  }

  const monthly: MonthlySkillPoint[] = allMonths.map((m) => {
    const total = monthTotals.get(m) ?? 0;
    const count = monthHits.get(m) ?? 0;
    return {
      month: m,
      label: formatShortMonth(m),
      totalPostings: total,
      count,
      pct: total > 0 ? round1((count / total) * 100) : 0,
    };
  });

  // Demand growth: compare second half vs first half of months (more stable than single noisy endpoints)
  const canComputeTrend = monthly.length >= 2;
  let firstHalfPct = 0;
  let secondHalfPct = 0;
  let demandGrowthPp = 0;
  let demandGrowthRelPct: number | null = null;
  let firstMonthPct = 0;
  let lastMonthPct = 0;
  let earliestToLatestPp = 0;

  if (canComputeTrend) {
    const split = Math.floor(monthly.length / 2);
    const firstMonths = new Set(monthly.slice(0, split).map((m) => m.month));
    const secondMonths = new Set(monthly.slice(split).map((m) => m.month));

    let firstTotal = 0;
    let firstHit = 0;
    let secondTotal = 0;
    let secondHit = 0;

    for (const m of monthly) {
      if (firstMonths.has(m.month)) {
        firstTotal += m.totalPostings;
        firstHit += m.count;
      } else if (secondMonths.has(m.month)) {
        secondTotal += m.totalPostings;
        secondHit += m.count;
      }
    }

    firstHalfPct = firstTotal > 0 ? round1((firstHit / firstTotal) * 100) : 0;
    secondHalfPct = secondTotal > 0 ? round1((secondHit / secondTotal) * 100) : 0;
    demandGrowthPp = round1(secondHalfPct - firstHalfPct);
    demandGrowthRelPct =
      firstHalfPct > 0 ? round1(((secondHalfPct - firstHalfPct) / firstHalfPct) * 100) : null;

    firstMonthPct = monthly[0].pct;
    lastMonthPct = monthly[monthly.length - 1].pct;
    earliestToLatestPp = round1(lastMonthPct - firstMonthPct);
  } else if (monthly.length === 1) {
    firstHalfPct = monthly[0].pct;
    secondHalfPct = monthly[0].pct;
    firstMonthPct = monthly[0].pct;
    lastMonthPct = monthly[0].pct;
  }

  // Experience breakdown
  const levels: ExperienceLevel[] = ['Entry', 'Mid', 'Senior'];
  const byExperience: ExperienceSharePoint[] = levels.map((lvl) => {
    const total = postings.filter((p) => p.experience_level === lvl).length;
    const count = matched.filter((p) => p.experience_level === lvl).length;
    return {
      level: lvl,
      count,
      total,
      pct: total > 0 ? round1((count / total) * 100) : 0,
    };
  });

  // Top role
  const roleMap = new Map<string, { total: number; hit: number }>();
  for (const p of postings) {
    const entry = roleMap.get(p.standard_role) ?? { total: 0, hit: 0 };
    entry.total++;
    if (p.skills.includes(skill.skill_name)) entry.hit++;
    roleMap.set(p.standard_role, entry);
  }
  const topRole =
    Array.from(roleMap.entries())
      .map(([role, s]) => ({
        role,
        count: s.hit,
        pct: s.total > 0 ? round1((s.hit / s.total) * 100) : 0,
      }))
      .filter((r) => r.count > 0)
      .sort((a, b) => b.pct - a.pct || b.count - a.count)[0] ?? null;

  return {
    skill,
    totalMatches,
    sharePct,
    monthly,
    firstHalfPct,
    secondHalfPct,
    demandGrowthPp,
    demandGrowthRelPct,
    firstMonthPct,
    lastMonthPct,
    earliestToLatestPp,
    canComputeTrend,
    salary: computeSalaryStats(matched),
    byExperience,
    topRole,
  };
}

export function computeBothSkillsStats(
  skillAName: string,
  skillBName: string,
  postings: CleanPosting[]
): BothSkillsStats {
  const both = postings.filter(
    (p) => p.skills.includes(skillAName) && p.skills.includes(skillBName)
  );
  const salaryStats = computeSalaryStats(both);
  return {
    count: both.length,
    sharePct: postings.length > 0 ? round1((both.length / postings.length) * 100) : 0,
    salaryCount: salaryStats.count,
    avgMidpointLpa: salaryStats.avgMidpointLpa,
    avgMinLpa: salaryStats.avgMinLpa,
    avgMaxLpa: salaryStats.avgMaxLpa,
    isLowSample: salaryStats.isLowSample,
  };
}
