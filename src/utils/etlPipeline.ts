import {
  CleanPosting,
  CleaningAudit,
  ColumnMapping,
  ExperienceLevel,
  FilterState,
  ProcessedDataset,
  SkillDictEntry,
} from '../types';

/**
 * RFC-4180 compliant CSV parser supporting quoted fields, escaped quotes, and multiline text.
 */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  // Strip UTF-8 BOM if present
  const input = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const next = input[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  if (rows.length === 0) return [];

  const headers = rows[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, '_'));
  const objects: Record<string, string>[] = [];

  for (let r = 1; r < rows.length; r++) {
    const cols = rows[r];
    if (cols.length === 1 && cols[0].trim() === '') continue;
    const obj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = (cols[c] ?? '').trim();
    }
    objects.push(obj);
  }

  return objects;
}

export function extractCsvHeaders(text: string): string[] {
  const input = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const firstLine = input.split(/\r\n|\n|\r/, 1)[0] ?? '';
  if (!firstLine.trim()) return [];
  const headers: string[] = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < firstLine.length; i++) {
    const ch = firstLine[i];
    if (inQuotes) {
      if (ch === '"' && firstLine[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      headers.push(field.trim().toLowerCase().replace(/\s+/g, '_'));
      field = '';
    } else {
      field += ch;
    }
  }
  headers.push(field.trim().toLowerCase().replace(/\s+/g, '_'));
  return headers.filter(Boolean);
}

export function inferColumnMapping(headers: string[]): ColumnMapping {
  const find = (candidates: string[]) =>
    candidates.find((c) => headers.includes(c)) ?? '';
  return {
    posting_id: find(['posting_id', 'job_id', 'id']),
    job_title: find(['job_title', 'title', 'role', 'position']),
    company: find(['company', 'company_name', 'employer', 'organization']),
    industry: find(['industry', 'sector', 'domain']),
    location: find(['location', 'city', 'job_location']),
    experience: find(['experience', 'years_experience', 'exp', 'experience_level']),
    posting_date: find(['posting_date', 'date_posted', 'date', 'posted_date']),
    salary_min: find(['salary_min_inr', 'salary_min', 'min_salary', 'min_pay']),
    salary_max: find(['salary_max_inr', 'salary_max', 'max_salary', 'max_pay']),
    description: find(['description', 'job_description', 'desc', 'details']),
  };
}

export function parseSkillsDictionary(csvText: string): SkillDictEntry[] {
  const rows = parseCsv(csvText);
  return rows
    .filter((r) => r.skill_name && r.skill_name.trim().length > 0)
    .map((r, idx) => {
      const id = parseInt(r.skill_id, 10) || idx + 1;
      const rawAliases = r.aliases ? r.aliases.split('|') : [];
      const aliasSet = new Set<string>([r.skill_name.trim()]);
      for (const a of rawAliases) {
        const trimmed = a.trim();
        if (trimmed) aliasSet.add(trimmed);
      }
      return {
        skill_id: id,
        skill_name: r.skill_name.trim(),
        category: (r.category || 'General').trim(),
        aliases: Array.from(aliasSet),
      };
    });
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Compiles case-insensitive whole-word/token-boundary regex patterns matching Section VI.B of the paper:
 * (?<![A-Za-z0-9+#])alias(?![A-Za-z0-9+#])
 */
function buildSkillMatchers(skillsDict: SkillDictEntry[]) {
  return skillsDict.map((entry) => ({
    entry,
    patterns: entry.aliases.map(
      (alias) => new RegExp(`(?<![A-Za-z0-9+#])${escapeRegExp(alias)}(?![A-Za-z0-9+#])`, 'i')
    ),
  }));
}

export function stripHtml(raw: string): { cleaned: string; hadHtml: boolean } {
  const htmlTagPattern = /<\/?[a-z][^>]*>/gi;
  const hadHtml = /<\/?[a-z][^>]*>/i.test(raw);
  const cleaned = raw
    .replace(htmlTagPattern, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim();
  return { cleaned, hadHtml };
}

export function standardizeRole(jobTitle: string): string {
  const t = jobTitle.toLowerCase();
  if (t.includes('ml engineer') || t.includes('machine learning engineer')) return 'ML Engineer';
  if (t.includes('data scientist')) return 'Data Scientist';
  if (t.includes('big data engineer') || t.includes('data engineer')) return 'Data Engineer';
  if (
    t.includes('business intelligence') ||
    t.includes('power bi') ||
    t.includes('bi developer') ||
    /\bbi\b/.test(t)
  ) {
    return 'BI Analyst';
  }
  if (t.includes('data analyst')) return 'Data Analyst';
  return jobTitle.trim() || 'Other';
}

export function parseExperienceYears(expRaw: string): number {
  const match = String(expRaw || '').match(/(\d+(?:\.\d+)?)/);
  if (!match) return 0;
  return Math.max(0, Math.round(parseFloat(match[1])));
}

export function deriveExperienceLevel(years: number): ExperienceLevel {
  if (years <= 2) return 'Entry';
  if (years <= 5) return 'Mid';
  return 'Senior';
}

export function splitLocation(raw: string): { location: string; city: string; state: string } {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return { location: 'Unspecified', city: 'Unspecified', state: '' };
  if (cleaned.toLowerCase() === 'remote') {
    return { location: 'Remote', city: 'Remote', state: 'Remote' };
  }
  const parts = cleaned.split(',').map((p) => p.trim());
  const city = parts[0] || cleaned;
  const state = parts[1] || '';
  return { location: state ? `${city}, ${state}` : city, city, state };
}

function parseNumericSalary(val: string): number | null {
  if (!val) return null;
  const cleaned = val.replace(/[₹,\s]/g, '');
  const num = parseFloat(cleaned);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function normalizeDate(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // ISO YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  // Explicit DD-MM-YYYY or DD/MM/YYYY (common in Indian job CSVs)
  const dmy = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmy) {
    const day = parseInt(dmy[1], 10);
    const month = parseInt(dmy[2], 10);
    const year = parseInt(dmy[3], 10);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31 && year >= 1990 && year <= 2100) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
    return null;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const d = String(parsed.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function runCleaningAndExtraction(
  postingsCsvText: string,
  skillsCsvText: string,
  sourceLabel = 'job_postings_raw.csv + skills_dictionary.csv (Sample synthetic data)',
  isBundledSample = true,
  groundTruthCsvText?: string,
  columnMapping?: ColumnMapping,
  licence = 'Synthetic sample (testing only — no external licence)'
): ProcessedDataset {
  const rawRows = parseCsv(postingsCsvText);
  const headers = extractCsvHeaders(postingsCsvText);
  const resolvedMap: ColumnMapping = {
    ...inferColumnMapping(headers),
    ...(columnMapping ?? {}),
  };
  const pick = (row: Record<string, string>, field: keyof ColumnMapping): string => {
    const key = resolvedMap[field];
    if (key && row[key] !== undefined) return row[key];
    return row[field] ?? '';
  };

  const skillsDict = parseSkillsDictionary(skillsCsvText);
  const matchers = buildSkillMatchers(skillsDict);

  let htmlStrippedCount = 0;
  let emptyDescRemoved = 0;
  let duplicatesRemoved = 0;
  let invalidDateRemoved = 0;
  let mysqlOnlyCount = 0;
  let htmlTokenCount = 0;
  let totalPairs = 0;

  const afterEmpty: {
    row: Record<string, string>;
    cleanDesc: string;
    postingDate: string;
  }[] = [];

  for (const row of rawRows) {
    const rawDesc = pick(row, 'description');
    const { cleaned, hadHtml } = stripHtml(rawDesc);
    if (hadHtml) htmlStrippedCount++;

    if (!cleaned) {
      emptyDescRemoved++;
      continue;
    }

    const postingDate = normalizeDate(pick(row, 'posting_date'));
    if (!postingDate) {
      invalidDateRemoved++;
      continue;
    }

    afterEmpty.push({ row, cleanDesc: cleaned, postingDate });
  }

  const seenKeys = new Set<string>();
  const postings: CleanPosting[] = [];

  for (const item of afterEmpty) {
    const { row, cleanDesc, postingDate } = item;
    const jobTitle = pick(row, 'job_title').trim();
    const company = pick(row, 'company').trim();
    const locObj = splitLocation(pick(row, 'location'));

    // Duplicate key matching paper Section V.C: job_title, company, location, description
    const dupKey = `${jobTitle.toLowerCase()}||${company.toLowerCase()}||${locObj.location.toLowerCase()}||${cleanDesc.toLowerCase()}`;
    if (seenKeys.has(dupKey)) {
      duplicatesRemoved++;
      continue;
    }
    seenKeys.add(dupKey);

    const years = parseExperienceYears(pick(row, 'experience'));
    const expLevel = deriveExperienceLevel(years);
    const stdRole = standardizeRole(jobTitle);

    const sMin = parseNumericSalary(pick(row, 'salary_min') || row.salary_min_inr || '');
    const sMax = parseNumericSalary(pick(row, 'salary_max') || row.salary_max_inr || '');
    const hasSalary = sMin !== null && sMax !== null && sMax >= sMin;
    const midpointInr = hasSalary ? (sMin + sMax) / 2 : null;
    const midpointLpa = midpointInr !== null ? midpointInr / 100000 : null;

    // Detect false-positive guard examples
    if (/\bmysql\b/i.test(cleanDesc) && !/(?<![A-Za-z0-9+#])sql(?![A-Za-z0-9+#])/i.test(cleanDesc)) {
      mysqlOnlyCount++;
    }
    if (/\bhtml\b/i.test(cleanDesc) && !/(?<![A-Za-z0-9+#])ml(?![A-Za-z0-9+#])/i.test(cleanDesc)) {
      htmlTokenCount++;
    }

    const detectedNames: string[] = [];
    const detectedIds: number[] = [];
    for (const m of matchers) {
      if (m.patterns.some((pat) => pat.test(cleanDesc))) {
        detectedNames.push(m.entry.skill_name);
        detectedIds.push(m.entry.skill_id);
      }
    }
    totalPairs += detectedNames.length;

    postings.push({
      posting_id: pick(row, 'posting_id') || String(postings.length + 1),
      job_title: jobTitle,
      standard_role: stdRole,
      company,
      industry: pick(row, 'industry').trim() || 'Unspecified',
      location: locObj.location,
      city: locObj.city,
      state: locObj.state,
      experience_years: years,
      experience_level: expLevel,
      posting_date: postingDate,
      posting_month: postingDate.slice(0, 7),
      salary_min_inr: sMin,
      salary_max_inr: sMax,
      salary_midpoint_inr: midpointInr,
      salary_midpoint_lpa: midpointLpa,
      has_salary: hasSalary,
      description: cleanDesc,
      skills: detectedNames,
      skill_ids: detectedIds,
    });
  }

  const dates = postings.map((p) => p.posting_date).sort();
  const dateMin = dates[0] || '';
  const dateMax = dates[dates.length - 1] || '';

  // Optional groundtruth evaluation (Precision / Recall / F1)
  let groundTruthEval: CleaningAudit['groundTruthEval'];
  if (groundTruthCsvText && groundTruthCsvText.trim().length > 0) {
    const gtRows = parseCsv(groundTruthCsvText);
    const gtMap = new Map<string, Set<string>>();
    for (const r of gtRows) {
      const pid = (r.posting_id || '').trim();
      const sName = (r.skill_name || '').trim();
      if (!pid || !sName) continue;
      if (!gtMap.has(pid)) gtMap.set(pid, new Set());
      gtMap.get(pid)!.add(sName);
    }

    let tp = 0;
    let fp = 0;
    let fn = 0;
    let evalCount = 0;
    for (const p of postings) {
      const truth = gtMap.get(p.posting_id);
      if (!truth) continue;
      evalCount++;
      const pred = new Set(p.skills);
      for (const s of pred) {
        if (truth.has(s)) tp++;
        else fp++;
      }
      for (const s of truth) {
        if (!pred.has(s)) fn++;
      }
    }

    if (evalCount > 0) {
      const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
      const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
      const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
      groundTruthEval = {
        evaluatedPostings: evalCount,
        truePositives: tp,
        falsePositives: fp,
        falseNegatives: fn,
        precision: Number((precision * 100).toFixed(1)),
        recall: Number((recall * 100).toFixed(1)),
        f1: Number((f1 * 100).toFixed(1)),
      };
    }
  }

  const allRoles = Array.from(new Set(postings.map((p) => p.standard_role))).sort();
  const allLocations = Array.from(new Set(postings.map((p) => p.location))).sort((a, b) =>
    a === 'Remote' ? 1 : b === 'Remote' ? -1 : a.localeCompare(b)
  );
  const allCategories = Array.from(new Set(skillsDict.map((s) => s.category))).sort();

  return {
    postings,
    skillsDict,
    allRoles,
    allLocations,
    allCategories,
    audit: {
      rawCount: rawRows.length,
      htmlStrippedCount,
      emptyDescRemoved,
      afterEmptyCount: rawRows.length - emptyDescRemoved - invalidDateRemoved,
      duplicatesRemoved,
      invalidDateRemoved,
      cleanCount: postings.length,
      postingSkillPairs: totalPairs,
      falsePositiveGuards: [
        { term: 'MySQL', avoidedSkill: 'SQL', count: mysqlOnlyCount },
        { term: 'HTML', avoidedSkill: 'ML', count: htmlTokenCount },
      ],
      dateMin,
      dateMax,
      sourceLabel,
      licence,
      isBundledSample,
      groundTruthEval,
    },
  };
}

export function applyGlobalFilters(postings: CleanPosting[], filters: FilterState): CleanPosting[] {
  return postings.filter((p) => {
    if (filters.location !== 'all' && p.location !== filters.location) return false;
    if (filters.role !== 'all' && p.standard_role !== filters.role) return false;
    if (!filters.experience.includes(p.experience_level)) return false;
    if (filters.dateStart && p.posting_date < filters.dateStart) return false;
    if (filters.dateEnd && p.posting_date > filters.dateEnd) return false;
    return true;
  });
}

export function formatPeriodLabel(dateMin: string, dateMax: string): string {
  if (!dateMin || !dateMax) return 'N/A';
  const fmt = (d: string) => {
    const [y, m] = d.split('-');
    const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const idx = parseInt(m, 10) - 1;
    return `${names[idx] ?? m} ${y}`;
  };
  return `${fmt(dateMin)} – ${fmt(dateMax)}`;
}
