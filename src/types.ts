export type RouteId =
  | 'overview'
  | 'skill-ranking'
  | 'role-experience'
  | 'location'
  | 'salary'
  | 'skill-gap'
  | 'skill-trends'
  | 'skill-bundles'
  | 'learning-roadmap'
  | 'data-method';

export type ExperienceLevel = 'Entry' | 'Mid' | 'Senior';

export type CanonicalCsvField =
  | 'posting_id'
  | 'job_title'
  | 'company'
  | 'industry'
  | 'location'
  | 'experience'
  | 'posting_date'
  | 'salary_min'
  | 'salary_max'
  | 'description';

export type ColumnMapping = Partial<Record<CanonicalCsvField, string>>;

export interface FilterState {
  location: string; // 'all' or city string
  role: string; // 'all' or standard_role
  experience: ExperienceLevel[];
  dateStart: string; // YYYY-MM-DD or ''
  dateEnd: string; // YYYY-MM-DD or ''
}

export interface SkillDictEntry {
  skill_id: number;
  skill_name: string;
  category: string;
  aliases: string[];
}

export interface RawPostingRow {
  posting_id: string;
  job_title: string;
  company: string;
  industry: string;
  location: string;
  experience: string;
  posting_date: string;
  salary_min_inr: string;
  salary_max_inr: string;
  description: string;
}

export interface CleanPosting {
  posting_id: string;
  job_title: string;
  standard_role: string;
  company: string;
  industry: string;
  location: string;
  city: string;
  state: string;
  experience_years: number;
  experience_level: ExperienceLevel;
  posting_date: string; // YYYY-MM-DD
  posting_month: string; // YYYY-MM
  salary_min_inr: number | null;
  salary_max_inr: number | null;
  salary_midpoint_inr: number | null;
  salary_midpoint_lpa: number | null;
  has_salary: boolean;
  description: string;
  skills: string[]; // canonical skill names detected
  skill_ids: number[];
}

export interface CleaningAudit {
  rawCount: number;
  htmlStrippedCount: number;
  emptyDescRemoved: number;
  afterEmptyCount: number;
  duplicatesRemoved: number;
  invalidDateRemoved: number;
  cleanCount: number;
  postingSkillPairs: number;
  falsePositiveGuards: { term: string; avoidedSkill: string; count: number }[];
  dateMin: string;
  dateMax: string;
  sourceLabel: string;
  licence?: string;
  isBundledSample: boolean;
  groundTruthEval?: {
    evaluatedPostings: number;
    truePositives: number;
    falsePositives: number;
    falseNegatives: number;
    precision: number;
    recall: number;
    f1: number;
  };
}

export interface ProcessedDataset {
  postings: CleanPosting[];
  skillsDict: SkillDictEntry[];
  audit: CleaningAudit;
  allRoles: string[];
  allLocations: string[];
  allCategories: string[];
}

export interface TooltipState {
  visible: boolean;
  text: string;
  x: number;
  y: number;
}
