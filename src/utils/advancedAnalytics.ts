import { CleanPosting, ExperienceLevel, SkillDictEntry } from '../types';

/* -------------------------------------------------------------------------- */
/* Prompt 2: Skill-Gap Analyzer                                               */
/* -------------------------------------------------------------------------- */

export interface NextSkillUnlock {
  skillName: string;
  category: string;
  extraPostingsUnlocked: number;
  newMatchPct: number;
  liftPp: number;
  appearsInPostings: number;
}

export interface SkillGapResult {
  role: string;
  totalRolePostings: number;
  eligiblePostings: number; // postings with at least 1 detected skill
  alreadyMatchedCount: number;
  matchPct: number;
  nextSkills: NextSkillUnlock[];
  summaryText: string;
}

export function computeSkillGap(
  postings: CleanPosting[],
  skillsDict: SkillDictEntry[],
  role: string,
  knownSkills: string[]
): SkillGapResult {
  const rolePosts = postings.filter((p) => p.standard_role === role);
  const eligible = rolePosts.filter((p) => p.skills.length > 0);
  const knownSet = new Set(knownSkills);

  if (eligible.length === 0) {
    return {
      role,
      totalRolePostings: rolePosts.length,
      eligiblePostings: 0,
      alreadyMatchedCount: 0,
      matchPct: 0,
      nextSkills: [],
      summaryText: `No postings with detected skills were found for ${role} under the current filters.`,
    };
  }

  let matchedCount = 0;
  const unmatchedPosts: { skills: string[]; knownHits: number; needed: number }[] = [];

  for (const p of eligible) {
    const needed = Math.ceil(p.skills.length * 0.5);
    let hits = 0;
    for (const s of p.skills) {
      if (knownSet.has(s)) hits++;
    }
    if (hits >= needed) {
      matchedCount++;
    } else {
      unmatchedPosts.push({ skills: p.skills, knownHits: hits, needed });
    }
  }

  const matchPct = Number(((matchedCount / eligible.length) * 100).toFixed(1));

  // For each unknown skill, count how many unmatched postings flip to >= 50% matched
  const nextSkills: NextSkillUnlock[] = skillsDict
    .filter((entry) => !knownSet.has(entry.skill_name))
    .map((entry) => {
      let unlocked = 0;
      let appears = 0;
      for (const p of eligible) {
        if (p.skills.includes(entry.skill_name)) appears++;
      }
      for (const up of unmatchedPosts) {
        if (up.skills.includes(entry.skill_name) && up.knownHits + 1 >= up.needed) {
          unlocked++;
        }
      }
      const newMatchPct = Number((((matchedCount + unlocked) / eligible.length) * 100).toFixed(1));
      return {
        skillName: entry.skill_name,
        category: entry.category,
        extraPostingsUnlocked: unlocked,
        newMatchPct,
        liftPp: Number((newMatchPct - matchPct).toFixed(1)),
        appearsInPostings: appears,
      };
    })
    .filter((item) => item.appearsInPostings > 0)
    .sort(
      (a, b) =>
        b.extraPostingsUnlocked - a.extraPostingsUnlocked ||
        b.appearsInPostings - a.appearsInPostings ||
        a.skillName.localeCompare(b.skillName)
    );

  const best = nextSkills[0];
  let summaryText = '';
  if (knownSet.size === 0) {
    summaryText = `Select the skills you already know to measure how many of the ${eligible.length} ${role} postings you qualify for.`;
  } else if (matchPct >= 100) {
    summaryText = `You already cover at least half of the listed skills in every ${role} posting (${eligible.length}/${eligible.length}) in this dataset.`;
  } else if (best && best.extraPostingsUnlocked > 0) {
    summaryText = `You meet at least half of the listed skills in ${matchedCount} of ${eligible.length} ${role} postings (${matchPct}%). Learning ${best.skillName} next would unlock ${best.extraPostingsUnlocked} extra posting${best.extraPostingsUnlocked === 1 ? '' : 's'}, raising your match rate to ${best.newMatchPct}%.`;
  } else if (best) {
    summaryText = `You match ${matchedCount} of ${eligible.length} ${role} postings (${matchPct}%). No single skill pushes an unmatched posting over 50%, though ${best.skillName} appears most frequently (${best.appearsInPostings} postings) among remaining gaps.`;
  } else {
    summaryText = `You match ${matchedCount} of ${eligible.length} ${role} postings (${matchPct}%).`;
  }

  return {
    role,
    totalRolePostings: rolePosts.length,
    eligiblePostings: eligible.length,
    alreadyMatchedCount: matchedCount,
    matchPct,
    nextSkills,
    summaryText,
  };
}

