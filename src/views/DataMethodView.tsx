import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Brain,
  CheckCircle2,
  CheckSquare,
  CloudDownload,
  Database,
  Download,
  FileText,
  RotateCcw,
  Sparkles,
  Upload,
} from 'lucide-react';
import { CanonicalCsvField, ColumnMapping, ProcessedDataset } from '../types';
import { extractCsvHeaders, formatPeriodLabel, inferColumnMapping } from '../utils/etlPipeline';
import { downloadCsv } from '../utils/exportCsv';

interface DataMethodViewProps {
  dataset: ProcessedDataset;
  onUploadCsvs: (files: {
    postingsText?: string;
    skillsText?: string;
    groundTruthText?: string;
    postingsFileName?: string;
    skillsFileName?: string;
    columnMapping?: ColumnMapping;
    licence?: string;
  }) => void;
  onResetToSample: () => void;
  onNotify: (msg: string) => void;
}

const PIPELINE = [
  { step: '1. Data source', detail: 'CSV postings & skills dictionary', icon: CloudDownload },
  { step: '2. Python cleaning', detail: 'Strip HTML, remove blanks & duplicates, parse years', icon: Sparkles },
  { step: '3. Skill extraction', detail: 'Case-insensitive whole-word alias regex matching', icon: Brain },
  { step: '4. SQL', detail: '3-table schema (postings, skills, bridge) & Queries 1–5', icon: Database },
  { step: '5. Excel validation', detail: 'Independent counts, duplicate check & salary completeness', icon: CheckSquare },
  { step: '6. Power BI / Web', detail: 'Interactive KPIs, slicers & SkillScope visuals', icon: BarChart3 },
];

const CANONICAL_FIELDS: { key: CanonicalCsvField; label: string; required?: boolean }[] = [
  { key: 'posting_id', label: 'posting_id' },
  { key: 'job_title', label: 'job_title', required: true },
  { key: 'company', label: 'company' },
  { key: 'industry', label: 'industry' },
  { key: 'location', label: 'location', required: true },
  { key: 'experience', label: 'experience' },
  { key: 'posting_date', label: 'posting_date', required: true },
  { key: 'salary_min', label: 'salary_min' },
  { key: 'salary_max', label: 'salary_max' },
  { key: 'description', label: 'description', required: true },
];

const LIMITATIONS = [
  {
    title: 'Dataset coverage',
    detail:
      'Findings represent only the loaded CSV source and time window. They do not claim to capture the entire labour market or unadvertised openings.',
  },
  {
    title: 'Dictionary-based extraction',
    detail:
      'Only skills listed in the active skills dictionary are detected. Emerging frameworks not yet added as aliases are missed, and ambiguous short tokens require boundary rules.',
  },
  {
    title: 'Requirement inflation',
    detail:
      'Employers often publish broad wish-lists of tools in job advertisements. A high mention rate indicates visibility in ads rather than mandatory day-to-day usage.',
  },
  {
    title: 'Salary gaps',
    detail:
      'Many postings omit pay ranges entirely. Missing salaries are excluded rather than imputed, and groups with fewer than 30 disclosed salaries are flagged as indicative only.',
  },
  {
    title: 'Short time period',
    detail:
      'Multi-year forecasting cannot be reliably inferred from a short or single-season posting snapshot. Trend labels require at least 6 months and statistical significance (p < 0.05).',
  },
];

const ACCURACY_STORAGE_KEY = 'skillscope-manual-accuracy-v1';

interface ManualAccuracy {
  precision: string;
  recall: string;
  f1: string;
  notes: string;
}

function loadAccuracy(): ManualAccuracy {
  try {
    const raw = localStorage.getItem(ACCURACY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        precision: String(parsed.precision ?? ''),
        recall: String(parsed.recall ?? ''),
        f1: String(parsed.f1 ?? ''),
        notes: String(parsed.notes ?? ''),
      };
    }
  } catch {
    // ignore storage errors
  }
  return { precision: '', recall: '', f1: '', notes: '' };
}

