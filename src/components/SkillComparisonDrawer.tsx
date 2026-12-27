import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Download,
  Minus,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { CleanPosting, ProcessedDataset, TooltipState } from '../types';
import { downloadCsv } from '../utils/exportCsv';
import {
  computeBothSkillsStats,
  computeSkillComparison,
  SkillComparisonMetrics,
} from '../utils/skillComparison';

interface SkillComparisonDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  dataset: ProcessedDataset;
  postings: CleanPosting[];
  skillAName: string;
  skillBName: string;
  onChangeSkillA: (name: string) => void;
  onChangeSkillB: (name: string) => void;
  onResetFilters: () => void;
  onTooltip: (state: TooltipState) => void;
  onNotify: (msg: string) => void;
}

type TrendMetric = 'pct' | 'count';

function GrowthBadge({ value, unit = 'pp' }: { value: number; unit?: string }) {
  if (value > 0.2) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent-teal dark:text-dark-secondary tabular-nums">
        <TrendingUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        +{value.toFixed(1)} {unit}
      </span>
    );
  }
  if (value < -0.2) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent-amber dark:text-dark-tertiary tabular-nums">
        <TrendingDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        {value.toFixed(1)} {unit}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
      <Minus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      {value > 0 ? `+${value.toFixed(1)}` : value.toFixed(1)} {unit}
    </span>
  );
}

function formatLpa(val: number | null): string {
  if (val === null) return '—';
  return `₹${val.toFixed(1)} LPA`;
}