/* -------------------------------------------------------------------------- */
/* Prompt 3: Emerging and Declining Skills (OLS Slope + t-test significance)  */
/* -------------------------------------------------------------------------- */

export type TrendLabel = 'Emerging' | 'Stable' | 'Declining';

export interface SkillTrendRow {
  skillId: number;
  skillName: string;
  category: string;
  monthly: { month: string; label: string; count: number; total: number; pct: number }[];
  first3AvgPct: number;
  last3AvgPct: number;
  slopePpPerMonth: number;
  tStat: number;
  isSignificant: boolean;
  label: TrendLabel;
}

export interface SkillTrendsResult {
  months: { month: string; label: string; total: number }[];
  enoughMonths: boolean;
  rows: SkillTrendRow[];
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatYm(ym: string): string {
  const [y, m] = ym.split('-');
  const idx = parseInt(m, 10) - 1;
  return `${MONTH_SHORT[idx] ?? m} '${(y ?? '').slice(-2)}`;
}

// Two-tailed Student's t critical value at alpha = 0.05 for df = 1..60+
function tCritical95(df: number): number {
  const table: Record<number, number> = {
    1: 12.706, 2: 4.303, 3: 3.182, 4: 2.776, 5: 2.571,
    6: 2.447, 7: 2.365, 8: 2.306, 9: 2.262, 10: 2.228,
    11: 2.201, 12: 2.179, 13: 2.16, 14: 2.145, 15: 2.131,
    16: 2.12, 17: 2.11, 18: 2.101, 19: 2.093, 20: 2.086,
    24: 2.064, 30: 2.042, 40: 2.021, 60: 2.0,
  };
  if (df <= 0) return Infinity;
  if (table[df] !== undefined) return table[df];
  if (df < 24) return table[20];
  if (df < 30) return table[24];
  if (df < 40) return table[30];
  if (df < 60) return table[40];
  if (df < 120) return table[60];
  return 1.96;
}

function olsTrend(ys: number[]): { slope: number; tStat: number; isSignificant: boolean } {
  const n = ys.length;
  if (n < 6) {
    return { slope: 0, tStat: 0, isSignificant: false };
  }
  const meanX = (n - 1) / 2;
  const meanY = ys.reduce((acc, v) => acc + v, 0) / n;
  let sxx = 0;
  let sxy = 0;
  for (let i = 0; i < n; i++) {
    const dx = i - meanX;
    sxx += dx * dx;
    sxy += dx * (ys[i] - meanY);
  }
  if (sxx === 0) return { slope: 0, tStat: 0, isSignificant: false };
  const slope = sxy / sxx;
  const intercept = meanY - slope * meanX;
  let sse = 0;
  for (let i = 0; i < n; i++) {
    const residual = ys[i] - (intercept + slope * i);
    sse += residual * residual;
  }
  const df = n - 2;
  if (sse === 0) {
    const sig = Math.abs(slope) > 0.05;
    return { slope, tStat: sig ? 999 : 0, isSignificant: sig };
  }
  const se = Math.sqrt(sse / df / sxx);
  const tStat = se > 0 ? slope / se : 0;
  const isSignificant = Math.abs(tStat) >= tCritical95(df);
  return { slope, tStat, isSignificant };
}

export function computeSkillTrends(
  postings: CleanPosting[],
  skillsDict: SkillDictEntry[]
): SkillTrendsResult {
  const monthMap = new Map<string, CleanPosting[]>();
  for (const p of postings) {
    const list = monthMap.get(p.posting_month);
    if (list) list.push(p);
    else monthMap.set(p.posting_month, [p]);
  }
  const sortedMonths = Array.from(monthMap.keys()).sort();
  const months = sortedMonths.map((m) => ({
    month: m,
    label: formatYm(m),
    total: monthMap.get(m)?.length ?? 0,
  }));

  const enoughMonths = months.length >= 6;

  const rows: SkillTrendRow[] = skillsDict
    .map((entry) => {
      const monthly = sortedMonths.map((m) => {
        const list = monthMap.get(m) ?? [];
        const count = list.filter((p) => p.skills.includes(entry.skill_name)).length;
        const total = list.length;
        return {
          month: m,
          label: formatYm(m),
          count,
          total,
          pct: total > 0 ? Number(((count / total) * 100).toFixed(1)) : 0,
        };
      });

      const windowSize = Math.min(3, monthly.length);
      const firstSlice = monthly.slice(0, windowSize);
      const lastSlice = monthly.slice(monthly.length - windowSize);

      const first3AvgPct =
        windowSize > 0
          ? Number((firstSlice.reduce((s, d) => s + d.pct, 0) / windowSize).toFixed(1))
          : 0;
      const last3AvgPct =
        windowSize > 0
          ? Number((lastSlice.reduce((s, d) => s + d.pct, 0) / windowSize).toFixed(1))
          : 0;

      const { slope, tStat, isSignificant } = olsTrend(monthly.map((m) => m.pct));
      const slopeRounded = Number(slope.toFixed(2));
      let label: TrendLabel = 'Stable';
      if (enoughMonths && isSignificant) {
        if (slope > 0) label = 'Emerging';
        else if (slope < 0) label = 'Declining';
      }

      return {
        skillId: entry.skill_id,
        skillName: entry.skill_name,
        category: entry.category,
        monthly,
        first3AvgPct,
        last3AvgPct,
        slopePpPerMonth: slopeRounded,
        tStat: Number(tStat.toFixed(2)),
        isSignificant: enoughMonths && isSignificant,
        label,
      };
    })
    .sort((a, b) => Math.abs(b.slopePpPerMonth) - Math.abs(a.slopePpPerMonth));

  return { months, enoughMonths, rows };
}

/* -------------------------------------------------------------------------- */
/* Prompt 4: Skill Combinations & Lift                                        */
/* -------------------------------------------------------------------------- */

export interface SkillPairRow {
  skillA: string;
  skillB: string;
  count: number;
  pct: number;
  lift: number;
  roles: { role: string; count: number; pctOfRole: number }[];
}

export interface RoleBundleCard {
  role: string;
  totalPostings: number;
  topSkills: string[];
  bundleCount: number;
  bundlePct: number;
}

export interface SkillBundlesResult {
  skills: string[];
  matrix: number[][]; // counts
  matrixPct: number[][]; // % of all postings
  skillCounts: number[];
  maxOffDiagCount: number;
  topByCount: SkillPairRow[];
  topByLift: SkillPairRow[];
  recommendedByRole: RoleBundleCard[];
}

export function computeSkillBundles(
  postings: CleanPosting[],
  skillsDict: SkillDictEntry[]
): SkillBundlesResult {
  const denom = postings.length;
  const skillCountMap = new Map<string, number>();
  for (const p of postings) {
    for (const s of p.skills) {
      skillCountMap.set(s, (skillCountMap.get(s) ?? 0) + 1);
    }
  }

  // Order skills by frequency descending
  const orderedSkills = skillsDict
    .map((s) => s.skill_name)
    .sort((a, b) => (skillCountMap.get(b) ?? 0) - (skillCountMap.get(a) ?? 0));

  const idxMap = new Map<string, number>();
  orderedSkills.forEach((s, i) => idxMap.set(s, i));

  const n = orderedSkills.length;
  const matrix: number[][] = Array.from({ length: n }, () => Array(n).fill(0));
  const pairRoleCounts = new Map<string, Map<string, number>>();
  const roleTotals = new Map<string, number>();

  for (const p of postings) {
    roleTotals.set(p.standard_role, (roleTotals.get(p.standard_role) ?? 0) + 1);
    const idxs = p.skills
      .map((s) => idxMap.get(s))
      .filter((v): v is number => v !== undefined)
      .sort((a, b) => a - b);

    for (let i = 0; i < idxs.length; i++) {
      matrix[idxs[i]][idxs[i]]++;
      for (let j = i + 1; j < idxs.length; j++) {
        const a = idxs[i];
        const b = idxs[j];
        matrix[a][b]++;
        matrix[b][a]++;
        const key = `${orderedSkills[a]}||${orderedSkills[b]}`;
        let rMap = pairRoleCounts.get(key);
        if (!rMap) {
          rMap = new Map<string, number>();
          pairRoleCounts.set(key, rMap);
        }
        rMap.set(p.standard_role, (rMap.get(p.standard_role) ?? 0) + 1);
      }
    }
  }

  const skillCounts = orderedSkills.map((s) => skillCountMap.get(s) ?? 0);
  const matrixPct = matrix.map((row) =>
    row.map((cnt) => (denom > 0 ? Number(((cnt / denom) * 100).toFixed(1)) : 0))
  );

  let maxOffDiagCount = 0;
  const pairs: SkillPairRow[] = [];

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const cnt = matrix[i][j];
      if (cnt === 0) continue;
      if (cnt > maxOffDiagCount) maxOffDiagCount = cnt;
      const pAB = denom > 0 ? cnt / denom : 0;
      const pA = denom > 0 ? skillCounts[i] / denom : 0;
      const pB = denom > 0 ? skillCounts[j] / denom : 0;
      const lift = pA * pB > 0 ? Number((pAB / (pA * pB)).toFixed(2)) : 0;

      const key = `${orderedSkills[i]}||${orderedSkills[j]}`;
      const rMap = pairRoleCounts.get(key);
      const roles = rMap
        ? Array.from(rMap.entries())
            .map(([role, rCount]) => ({
              role,
              count: rCount,
              pctOfRole:
                (roleTotals.get(role) ?? 0) > 0
                  ? Number(((rCount / roleTotals.get(role)!) * 100).toFixed(1))
                  : 0,
            }))
            .sort((a, b) => b.count - a.count)
        : [];

      pairs.push({
        skillA: orderedSkills[i],
        skillB: orderedSkills[j],
        count: cnt,
        pct: Number((pAB * 100).toFixed(1)),
        lift,
        roles,
      });
    }
  }

  const topByCount = [...pairs].sort((a, b) => b.count - a.count || b.lift - a.lift).slice(0, 15);
  // Require at least 5 postings for lift stability when possible
  const liftEligible = pairs.filter((p) => p.count >= Math.min(5, Math.max(1, Math.floor(denom * 0.01))));
  const topByLift = [...(liftEligible.length >= 15 ? liftEligible : pairs)]
    .sort((a, b) => b.lift - a.lift || b.count - a.count)
    .slice(0, 15);

  // Recommended 3-skill bundles per role (top frequent 3-skill triplet per role)
  const rolesList = Array.from(roleTotals.keys()).sort((a, b) => (roleTotals.get(b) ?? 0) - (roleTotals.get(a) ?? 0));
  const recommendedByRole: RoleBundleCard[] = rolesList.map((role) => {
    const rPosts = postings.filter((p) => p.standard_role === role);
    const tripletCounts = new Map<string, number>();
    for (const p of rPosts) {
      if (p.skills.length < 3) continue;
      // Limit to top 8 skills of posting sorted alphabetically to stay fast
      const sorted = [...p.skills].sort();
      for (let i = 0; i < sorted.length; i++) {
        for (let j = i + 1; j < sorted.length; j++) {
          for (let k = j + 1; k < sorted.length; k++) {
            const key = `${sorted[i]}||${sorted[j]}||${sorted[k]}`;
            tripletCounts.set(key, (tripletCounts.get(key) ?? 0) + 1);
          }
        }
      }
    }
    const bestTriplet = Array.from(tripletCounts.entries()).sort((a, b) => b[1] - a[1])[0];
    if (bestTriplet) {
      return {
        role,
        totalPostings: rPosts.length,
        topSkills: bestTriplet[0].split('||'),
        bundleCount: bestTriplet[1],
        bundlePct: rPosts.length > 0 ? Number(((bestTriplet[1] / rPosts.length) * 100).toFixed(1)) : 0,
      };
    }
    // Fallback if role has postings with fewer than 3 skills
    const sCounts = new Map<string, number>();
    for (const p of rPosts) {
      for (const s of p.skills) sCounts.set(s, (sCounts.get(s) ?? 0) + 1);
    }
    const fallbackTop = Array.from(sCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map((e) => e[0]);
    return {
      role,
      totalPostings: rPosts.length,
      topSkills: fallbackTop,
      bundleCount: rPosts.filter((p) => fallbackTop.every((s) => p.skills.includes(s))).length,
      bundlePct:
        rPosts.length > 0
          ? Number(
              (
                (rPosts.filter((p) => fallbackTop.every((s) => p.skills.includes(s))).length /
                  rPosts.length) *
                100
              ).toFixed(1)
            )
          : 0,
    };
  });

  return {
    skills: orderedSkills,
    matrix,
    matrixPct,
    skillCounts,
    maxOffDiagCount,
    topByCount,
    topByLift,
    recommendedByRole,
  };
}