export function DataMethodView({
  dataset,
  onUploadCsvs,
  onResetToSample,
  onNotify,
}: DataMethodViewProps) {
  const postingsInputRef = useRef<HTMLInputElement>(null);
  const skillsInputRef = useRef<HTMLInputElement>(null);
  const gtInputRef = useRef<HTMLInputElement>(null);

  const [uploadStatus, setUploadStatus] = useState<string>('');
  const [pendingCsv, setPendingCsv] = useState<{ fileName: string; text: string; headers: string[] } | null>(null);
  const [colMap, setColMap] = useState<ColumnMapping>({});
  const [licenceInput, setLicenceInput] = useState<string>('');
  const [accuracy, setAccuracy] = useState<ManualAccuracy>(loadAccuracy);

  useEffect(() => {
    try {
      localStorage.setItem(ACCURACY_STORAGE_KEY, JSON.stringify(accuracy));
    } catch {
      // ignore storage errors
    }
  }, [accuracy]);

  // Sync measured ground-truth evaluation into editable fields when uploaded
  useEffect(() => {
    if (dataset.audit.groundTruthEval) {
      setAccuracy((prev) => ({
        ...prev,
        precision: String(dataset.audit.groundTruthEval!.precision),
        recall: String(dataset.audit.groundTruthEval!.recall),
        f1: String(dataset.audit.groundTruthEval!.f1),
        notes: `Measured on ${dataset.audit.groundTruthEval!.evaluatedPostings} labelled postings`,
      }));
    }
  }, [dataset.audit.groundTruthEval]);

  const { audit } = dataset;
  const withSalaryCount = dataset.postings.filter((p) => p.has_salary).length;
  const salaryCoveragePct =
    audit.cleanCount > 0 ? ((withSalaryCount / audit.cleanCount) * 100).toFixed(1) : '0.0';
  const periodLabel = formatPeriodLabel(audit.dateMin, audit.dateMax);

  const handleFileChange = async (
    kind: 'postings' | 'skills' | 'groundtruth',
    file: File | undefined
  ) => {
    if (!file) return;
    const text = await file.text();
    if (kind === 'postings') {
      const headers = extractCsvHeaders(text);
      const inferred = inferColumnMapping(headers);
      setPendingCsv({ fileName: file.name, text, headers });
      setColMap(inferred);
      setUploadStatus(`Staged ${file.name} (${headers.length} columns detected). Confirm column mapping below and click Apply.`);
    } else if (kind === 'skills') {
      onUploadCsvs({ skillsText: text, skillsFileName: file.name });
      setUploadStatus(`Loaded ${file.name} and re-ran alias matching.`);
    } else {
      onUploadCsvs({ groundTruthText: text });
      setUploadStatus(`Evaluated extraction against ${file.name}.`);
    }
  };

  const applyMappedCsv = () => {
    if (!pendingCsv) return;
    onUploadCsvs({
      postingsText: pendingCsv.text,
      postingsFileName: pendingCsv.fileName,
      columnMapping: colMap,
      licence: licenceInput.trim() || 'User-provided dataset (verify licence)',
    });
    setUploadStatus(`Loaded ${pendingCsv.fileName} with mapped columns and removed the Sample data badge.`);
    setPendingCsv(null);
  };

  const exportCleanPostings = () => {
    downloadCsv(
      'job_postings_cleaned.csv',
      ['posting_id', 'standard_role', 'company', 'location', 'experience_years', 'experience_level', 'posting_date', 'salary_midpoint_inr', 'skills'],
      dataset.postings.map((p) => [
        p.posting_id,
        p.standard_role,
        p.company,
        p.location,
        p.experience_years,
        p.experience_level,
        p.posting_date,
        p.salary_midpoint_inr ?? '',
        p.skills.join('|'),
      ])
    );
    onNotify('Downloaded job_postings_cleaned.csv');
  };

  const exportPostingSkillsBridge = () => {
    const rows: (string | number)[][] = [];
    for (const p of dataset.postings) {
      p.skills.forEach((skill, idx) => {
        rows.push([p.posting_id, p.skill_ids[idx] ?? '', skill]);
      });
    }
    downloadCsv('posting_skills_bridge.csv', ['posting_id', 'skill_id', 'skill_name'], rows);
    onNotify('Downloaded posting_skills_bridge.csv');
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Method and Limitations</h1>
          <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            Pipeline architecture, real-CSV column mapping, dataset facts, editable extraction accuracy, and study limitations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={exportCleanPostings}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-xs font-medium hover:bg-light-surface-container-low cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export Cleaned CSV</span>
          </button>
          <button
            type="button"
            onClick={exportPostingSkillsBridge}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-xs font-medium hover:opacity-90 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export Bridge CSV</span>
          </button>
        </div>
      </div>

      {/* 6-Stage Pipeline */}
      <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-4">
        <header>
          <h2 className="text-base font-semibold">End-to-End Analytics Pipeline</h2>
          <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            Data source → Python cleaning → Skill extraction → SQL → Excel validation → Power BI / Web
          </p>
        </header>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-stretch">
          {PIPELINE.map((stage, i) => {
            const Icon = stage.icon;
            const last = i === PIPELINE.length - 1;
            return (
              <div
                key={stage.step}
                className={`p-4 rounded-xl border flex flex-col gap-2 ${
                  last
                    ? 'bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container border-light-primary dark:border-dark-primary'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant/60 dark:border-dark-outline-variant'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                <h3 className="text-xs font-bold">{stage.step}</h3>
                <p className="text-[11px] leading-relaxed opacity-85">{stage.detail}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Dataset Facts + Editable Extraction Accuracy */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <article className="lg:col-span-6 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-4">
          <header>
            <h2 className="text-base font-semibold">Dataset Facts</h2>
            <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
              Live summary of the currently loaded dataset shown in the footer
            </p>
          </header>

          <table className="w-full text-left border-collapse text-sm">
            <tbody className="divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant">
              <tr>
                <th className="py-2.5 pr-3 text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant w-36">Source</th>
                <td className="py-2.5 text-xs">{audit.sourceLabel}</td>
              </tr>
              <tr>
                <th className="py-2.5 pr-3 text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">Licence</th>
                <td className="py-2.5 text-xs">{audit.licence || (audit.isBundledSample ? 'Synthetic sample (testing only)' : 'Not specified')}</td>
              </tr>
              <tr>
                <th className="py-2.5 pr-3 text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">Period</th>
                <td className="py-2.5 text-xs tabular-nums">{periodLabel}</td>
              </tr>
              <tr>
                <th className="py-2.5 pr-3 text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">Postings</th>
                <td className="py-2.5 text-xs tabular-nums">
                  {audit.cleanCount.toLocaleString()} clean postings (from {audit.rawCount.toLocaleString()} raw)
                </td>
              </tr>
              <tr>
                <th className="py-2.5 pr-3 text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">% with salary</th>
                <td className="py-2.5 text-xs tabular-nums">
                  {salaryCoveragePct}% ({withSalaryCount.toLocaleString()} postings with both min &amp; max)
                </td>
              </tr>
            </tbody>
          </table>
        </article>

        <article className="lg:col-span-6 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-4">
          <header>
            <h2 className="text-base font-semibold">Extraction Accuracy (Table VI — Editable)</h2>
            <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
              Enter measured Precision, Recall, and F1 from your ~200 hand-labelled sample, or upload <code>groundtruth.csv</code> below to compute automatically. Saved in browser.
            </p>
          </header>

          <div className="grid grid-cols-3 gap-3">
            {(
              [
                { key: 'precision', label: 'Precision (%)' },
                { key: 'recall', label: 'Recall (%)' },
                { key: 'f1', label: 'F1 Score (%)' },
              ] as const
            ).map((field) => (
              <label key={field.key} className="flex flex-col gap-1">
                <span className="text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {field.label}
                </span>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max="100"
                  placeholder="—"
                  value={accuracy[field.key]}
                  onChange={(e) => setAccuracy((prev) => ({ ...prev, [field.key]: e.target.value }))}
                  className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-3 py-2 text-base font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-light-primary"
                />
              </label>
            ))}
          </div>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Evaluation note (optional)
            </span>
            <input
              type="text"
              placeholder="e.g., After fixing boundary rules on 200 labelled rows"
              value={accuracy.notes}
              onChange={(e) => setAccuracy((prev) => ({ ...prev, notes: e.target.value }))}
              className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-light-primary"
            />
          </label>
        </article>
      </div>

      {/* Upload Real CSV Files + Column Mapper */}
      <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-4 no-print">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">Swap In Real Dataset CSV (with Column Mapping)</h2>
            <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 max-w-2xl">
              Upload any real Kaggle job-postings CSV to replace the synthetic sample dataset and remove the &ldquo;Sample (synthetic) data&rdquo; badge automatically. All cleaning steps (HTML strip, empty descriptions, duplicates) remain active.
            </p>
          </div>
          {!audit.isBundledSample && (
            <button
              type="button"
              onClick={onResetToSample}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-xs font-medium hover:bg-light-surface-container-low cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Restore Bundled Sample
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            ref={postingsInputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => handleFileChange('postings', e.target.files?.[0])}
          />
          <button
            type="button"
            onClick={() => postingsInputRef.current?.click()}
            className="p-4 rounded-xl border border-dashed border-light-outline dark:border-dark-outline hover:border-light-primary dark:hover:border-dark-primary bg-light-surface-container-low dark:bg-dark-surface-container text-left flex items-center gap-3 cursor-pointer transition-colors"
          >
            <Upload className="w-5 h-5 text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-xs font-semibold">Upload real postings CSV</p>
              <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                Map custom columns &amp; remove sample badge
              </p>
            </div>
          </button>

          <input
            ref={skillsInputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => handleFileChange('skills', e.target.files?.[0])}
          />
          <button
            type="button"
            onClick={() => skillsInputRef.current?.click()}
            className="p-4 rounded-xl border border-dashed border-light-outline dark:border-dark-outline hover:border-light-primary dark:hover:border-dark-primary bg-light-surface-container-low dark:bg-dark-surface-container text-left flex items-center gap-3 cursor-pointer transition-colors"
          >
            <Upload className="w-5 h-5 text-light-secondary dark:text-dark-secondary shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-xs font-semibold">Upload skills_dictionary.csv</p>
              <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                Updates aliases &amp; re-tags postings
              </p>
            </div>
          </button>

          <input
            ref={gtInputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => handleFileChange('groundtruth', e.target.files?.[0])}
          />
          <button
            type="button"
            onClick={() => gtInputRef.current?.click()}
            className="p-4 rounded-xl border border-dashed border-light-outline dark:border-dark-outline hover:border-light-primary dark:hover:border-dark-primary bg-light-surface-container-low dark:bg-dark-surface-container text-left flex items-center gap-3 cursor-pointer transition-colors"
          >
            <Upload className="w-5 h-5 text-accent-amber dark:text-dark-tertiary shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-xs font-semibold">Upload labels / groundtruth.csv</p>
              <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                Auto-computes Precision, Recall &amp; F1
              </p>
            </div>
          </button>
        </div>

        {/* Column Mapping Panel when CSV is staged */}
        {pendingCsv && (
          <div className="p-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-light-primary/50 dark:border-dark-primary/50 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold">Map CSV Columns — {pendingCsv.fileName}</h3>
                <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Match your file&apos;s headers to SkillScope&apos;s canonical fields.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingCsv(null)}
                className="text-xs text-light-on-surface-variant hover:underline cursor-pointer"
              >
                Cancel
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {CANONICAL_FIELDS.map((field) => (
                <label key={field.key} className="flex flex-col gap-1">
                  <span className="text-[11px] font-mono font-semibold">
                    {field.label}
                    {field.required ? ' *' : ''}
                  </span>
                  <select
                    value={colMap[field.key] ?? ''}
                    onChange={(e) => setColMap((prev) => ({ ...prev, [field.key]: e.target.value }))}
                    className="rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-xs py-1.5 px-2"
                  >
                    <option value="">(None / blank)</option>
                    {pendingCsv.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>

            <div className="flex flex-wrap items-end justify-between gap-3">
              <label className="flex flex-col gap-1 flex-1 min-w-[220px]">
                <span className="text-xs font-medium">Dataset Licence / Source note</span>
                <input
                  type="text"
                  placeholder="e.g., CC0 Public Domain — Kaggle (downloaded 2026-12-27)"
                  value={licenceInput}
                  onChange={(e) => setLicenceInput(e.target.value)}
                  className="rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-xs py-2 px-3"
                />
              </label>
              <button
                type="button"
                onClick={applyMappedCsv}
                className="px-4 py-2 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-xs font-semibold hover:opacity-95 cursor-pointer"
              >
                Apply Mapping &amp; Clean Data
              </button>
            </div>
          </div>
        )}

        {uploadStatus && (
          <p className="text-xs font-medium text-light-secondary dark:text-dark-secondary flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            {uploadStatus}
          </p>
        )}
      </section>

      {/* Limitations List (Prompt 6) */}
      <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-4">
        <header className="flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-accent-amber dark:text-dark-tertiary" aria-hidden="true" />
          <div>
            <h2 className="text-base font-semibold">Study Limitations</h2>
            <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Key constraints to keep in mind when interpreting results from this dashboard
            </p>
          </div>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {LIMITATIONS.map((lim) => (
            <article
              key={lim.title}
              className="p-4 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant flex flex-col gap-1.5"
            >
              <h3 className="text-sm font-semibold">{lim.title}</h3>
              <p className="text-xs leading-relaxed text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {lim.detail}
              </p>
            </article>
          ))}
        </div>
      </section>

      {/* Table IV Preprocessing Audit + Whole-Word Guards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <article className="lg:col-span-7 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-4">
          <header>
            <h2 className="text-base font-semibold">Preprocessing Audit (Paper Table IV)</h2>
            <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
              Live record counts from the browser cleaning engine ({audit.htmlStrippedCount} HTML descriptions stripped)
            </p>
          </header>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant">
                  <th className="py-2 px-3 text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">Step</th>
                  <th className="py-2 px-3 text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant text-right">Before</th>
                  <th className="py-2 px-3 text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant text-right">Removed</th>
                  <th className="py-2 px-3 text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant text-right">After</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant tabular-nums">
                <tr>
                  <td className="py-2.5 px-3 font-medium">Raw dataset</td>
                  <td className="py-2.5 px-3 text-right">{audit.rawCount.toLocaleString()}</td>
                  <td className="py-2.5 px-3 text-right">—</td>
                  <td className="py-2.5 px-3 text-right">{audit.rawCount.toLocaleString()}</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 font-medium">Empty descriptions &amp; invalid dates removed</td>
                  <td className="py-2.5 px-3 text-right">{audit.rawCount.toLocaleString()}</td>
                  <td className="py-2.5 px-3 text-right text-light-tertiary dark:text-dark-tertiary font-semibold">
                    {audit.emptyDescRemoved + audit.invalidDateRemoved}
                  </td>
                  <td className="py-2.5 px-3 text-right">{audit.afterEmptyCount.toLocaleString()}</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 font-medium">Duplicates removed</td>
                  <td className="py-2.5 px-3 text-right">{audit.afterEmptyCount.toLocaleString()}</td>
                  <td className="py-2.5 px-3 text-right text-light-tertiary dark:text-dark-tertiary font-semibold">
                    {audit.duplicatesRemoved}
                  </td>
                  <td className="py-2.5 px-3 text-right">{audit.cleanCount.toLocaleString()}</td>
                </tr>
                <tr className="bg-light-surface-container-low dark:bg-dark-surface-container font-semibold">
                  <td className="py-2.5 px-3">Final analysis dataset</td>
                  <td className="py-2.5 px-3 text-right">{audit.cleanCount.toLocaleString()}</td>
                  <td className="py-2.5 px-3 text-right">—</td>
                  <td className="py-2.5 px-3 text-right">{audit.cleanCount.toLocaleString()}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </article>

        <article className="lg:col-span-5 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col justify-between gap-4">
          <div className="flex flex-col gap-3">
            <h2 className="text-base font-semibold">Whole-Word Matching Verification</h2>
            <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
              Extraction uses <code className="font-mono">/(?&lt;![A-Za-z0-9+#])alias(?![A-Za-z0-9+#])/i</code> so short tokens never trigger false matches inside longer words.
            </p>
            <div className="flex flex-col gap-2 text-xs">
              {audit.falsePositiveGuards.map((g) => (
                <div
                  key={g.term}
                  className="p-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container flex items-center justify-between"
                >
                  <span>
                    <strong>{g.term}</strong> not matched as <strong>{g.avoidedSkill}</strong>
                  </span>
                  <span className="font-semibold tabular-nums text-light-secondary dark:text-dark-secondary">
                    {g.count} guarded
                  </span>
                </div>
              ))}
              <div className="p-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container flex items-center justify-between">
                <span>Disclosed salary rows (both min &amp; max)</span>
                <span className="font-semibold tabular-nums">
                  {withSalaryCount.toLocaleString()} / {audit.cleanCount.toLocaleString()}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2 pt-3 border-t border-light-outline-variant dark:border-dark-outline-variant">
            <p className="text-xs font-semibold">Reference PDFs &amp; Bundled CSVs</p>
            <div className="flex flex-wrap gap-2 text-xs">
              <a
                href="/assets/aistudio/Job_Market_Trend_Analysis_Base_Paper_0563273d.pdf"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container font-medium hover:opacity-90"
              >
                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                Base Paper PDF
              </a>
              <a
                href="/assets/aistudio/Changes_and_Prompts_38e8a7ba.pdf"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container font-medium hover:opacity-90"
              >
                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                Changes PDF
              </a>
              <a
                href="/data/job_postings_raw.csv"
                download
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant font-medium hover:bg-light-surface-container-low"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                job_postings_raw.csv
              </a>
              <a
                href="/data/skills_dictionary.csv"
                download
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant font-medium hover:bg-light-surface-container-low"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                skills_dictionary.csv
              </a>
            </div>
          </div>
        </article>
      </div>

      {/* Active Skills Dictionary */}
      <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-4">
        <header>
          <h2 className="text-base font-semibold">Active Skills Dictionary ({dataset.skillsDict.length} Skills)</h2>
          <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            Aliases matched case-insensitively with word-boundary checks against cleaned job descriptions.
          </p>
        </header>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant">
                <th className="py-2 px-3 font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">ID</th>
                <th className="py-2 px-3 font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">Skill Name</th>
                <th className="py-2 px-3 font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">Category</th>
                <th className="py-2 px-3 font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">Aliases Matched</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant">
              {dataset.skillsDict.map((s) => (
                <tr key={s.skill_id} className="hover:bg-light-surface-container-low/70 dark:hover:bg-dark-surface-container/60">
                  <td className="py-2 px-3 tabular-nums font-mono">{s.skill_id}</td>
                  <td className="py-2 px-3 font-semibold">{s.skill_name}</td>
                  <td className="py-2 px-3">{s.category}</td>
                  <td className="py-2 px-3 font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {s.aliases.join(' | ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