export function SkillComparisonDrawer({
  isOpen,
  onClose,
  dataset,
  postings,
  skillAName,
  skillBName,
  onChangeSkillA,
  onChangeSkillB,
  onResetFilters,
  onTooltip,
  onNotify,
}: SkillComparisonDrawerProps) {
  const [trendMetric, setTrendMetric] = useState<TrendMetric>('pct');

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onTooltip({ visible: false, text: '', x: 0, y: 0 });
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, onClose, onTooltip]);

  const sortedSkills = useMemo(() => {
    return [...dataset.skillsDict].sort((a, b) => a.skill_name.localeCompare(b.skill_name));
  }, [dataset.skillsDict]);

  const allMonths = useMemo(() => {
    return Array.from(new Set(postings.map((p) => p.posting_month))).sort();
  }, [postings]);

  const skillAEntry = useMemo(() => {
    return (
      dataset.skillsDict.find((s) => s.skill_name === skillAName) ||
      dataset.skillsDict[0] ||
      null
    );
  }, [dataset.skillsDict, skillAName]);

  const skillBEntry = useMemo(() => {
    return (
      dataset.skillsDict.find((s) => s.skill_name === skillBName) ||
      dataset.skillsDict.find((s) => s.skill_name !== skillAEntry?.skill_name) ||
      dataset.skillsDict[0] ||
      null
    );
  }, [dataset.skillsDict, skillBName, skillAEntry]);

  const metricsA = useMemo(() => {
    if (!skillAEntry) return null;
    return computeSkillComparison(skillAEntry, postings, allMonths);
  }, [skillAEntry, postings, allMonths]);

  const metricsB = useMemo(() => {
    if (!skillBEntry) return null;
    return computeSkillComparison(skillBEntry, postings, allMonths);
  }, [skillBEntry, postings, allMonths]);

  const bothStats = useMemo(() => {
    if (!skillAEntry || !skillBEntry || skillAEntry.skill_name === skillBEntry.skill_name) {
      return null;
    }
    return computeBothSkillsStats(skillAEntry.skill_name, skillBEntry.skill_name, postings);
  }, [skillAEntry, skillBEntry, postings]);

  const handleSwap = () => {
    if (!skillAEntry || !skillBEntry) return;
    onChangeSkillA(skillBEntry.skill_name);
    onChangeSkillB(skillAEntry.skill_name);
  };

  // SVG chart coordinate math
  const chartDims = { width: 640, height: 220, padL: 44, padR: 18, padT: 18, padB: 32 };
  const plotW = chartDims.width - chartDims.padL - chartDims.padR;
  const plotH = chartDims.height - chartDims.padT - chartDims.padB;

  const chartScale = useMemo(() => {
    if (!metricsA || !metricsB) return { min: 0, max: 100, ticks: [0, 25, 50, 75, 100] };
    const vals = [
      ...metricsA.monthly.map((m) => (trendMetric === 'pct' ? m.pct : m.count)),
      ...metricsB.monthly.map((m) => (trendMetric === 'pct' ? m.pct : m.count)),
    ];
    if (vals.length === 0) {
      return { min: 0, max: trendMetric === 'pct' ? 100 : 10, ticks: [0, 25, 50, 75, 100] };
    }
    const rawMin = Math.min(...vals);
    const rawMax = Math.max(...vals);
    if (trendMetric === 'pct') {
      const min = Math.max(0, Math.floor((rawMin - 6) / 10) * 10);
      const max = Math.min(100, Math.max(min + 20, Math.ceil((rawMax + 6) / 10) * 10));
      const step = (max - min) / 4;
      return {
        min,
        max,
        ticks: [min, min + step, min + step * 2, min + step * 3, max].map((v) => Math.round(v)),
      };
    } else {
      const min = 0;
      const max = Math.max(10, Math.ceil((rawMax * 1.15) / 10) * 10);
      const step = max / 4;
      return {
        min,
        max,
        ticks: [0, step, step * 2, step * 3, max].map((v) => Math.round(v)),
      };
    }
  }, [metricsA, metricsB, trendMetric]);

  const toX = (idx: number, total: number) => {
    if (total <= 1) return chartDims.padL + plotW / 2;
    return chartDims.padL + (idx / (total - 1)) * plotW;
  };

  const toY = (val: number) => {
    const span = Math.max(chartScale.max - chartScale.min, 1);
    return chartDims.padT + plotH - ((val - chartScale.min) / span) * plotH;
  };

  const polylinePoints = (metrics: SkillComparisonMetrics) => {
    if (metrics.monthly.length < 2) return '';
    return metrics.monthly
      .map((m, idx) => {
        const val = trendMetric === 'pct' ? m.pct : m.count;
        return `${toX(idx, metrics.monthly.length).toFixed(1)},${toY(val).toFixed(1)}`;
      })
      .join(' ');
  };

  // Shared LPA axis scale for salary range bars
  const salaryAxis = useMemo(() => {
    const mins: number[] = [];
    const maxs: number[] = [];
    if (metricsA?.salary.overallMinLpa !== null && metricsA?.salary.overallMinLpa !== undefined) {
      mins.push(metricsA.salary.overallMinLpa);
    }
    if (metricsB?.salary.overallMinLpa !== null && metricsB?.salary.overallMinLpa !== undefined) {
      mins.push(metricsB.salary.overallMinLpa);
    }
    if (metricsA?.salary.overallMaxLpa !== null && metricsA?.salary.overallMaxLpa !== undefined) {
      maxs.push(metricsA.salary.overallMaxLpa);
    }
    if (metricsB?.salary.overallMaxLpa !== null && metricsB?.salary.overallMaxLpa !== undefined) {
      maxs.push(metricsB.salary.overallMaxLpa);
    }
    if (mins.length === 0 || maxs.length === 0) {
      return { min: 0, max: 40, ticks: [0, 10, 20, 30, 40] };
    }
    const min = Math.max(0, Math.floor(Math.min(...mins) / 5) * 5);
    const max = Math.max(min + 10, Math.ceil(Math.max(...maxs) / 5) * 5);
    const step = (max - min) / 4;
    return {
      min,
      max,
      ticks: [min, min + step, min + step * 2, min + step * 3, max].map((v) => Math.round(v)),
    };
  }, [metricsA, metricsB]);

  const lpaToPct = (lpa: number) => {
    const span = Math.max(salaryAxis.max - salaryAxis.min, 1);
    return Math.max(0, Math.min(100, ((lpa - salaryAxis.min) / span) * 100));
  };

  const salaryDelta = useMemo(() => {
    const a = metricsA?.salary.avgMidpointLpa;
    const b = metricsB?.salary.avgMidpointLpa;
    if (a === null || a === undefined || b === null || b === undefined) return null;
    const diff = Number((a - b).toFixed(1));
    return diff;
  }, [metricsA, metricsB]);

  const handleExportComparison = () => {
    if (!metricsA || !metricsB) return;
    const rows: (string | number)[][] = [
      ['Metric', metricsA.skill.skill_name, metricsB.skill.skill_name],
      ['Category', metricsA.skill.category, metricsB.skill.category],
      ['Postings Matched', metricsA.totalMatches, metricsB.totalMatches],
      ['Share of Filtered Postings (%)', metricsA.sharePct, metricsB.sharePct],
      ['First Half Avg Share (%)', metricsA.firstHalfPct, metricsB.firstHalfPct],
      ['Second Half Avg Share (%)', metricsA.secondHalfPct, metricsB.secondHalfPct],
      ['Demand Growth H2 vs H1 (pp)', metricsA.demandGrowthPp, metricsB.demandGrowthPp],
      ['Avg Salary Midpoint (INR LPA)', metricsA.salary.avgMidpointLpa ?? '', metricsB.salary.avgMidpointLpa ?? ''],
      ['Median Salary Midpoint (INR LPA)', metricsA.salary.medianMidpointLpa ?? '', metricsB.salary.medianMidpointLpa ?? ''],
      ['Avg Salary Min (INR LPA)', metricsA.salary.avgMinLpa ?? '', metricsB.salary.avgMinLpa ?? ''],
      ['Avg Salary Max (INR LPA)', metricsA.salary.avgMaxLpa ?? '', metricsB.salary.avgMaxLpa ?? ''],
      ['Disclosed Min Salary (INR LPA)', metricsA.salary.overallMinLpa ?? '', metricsB.salary.overallMinLpa ?? ''],
      ['Disclosed Max Salary (INR LPA)', metricsA.salary.overallMaxLpa ?? '', metricsB.salary.overallMaxLpa ?? ''],
      ['Disclosed Salary Count (n)', metricsA.salary.count, metricsB.salary.count],
      ['Salary Coverage (%)', metricsA.salary.coveragePct, metricsB.salary.coveragePct],
    ];
    for (let i = 0; i < metricsA.monthly.length; i++) {
      const mA = metricsA.monthly[i];
      const mB = metricsB.monthly[i];
      rows.push([`Month ${mA.month} Share (%)`, mA.pct, mB ? mB.pct : '']);
    }
    downloadCsv(
      `skillscope-compare-${metricsA.skill.skill_name.toLowerCase().replace(/\s+/g, '-')}-vs-${metricsB.skill.skill_name.toLowerCase().replace(/\s+/g, '-')}.csv`,
      ['Metric', metricsA.skill.skill_name, metricsB.skill.skill_name],
      rows.slice(1)
    );
    onNotify('Downloaded side-by-side comparison CSV');
  };

  if (!isOpen) return null;

  const renderSalaryRow = (
    metrics: SkillComparisonMetrics,
    accentBarClass: string,
    accentDotClass: string,
    accentTextClass: string
  ) => {
    const s = metrics.salary;
    return (
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${accentDotClass}`} />
            <span className="text-sm font-semibold truncate">{metrics.skill.skill_name}</span>
            {s.count > 0 && s.isLowSample && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-light-tertiary-container text-light-on-tertiary-container dark:bg-dark-tertiary-container dark:text-dark-on-tertiary-container text-[11px] font-semibold">
                <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                Low sample (n={s.count})
              </span>
            )}
          </div>
          <span className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
            {s.count > 0
              ? `Avg ${formatLpa(s.avgMidpointLpa)} · n=${s.count} (${s.coveragePct}%)`
              : 'No disclosed salaries'}
          </span>
        </div>

        {s.count > 0 &&
        s.overallMinLpa !== null &&
        s.overallMaxLpa !== null &&
        s.avgMinLpa !== null &&
        s.avgMaxLpa !== null &&
        s.avgMidpointLpa !== null ? (
          <div
            className="relative h-9 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant"
            onMouseMove={(e) =>
              onTooltip({
                visible: true,
                text: `${metrics.skill.skill_name}: Full range ₹${s.overallMinLpa}–₹${s.overallMaxLpa} LPA | Avg range ₹${s.avgMinLpa}–₹${s.avgMaxLpa} LPA | Avg midpoint ₹${s.avgMidpointLpa} LPA | Median ₹${s.medianMidpointLpa} LPA (n=${s.count})`,
                x: e.clientX,
                y: e.clientY,
              })
            }
            onMouseLeave={() => onTooltip({ visible: false, text: '', x: 0, y: 0 })}
          >
            {/* Full observed whisker line */}
            <div
              className="absolute top-1/2 -translate-y-1/2 h-0.5 bg-light-outline dark:bg-dark-outline opacity-60 rounded-full"
              style={{
                left: `${lpaToPct(s.overallMinLpa)}%`,
                width: `${Math.max(1, lpaToPct(s.overallMaxLpa) - lpaToPct(s.overallMinLpa))}%`,
              }}
            />
            {/* Observed min/max caps */}
            <div
              className="absolute top-1/2 -translate-y-1/2 w-0.5 h-3.5 bg-light-outline dark:bg-dark-outline rounded-full"
              style={{ left: `${lpaToPct(s.overallMinLpa)}%` }}
            />
            <div
              className="absolute top-1/2 -translate-y-1/2 w-0.5 h-3.5 bg-light-outline dark:bg-dark-outline rounded-full"
              style={{ left: `${lpaToPct(s.overallMaxLpa)}%` }}
            />
            {/* Average low-to-high range bar */}
            <div
              className={`absolute top-1/2 -translate-y-1/2 h-4 rounded-sm ${accentBarClass}`}
              style={{
                left: `${lpaToPct(s.avgMinLpa)}%`,
                width: `${Math.max(2, lpaToPct(s.avgMaxLpa) - lpaToPct(s.avgMinLpa))}%`,
              }}
            />
            {/* Avg midpoint marker */}
            <div
              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border-2 border-light-on-surface dark:border-dark-on-surface shadow-xs"
              style={{ left: `${lpaToPct(s.avgMidpointLpa)}%` }}
            />
          </div>
        ) : (
          <div className="h-9 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-dashed border-light-outline-variant dark:border-dark-outline-variant flex items-center px-3 text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
            No postings with both salary_min_inr and salary_max_inr under current filters.
          </div>
        )}

        {s.count > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
            <span>
              Full span: <strong className="text-light-on-surface dark:text-dark-on-surface">{formatLpa(s.overallMinLpa)} – {formatLpa(s.overallMaxLpa)}</strong>
            </span>
            <span>
              Avg range: <strong className={accentTextClass}>{formatLpa(s.avgMinLpa)} – {formatLpa(s.avgMaxLpa)}</strong>
            </span>
            <span>
              Median: <strong className="text-light-on-surface dark:text-dark-on-surface">{formatLpa(s.medianMidpointLpa)}</strong>
            </span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="compare-drawer-title"
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-slate-900/40 dark:bg-black/60 transition-opacity"
        aria-hidden="true"
        onClick={() => {
          onTooltip({ visible: false, text: '', x: 0, y: 0 });
          onClose();
        }}
      />

      {/* Slide-Over Panel */}
      <div className="relative w-full max-w-3xl h-full bg-light-surface dark:bg-dark-surface border-l border-light-outline-variant dark:border-dark-outline-variant shadow-2xl flex flex-col">
        {/* Drawer Header */}
        <header className="px-5 py-4 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 id="compare-drawer-title" className="text-lg font-bold tracking-tight truncate">
              Compare Skills Side-by-Side
            </h2>
            <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums mt-0.5">
              Demand growth &amp; disclosed salary ranges across {postings.length.toLocaleString()} filtered postings
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleSwap}
              aria-label="Swap selected skills"
              title="Swap Skill A and Skill B"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-xs font-medium hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high transition-colors cursor-pointer"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Swap</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onTooltip({ visible: false, text: '', x: 0, y: 0 });
                onClose();
              }}
              aria-label="Close comparison drawer"
              className="w-8 h-8 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-5 flex flex-col gap-5">
          {/* Skill Selectors */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5 p-3 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-blue dark:text-dark-primary">
                <span className="w-2.5 h-2.5 rounded-full bg-brand-blue dark:bg-dark-primary inline-block" />
                Skill A
              </span>
              <select
                aria-label="Select first skill to compare"
                value={skillAEntry?.skill_name ?? ''}
                onChange={(e) => onChangeSkillA(e.target.value)}
                className="w-full rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-sm font-semibold py-2 px-3 focus:outline-none focus:ring-2 focus:ring-light-primary cursor-pointer"
              >
                {sortedSkills.map((s) => (
                  <option key={s.skill_id} value={s.skill_name} disabled={s.skill_name === skillBEntry?.skill_name}>
                    {s.skill_name} ({s.category})
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5 p-3 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent-teal dark:text-dark-secondary">
                <span className="w-2.5 h-2.5 rounded-full bg-accent-teal dark:bg-dark-secondary inline-block" />
                Skill B
              </span>
              <select
                aria-label="Select second skill to compare"
                value={skillBEntry?.skill_name ?? ''}
                onChange={(e) => onChangeSkillB(e.target.value)}
                className="w-full rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-sm font-semibold py-2 px-3 focus:outline-none focus:ring-2 focus:ring-accent-teal cursor-pointer"
              >
                {sortedSkills.map((s) => (
                  <option key={s.skill_id} value={s.skill_name} disabled={s.skill_name === skillAEntry?.skill_name}>
                    {s.skill_name} ({s.category})
                  </option>
                ))}
              </select>
            </label>
          </div>

          {postings.length === 0 || !metricsA || !metricsB ? (
            <div className="p-8 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-center flex flex-col items-center gap-3">
              <p className="text-sm font-semibold">No postings match the active global filters</p>
              <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Broaden your location, role, experience level, or date filters to compare skills.
              </p>
              <button
                type="button"
                onClick={onResetFilters}
                className="px-4 py-2 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-xs font-semibold cursor-pointer"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <>
              {/* Side-by-Side KPI Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {[
                  {
                    m: metricsA,
                    dot: 'bg-brand-blue dark:bg-dark-primary',
                    border: 'border-t-2 border-t-brand-blue dark:border-t-dark-primary',
                  },
                  {
                    m: metricsB,
                    dot: 'bg-accent-teal dark:bg-dark-secondary',
                    border: 'border-t-2 border-t-accent-teal dark:border-t-dark-secondary',
                  },
                ].map(({ m, dot, border }) => (
                  <div
                    key={m.skill.skill_id}
                    className={`rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant ${border} p-4 flex flex-col gap-3`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${dot}`} />
                          <h3 className="text-base font-bold truncate">{m.skill.skill_name}</h3>
                        </div>
                        <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                          {m.skill.category}
                          {m.topRole ? ` · Top role: ${m.topRole.role} (${m.topRole.pct}%)` : ''}
                        </p>
                      </div>
                      <span className="text-lg font-bold tabular-nums shrink-0">{m.sharePct}%</span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-2.5 border-t border-light-outline-variant/60 dark:border-dark-outline-variant">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          H2 vs H1 Growth
                        </span>
                        {m.canComputeTrend ? (
                          <>
                            <GrowthBadge value={m.demandGrowthPp} />
                            <span className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                              {m.firstHalfPct}% → {m.secondHalfPct}%
                            </span>
                          </>
                        ) : (
                          <span className="text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Need ≥ 2 months
                          </span>
                        )}
                      </div>
                      <div className="flex flex-col gap-0.5">
                        <span className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Avg Midpoint Salary
                        </span>
                        <span className="text-sm font-bold tabular-nums">
                          {formatLpa(m.salary.avgMidpointLpa)}
                        </span>
                        <span className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                          n={m.salary.count} ({m.salary.coveragePct}% disclosed)
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Demand Growth Over Time */}
              <section className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-5 flex flex-col gap-4">
                <header className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold">Demand Growth Trend by Month</h3>
                    <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                      Hover over any month to inspect exact shares and posting counts
                    </p>
                  </div>
                  <div
                    role="group"
                    aria-label="Trend metric"
                    className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant"
                  >
                    {(
                      [
                        { id: 'pct', label: 'Share (%)' },
                        { id: 'count', label: 'Postings' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={trendMetric === opt.id}
                        onClick={() => setTrendMetric(opt.id)}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                          trendMetric === opt.id
                            ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary'
                            : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </header>

                {allMonths.length < 2 ? (
                  <div className="py-6 text-center rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    At least 2 months are required to plot demand growth. Broaden the date range filter.
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-center gap-4 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <span className="w-3 h-0.5 bg-brand-blue dark:bg-dark-primary inline-block rounded-full" />
                        {metricsA.skill.skill_name}
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <span className="w-3 h-0.5 bg-accent-teal dark:bg-dark-secondary inline-block rounded-full" />
                        {metricsB.skill.skill_name}
                      </span>
                      <span className="ml-auto text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                        {metricsA.monthly[0].label} – {metricsA.monthly[metricsA.monthly.length - 1].label}
                      </span>
                    </div>

                    <svg
                      viewBox={`0 0 ${chartDims.width} ${chartDims.height}`}
                      className="w-full h-52 select-none"
                      role="img"
                      aria-label={`Monthly demand trend comparing ${metricsA.skill.skill_name} and ${metricsB.skill.skill_name}`}
                    >
                      {/* Gridlines & Y labels */}
                      {chartScale.ticks.map((tick) => {
                        const y = toY(tick);
                        return (
                          <g key={tick}>
                            <line
                              x1={chartDims.padL}
                              x2={chartDims.width - chartDims.padR}
                              y1={y}
                              y2={y}
                              className="stroke-light-outline-variant/60 dark:stroke-dark-outline-variant/70"
                              strokeDasharray="3 3"
                              strokeWidth="1"
                            />
                            <text
                              x={chartDims.padL - 8}
                              y={y + 4}
                              textAnchor="end"
                              className="fill-light-on-surface-variant dark:fill-dark-on-surface-variant text-[10px]"
                            >
                              {trendMetric === 'pct' ? `${tick}%` : tick}
                            </text>
                          </g>
                        );
                      })}

                      {/* Lines */}
                      <polyline
                        fill="none"
                        strokeWidth="2.5"
                        strokeLinejoin="round"
                        strokeLinecap="round"
                        className="stroke-brand-blue dark:stroke-dark-primary"
                        points={polylinePoints(metricsA)}
                      />
                      <polyline
                        fill="none"
                        strokeWidth="2.5"
                        strokeLinejoin="round"
                        strokeLinecap="round"
                        className="stroke-accent-teal dark:stroke-dark-secondary"
                        points={polylinePoints(metricsB)}
                      />

                      {/* Points, X labels, and hover hit columns */}
                      {metricsA.monthly.map((mA, idx) => {
                        const mB = metricsB.monthly[idx];
                        const x = toX(idx, metricsA.monthly.length);
                        const valA = trendMetric === 'pct' ? mA.pct : mA.count;
                        const valB = trendMetric === 'pct' ? mB.pct : mB.count;
                        const colW = Math.max(plotW / Math.max(metricsA.monthly.length - 1, 1), 16);
                        const showLabel =
                          metricsA.monthly.length <= 12 || idx % 2 === 0 || idx === metricsA.monthly.length - 1;
                        return (
                          <g key={mA.month}>
                            <circle
                              cx={x}
                              cy={toY(valA)}
                              r="3.2"
                              className="fill-brand-blue dark:fill-dark-primary stroke-light-surface-container-lowest dark:stroke-dark-surface-container-low"
                              strokeWidth="1.5"
                            />
                            <circle
                              cx={x}
                              cy={toY(valB)}
                              r="3.2"
                              className="fill-accent-teal dark:fill-dark-secondary stroke-light-surface-container-lowest dark:stroke-dark-surface-container-low"
                              strokeWidth="1.5"
                            />
                            {showLabel && (
                              <text
                                x={x}
                                y={chartDims.height - 10}
                                textAnchor="middle"
                                className="fill-light-on-surface-variant dark:fill-dark-on-surface-variant text-[10px]"
                              >
                                {mA.label}
                              </text>
                            )}
                            <rect
                              x={x - colW / 2}
                              y={chartDims.padT}
                              width={colW}
                              height={plotH}
                              fill="transparent"
                              className="cursor-crosshair"
                              onMouseMove={(e) =>
                                onTooltip({
                                  visible: true,
                                  text: `${mA.label} (${mA.totalPostings} postings) — ${metricsA.skill.skill_name}: ${mA.pct}% (${mA.count}) · ${metricsB.skill.skill_name}: ${mB.pct}% (${mB.count})`,
                                  x: e.clientX,
                                  y: e.clientY,
                                })
                              }
                              onMouseLeave={() => onTooltip({ visible: false, text: '', x: 0, y: 0 })}
                            />
                          </g>
                        );
                      })}
                    </svg>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-light-outline-variant/60 dark:border-dark-outline-variant text-xs">
                      {[metricsA, metricsB].map((m) => (
                        <div
                          key={m.skill.skill_id}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container"
                        >
                          <span className="font-medium truncate">{m.skill.skill_name} (first → last mo.)</span>
                          <GrowthBadge value={m.earliestToLatestPp} />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              {/* Salary Range Comparison */}
              <section className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-5 flex flex-col gap-4">
                <header className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold">Disclosed Salary Range Comparison (INR LPA)</h3>
                    <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                      Thick bar shows average min–max range; circle marks average midpoint; whiskers show full observed span.
                    </p>
                  </div>
                  {salaryDelta !== null && (
                    <span className="px-2.5 py-1 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant text-xs font-semibold tabular-nums shrink-0">
                      {salaryDelta === 0
                        ? 'Equal avg midpoint'
                        : salaryDelta > 0
                        ? `${metricsA.skill.skill_name} +₹${salaryDelta.toFixed(1)} LPA`
                        : `${metricsB.skill.skill_name} +₹${Math.abs(salaryDelta).toFixed(1)} LPA`}
                    </span>
                  )}
                </header>

                <div className="flex flex-col gap-5">
                  {renderSalaryRow(
                    metricsA,
                    'bg-brand-blue/85 dark:bg-dark-primary/85',
                    'bg-brand-blue dark:bg-dark-primary',
                    'text-brand-blue dark:text-dark-primary'
                  )}
                  {renderSalaryRow(
                    metricsB,
                    'bg-accent-teal/85 dark:bg-dark-secondary/85',
                    'bg-accent-teal dark:bg-dark-secondary',
                    'text-accent-teal dark:text-dark-secondary'
                  )}

                  {/* Shared Axis */}
                  <div className="flex justify-between pt-2 border-t border-light-outline-variant/60 dark:border-dark-outline-variant text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    {salaryAxis.ticks.map((t) => (
                      <span key={t}>₹{t}L</span>
                    ))}
                  </div>
                </div>

                {/* Combined Both Skills Summary */}
                {bothStats && (
                  <div className="p-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Postings requiring <strong className="text-light-on-surface dark:text-dark-on-surface">both {metricsA.skill.skill_name} &amp; {metricsB.skill.skill_name}</strong>:{' '}
                      <strong className="tabular-nums text-light-on-surface dark:text-dark-on-surface">
                        {bothStats.count} ({bothStats.sharePct}%)
                      </strong>
                    </span>
                    <span className="tabular-nums font-semibold">
                      {bothStats.salaryCount > 0 ? (
                        <span className="inline-flex items-center gap-1.5">
                          Avg {formatLpa(bothStats.avgMidpointLpa)} (n={bothStats.salaryCount})
                          {bothStats.isLowSample && (
                            <AlertTriangle
                              className="w-3.5 h-3.5 text-accent-amber dark:text-dark-tertiary"
                              aria-label="Low sample under 30 postings"
                            />
                          )}
                        </span>
                      ) : (
                        'No disclosed salaries'
                      )}
                    </span>
                  </div>
                )}

                <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Only postings with both <code className="font-mono">salary_min_inr</code> and <code className="font-mono">salary_max_inr</code> are included. Groups below 30 disclosed postings are flagged as low sample.
                </p>
              </section>

              {/* Share by Experience Level */}
              <section className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-5 flex flex-col gap-3.5">
                <header className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold">Skill Share by Experience Level</h3>
                    <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                      Entry (0–2 yrs), Mid (3–5 yrs), and Senior (6+ yrs)
                    </p>
                  </div>
                </header>

                <div className="flex flex-col gap-3.5">
                  {metricsA.byExperience.map((expA, idx) => {
                    const expB = metricsB.byExperience[idx];
                    return (
                      <div key={expA.level} className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold">
                            {expA.level} <span className="font-normal text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">({expA.total} postings)</span>
                          </span>
                          <span className="tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            <strong className="text-brand-blue dark:text-dark-primary">{expA.pct}%</strong>
                            {' vs '}
                            <strong className="text-accent-teal dark:text-dark-secondary">{expB.pct}%</strong>
                          </span>
                        </div>
                        <div className="flex flex-col gap-1">
                          <div className="w-full h-2 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container overflow-hidden">
                            <div
                              className="h-full bg-brand-blue dark:bg-dark-primary rounded-sm transition-all"
                              style={{ width: `${Math.min(100, expA.pct)}%` }}
                            />
                          </div>
                          <div className="w-full h-2 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container overflow-hidden">
                            <div
                              className="h-full bg-accent-teal dark:bg-dark-secondary rounded-sm transition-all"
                              style={{ width: `${Math.min(100, expB.pct)}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </>
          )}
        </div>

        {/* Drawer Footer */}
        <footer className="px-5 py-3.5 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            disabled={!metricsA || !metricsB || postings.length === 0}
            onClick={handleExportComparison}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-xs font-medium hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onTooltip({ visible: false, text: '', x: 0, y: 0 });
              onClose();
            }}
            className="px-4 py-2 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-xs font-semibold hover:opacity-95 transition-opacity cursor-pointer"
          >
            Done
          </button>
        </footer>
      </div>
    </div>
  );
}