/* -------------------------------------------------------------------------- */
/* Prompt 5: Learning Roadmap                                                 */
/* -------------------------------------------------------------------------- */

export interface RoadmapSkillItem {
  id: string;
  month: 1 | 2 | 3;
  title: string;
  category: string;
  pct: number;
  count: number;
  defaultHours: number;
  defaultResource: string;
  isProject?: boolean;
}

export interface RoadmapPlan {
  role: string;
  level: ExperienceLevel;
  usedFallbackLevel: boolean;
  postingCount: number;
  months: { month: 1 | 2 | 3; heading: string; subtitle: string; items: RoadmapSkillItem[] }[];
}

const DEFAULT_RESOURCES: Record<string, string> = {
  SQL: 'https://sqlbolt.com',
  Python: 'https://docs.python.org/3/tutorial/',
  Excel: 'https://support.microsoft.com/en-us/excel',
  'Power BI': 'https://learn.microsoft.com/en-us/training/powerplatform/power-bi',
  Tableau: 'https://www.tableau.com/learn/training',
  'Machine Learning': 'https://scikit-learn.org/stable/tutorial/index.html',
  Statistics: 'https://www.khanacademy.org/math/statistics-probability',
  R: 'https://r4ds.hadley.nz',
  Spark: 'https://spark.apache.org/docs/latest/sql-getting-started.html',
  AWS: 'https://aws.amazon.com/training/digital/',
  Azure: 'https://learn.microsoft.com/en-us/training/azure/',
  Communication: 'https://www.coursera.org/learn/wharton-communication-skills',
  'Data Visualization': 'https://www.storytellingwithdata.com/blog',
};

export function computeRoadmap(
  postings: CleanPosting[],
  skillsDict: SkillDictEntry[],
  role: string,
  level: ExperienceLevel
): RoadmapPlan {
  let pool = postings.filter((p) => p.standard_role === role && p.experience_level === level);
  let usedFallbackLevel = false;
  if (pool.length === 0) {
    pool = postings.filter((p) => p.standard_role === role);
    usedFallbackLevel = true;
  }

  const denom = pool.length || 1;
  const counts = new Map<string, number>();
  for (const p of pool) {
    for (const s of p.skills) counts.set(s, (counts.get(s) ?? 0) + 1);
  }

  const ranked = skillsDict
    .map((entry) => ({
      ...entry,
      count: counts.get(entry.skill_name) ?? 0,
      pct: Number((((counts.get(entry.skill_name) ?? 0) / denom) * 100).toFixed(1)),
    }))
    .sort((a, b) => b.count - a.count || a.skill_name.localeCompare(b.skill_name));

  // Soft skills go to Month 3; technical skills fill Month 1 & Month 2
  const technical = ranked.filter((s) => s.category.toLowerCase() !== 'soft skill');
  const soft = ranked.filter((s) => s.category.toLowerCase() === 'soft skill');

  const m1Raw = technical.slice(0, 3);
  const m2Raw = technical.slice(3, 6);

  const mkItem = (
    s: (typeof ranked)[number],
    month: 1 | 2 | 3,
    defaultHours: number
  ): RoadmapSkillItem => ({
    id: `${role}::${level}::m${month}::${s.skill_name}`,
    month,
    title: s.skill_name,
    category: s.category,
    pct: s.pct,
    count: s.count,
    defaultHours,
    defaultResource: DEFAULT_RESOURCES[s.skill_name] ?? '',
  });

  const m1Items = m1Raw.map((s) => mkItem(s, 1, 20));
  const m2Items = m2Raw.map((s) => mkItem(s, 2, 16));

  const m3Items: RoadmapSkillItem[] = [
    ...soft.slice(0, 2).map((s) => mkItem(s, 3, 10)),
    {
      id: `${role}::${level}::m3::Portfolio Project`,
      month: 3,
      title: `Capstone ${role} Project`,
      category: 'Project Work',
      pct: 100,
      count: pool.length,
      defaultHours: 24,
      defaultResource: 'https://github.com',
      isProject: true,
    },
    {
      id: `${role}::${level}::m3::Dashboard Presentation`,
      month: 3,
      title: 'Stakeholder Case Study & README',
      category: 'Project Work',
      pct: 100,
      count: pool.length,
      defaultHours: 10,
      defaultResource: '',
      isProject: true,
    },
  ];

  return {
    role,
    level,
    usedFallbackLevel,
    postingCount: pool.length,
    months: [
      {
        month: 1,
        heading: 'Month 1 — Core Foundations',
        subtitle: 'Top 3 most frequently requested skills',
        items: m1Items,
      },
      {
        month: 2,
        heading: 'Month 2 — Differentiators',
        subtitle: 'Next 3 high-demand skills',
        items: m2Items,
      },
      {
        month: 3,
        heading: 'Month 3 — Projects & Soft Skills',
        subtitle: 'Applied portfolio work and communication',
        items: m3Items,
      },
    ],
  };
}

/* -------------------------------------------------------------------------- */
/* Prompt 7: Deterministic "Ask the Data" Question Parser                     */
/* -------------------------------------------------------------------------- */

export interface AskDataAnswer {
  question: string;
  canAnswer: boolean;
  reason?: string;
  parsed: {
    role: string | null;
    location: string | null;
    level: ExperienceLevel | null;
    asksSalary: boolean;
  };
  matchingPostings: number;
  topSkills: { skillName: string; count: number; pct: number }[];
  salary?: {
    count: number;
    avgMidpointLpa: number | null;
    isLowSample: boolean;
  };
}

const ROLE_ALIASES: { pattern: RegExp; role: string }[] = [
  { pattern: /\b(ml engineer|machine learning engineer|mle)\b/i, role: 'ML Engineer' },
  { pattern: /\b(data scientist|data science|\bds\b)\b/i, role: 'Data Scientist' },
  { pattern: /\b(data engineer|big data engineer|\bde\b)\b/i, role: 'Data Engineer' },
  { pattern: /\b(bi analyst|business intelligence|power bi developer|bi developer|\bbi\b)\b/i, role: 'BI Analyst' },
  { pattern: /\b(data analyst|\bda\b)\b/i, role: 'Data Analyst' },
];

export function answerDataQuestion(
  question: string,
  postings: CleanPosting[],
  skillsDict: SkillDictEntry[],
  allRoles: string[],
  allLocations: string[]
): AskDataAnswer {
  const q = question.trim();
  const qLower = q.toLowerCase();

  if (!q) {
    return {
      question: q,
      canAnswer: false,
      reason: 'Enter a question mentioning a role, city, or experience level.',
      parsed: { role: null, location: null, level: null, asksSalary: false },
      matchingPostings: 0,
      topSkills: [],
    };
  }

  // Parse role
  let matchedRole: string | null = null;
  for (const r of allRoles) {
    if (qLower.includes(r.toLowerCase())) {
      matchedRole = r;
      break;
    }
  }
  if (!matchedRole) {
    for (const alias of ROLE_ALIASES) {
      if (alias.pattern.test(q) && allRoles.includes(alias.role)) {
        matchedRole = alias.role;
        break;
      }
    }
  }

  // Parse location (match full location or city token, plus Bangalore -> Bengaluru alias)
  let matchedLocation: string | null = null;
  for (const loc of allLocations) {
    const city = loc.split(',')[0].trim().toLowerCase();
    if (qLower.includes(loc.toLowerCase()) || (city.length >= 3 && qLower.includes(city))) {
      matchedLocation = loc;
      break;
    }
  }
  if (!matchedLocation && /\bbangalore\b/i.test(q)) {
    matchedLocation = allLocations.find((l) => l.toLowerCase().includes('bengaluru')) ?? null;
  }
  if (!matchedLocation && /\bgurgaon\b/i.test(q)) {
    matchedLocation = allLocations.find((l) => l.toLowerCase().includes('gurugram')) ?? null;
  }

  // Parse experience level
  let matchedLevel: ExperienceLevel | null = null;
  if (/\b(entry|junior|jr|fresher|0-2|0–2|graduate|beginner)\b/i.test(q)) matchedLevel = 'Entry';
  else if (/\b(mid|intermediate|mid-level|3-5|3–5)\b/i.test(q)) matchedLevel = 'Mid';
  else if (/\b(senior|sr|lead|experienced|6\+)\b/i.test(q)) matchedLevel = 'Senior';

  const asksSalary = /\b(salary|pay|package|compensation|lpa|ctc|earn)\b/i.test(q);
  const asksSkills = /\b(skill|skills|learn|need|require|required|tools|stack|know|top)\b/i.test(q);

  if (!matchedRole && !matchedLocation && !matchedLevel && !asksSalary && !asksSkills) {
    return {
      question: q,
      canAnswer: false,
      reason:
        'This loaded dataset can only answer questions about roles, locations, experience levels, requested skills, and disclosed salaries. Try: "What skills does a Data Analyst in Pune need?"',
      parsed: { role: null, location: null, level: null, asksSalary },
      matchingPostings: 0,
      topSkills: [],
    };
  }

  const subset = postings.filter((p) => {
    if (matchedRole && p.standard_role !== matchedRole) return false;
    if (matchedLocation && p.location !== matchedLocation) return false;
    if (matchedLevel && p.experience_level !== matchedLevel) return false;
    return true;
  });

  if (subset.length === 0) {
    return {
      question: q,
      canAnswer: false,
      reason: 'The loaded dataset contains 0 postings matching those exact criteria, so this question cannot be answered without inventing data.',
      parsed: { role: matchedRole, location: matchedLocation, level: matchedLevel, asksSalary },
      matchingPostings: 0,
      topSkills: [],
    };
  }

  const skillCounts = new Map<string, number>();
  for (const p of subset) {
    for (const s of p.skills) {
      skillCounts.set(s, (skillCounts.get(s) ?? 0) + 1);
    }
  }

  const topSkills = skillsDict
    .map((s) => ({
      skillName: s.skill_name,
      count: skillCounts.get(s.skill_name) ?? 0,
      pct: Number((((skillCounts.get(s.skill_name) ?? 0) / subset.length) * 100).toFixed(1)),
    }))
    .filter((s) => s.count > 0)
    .sort((a, b) => b.count - a.count || a.skillName.localeCompare(b.skillName))
    .slice(0, 6);

  const salPosts = subset.filter((p) => p.has_salary && p.salary_midpoint_lpa !== null);
  const avgMid =
    salPosts.length > 0
      ? Number(
          (salPosts.reduce((acc, p) => acc + p.salary_midpoint_lpa!, 0) / salPosts.length).toFixed(1)
        )
      : null;

  return {
    question: q,
    canAnswer: true,
    parsed: { role: matchedRole, location: matchedLocation, level: matchedLevel, asksSalary },
    matchingPostings: subset.length,
    topSkills,
    salary: {
      count: salPosts.length,
      avgMidpointLpa: avgMid,
      isLowSample: salPosts.length < 30,
    },
  };
}
