import { useMemo, useState } from 'react';
import { AlertTriangle, Minus, TrendingDown, TrendingUp } from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { ExportMenu } from '../components/ExportMenu';
import { CleanPosting, ProcessedDataset, TooltipState } from '../types';
import { computeSkillTrends, TrendLabel } from '../utils/advancedAnalytics';
import { downloadCsv } from '../utils/exportCsv';

interface SkillTrendsViewProps {
  dataset: ProcessedDataset;
  postings: CleanPosting[];
  onResetFilters: () => void;
  onTooltip: (state: TooltipState) => void;
  onNotify: (msg: string) => void;
}

const LINE_COLORS = ['#1F4E79', '#0D9488', '#D97706', '#6D28D9', '#DC2626'];

function TrendBadge({ label }: { label: TrendLabel }) {
  if (label === 'Emerging') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container text-xs font-semibold">
        <TrendingUp className="w-3 h-3" aria-hidden="true" />
        Emerging
      </span>
    );
  }
  if (label === 'Declining') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-light-tertiary-container text-light-on-tertiary-container dark:bg-dark-tertiary-container dark:text-dark-on-tertiary-container text-xs font-semibold">
        <TrendingDown className="w-3 h-3" aria-hidden="true" />
        Declining
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-light-surface-container text-light-on-surface-variant dark:bg-dark-surface-container dark:text-dark-on-surface-variant text-xs font-medium">
      <Minus className="w-3 h-3" aria-hidden="true" />
      Stable
    </span>
  );
}

export function SkillTrendsView({
  dataset,
  postings,
  onResetFilters,
  onTooltip,
  onNotify,
}: SkillTrendsViewProps) {
  const trends = useMemo(
    () => computeSkillTrends(postings, dataset.skillsDict),
    [postings, dataset.skillsDict]
  );

  const [selectedSkills, setSelectedSkills] = useState<string[]>(() =>
    dataset.skillsDict.slice(0, 3).map((s) => s.skill_name)
  );

  const activeSkills = useMemo(() => {
    const valid = new Set(dataset.skillsDict.map((s) => s.skill_name));
    const filtered = selectedSkills.filter((s) => valid.has(s));
    return filtered.length > 0 ? filtered : dataset.skillsDict.slice(0, 3).map((s) => s.skill_name);
  }, [selectedSkills, dataset.skillsDict]);

  const toggleSkill = (name: string) => {
    setSelectedSkills((prev) => {
      if (prev.includes(name)) {
        if (prev.length === 1) return prev; // keep at least 1 selected
        return prev.filter((s) => s !== name);
      }
      if (prev.length >= 5) {
        onNotify('Select up to 5 skills at a time for readability.');
        return prev;
      }
      return [...prev, name];
    });
  };

  const chartRows = useMemo(
    () =>
      activeSkills
        .map((name) => trends.rows.find((r) => r.skillName === name))
        .filter((r): r is NonNullable<typeof r> => Boolean(r)),
    [activeSkills, trends.rows]
  );

  const dims = { w: 760, h: 270, padL: 52, padR: 22, padT: 20, padB: 38 };
  const plotW = dims.w - dims.padL - dims.padR;
  const plotH = dims.h - dims.padT - dims.padB;

  const yScale = useMemo(() => {
    const vals = chartRows.flatMap((r) => r.monthly.map((m) => m.pct));
    if (vals.length === 0) return { min: 0, max: 100, ticks: [0, 25, 50, 75, 100] };
    const min = Math.max(0, Math.floor((Math.min(...vals) - 5) / 10) * 10);
    const max = Math.min(100, Math.max(min + 20, Math.ceil((Math.max(...vals) + 5) / 10) * 10));
    const step = (max - min) / 4;
    return {
      min,
      max,
      ticks: [min, min + step, min + step * 2, min + step * 3, max].map((v) => Math.round(v)),
    };
  }, [chartRows]);

  const toX = (idx: number, total: number) =>
    total <= 1 ? dims.padL + plotW / 2 : dims.padL + (idx / (total - 1)) * plotW;

  const toY = (val: number) => {
    const span = Math.max(yScale.max - yScale.min, 1);
    return dims.padT + plotH - ((val - yScale.min) / span) * plotH;
  };

  const handleExportCsv = () => {
    downloadCsv(
      'skillscope-skill-trends.csv',
      ['Skill', 'Category', 'First 3 Mo Avg (%)', 'Last 3 Mo Avg (%)', 'Slope (pp/mo)', 't-statistic', 'Trend Label'],
      trends.rows.map((r) => [
        r.skillName,
        r.category,
        r.first3AvgPct,
        r.last3AvgPct,
        r.slopePpPerMonth,
        r.tStat,
        r.label,
      ])
    );
    onNotify('Downloaded skillscope-skill-trends.csv');
  };

  if (postings.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Skill Trends</h1>
          <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            Track monthly skill demand share and detect statistically significant emerging or declining skills.
          </p>
        </div>
        <EmptyState onReset={onResetFilters} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Skill Trends</h1>
          <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            Monthly share of postings across {trends.months.length} month{trends.months.length === 1 ? '' : 's'}. OLS slope labeled Emerging or Declining only when p &lt; 0.05.
          </p>
        </div>
        <ExportMenu
          onExportCsv={handleExportCsv}
          onExportPdf={() => {
            onNotify('Opening print preview for PDF export...');
            window.print();
          }}
        />
      </div>

      {!trends.enoughMonths && (
        <aside
          role="alert"
          className="bg-light-tertiary-container text-light-on-tertiary-container dark:bg-dark-tertiary-container dark:text-dark-on-tertiary-container border border-accent-amber rounded-xl p-4 flex items-center gap-3"
        >
          <AlertTriangle className="w-5 h-5 shrink-0 text-accent-amber dark:text-dark-tertiary" aria-hidden="true" />
          <div className="text-sm">
            <strong>Not enough months to judge trends.</strong> The current filter spans only{' '}
            {trends.months.length} month{trends.months.length === 1 ? '' : 's'}. Select at least 6 months of postings to evaluate Emerging vs. Declining significance.
          </div>
        </aside>
      )}

      {/* Skill Selector (up to 5) + Multi-line Chart */}
      <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-4">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">Monthly Skill Share (%)</h2>
            <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
              Select up to 5 skills to compare ({activeSkills.length}/5 selected)
            </p>
          </div>
        </header>

        <div className="flex flex-wrap gap-2 no-print" role="group" aria-label="Select up to 5 skills">
          {dataset.skillsDict.map((s) => {
            const selIdx = activeSkills.indexOf(s.skill_name);
            const active = selIdx >= 0;
            const color = active ? LINE_COLORS[selIdx % LINE_COLORS.length] : undefined;
            return (
              <button
                key={s.skill_id}
                type="button"
                aria-pressed={active}
                onClick={() => toggleSkill(s.skill_name)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  active
                    ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border-light-outline dark:border-dark-outline font-semibold'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container/60 text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant/60 dark:border-dark-outline-variant hover:border-light-outline'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: color ?? '#94A3B8' }}
                />
                {s.skill_name}
              </button>
            );
          })}
        </div>

        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${dims.w} ${dims.h}`}
            className="w-full min-w-[500px] h-auto"
            role="img"
            aria-label="Monthly skill trend lines"
          >
            {yScale.ticks.map((tick) => {
              const y = toY(tick);
              return (
                <g key={tick}>
                  <line
                    x1={dims.padL}
                    x2={dims.w - dims.padR}
                    y1={y}
                    y2={y}
                    strokeDasharray="3 3"
                    className="stroke-light-outline-variant/70 dark:stroke-dark-outline-variant"
                  />
                  <text
                    x={dims.padL - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="11"
                    className="fill-light-on-surface-variant dark:fill-dark-on-surface-variant tabular-nums"
                  >
                    {tick}%
                  </text>
                </g>
              );
            })}

            {chartRows.map((row, sIdx) => {
              const color = LINE_COLORS[sIdx % LINE_COLORS.length];
              const pts = row.monthly
                .map((m, idx) => `${toX(idx, row.monthly.length).toFixed(1)},${toY(m.pct).toFixed(1)}`)
                .join(' ');
              return (
                <g key={row.skillId}>
                  {row.monthly.length >= 2 && (
                    <polyline
                      fill="none"
                      stroke={color}
                      strokeWidth="2.5"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      points={pts}
                    />
                  )}
                  {row.monthly.map((m, idx) => (
                    <circle
                      key={m.month}
                      cx={toX(idx, row.monthly.length)}
                      cy={toY(m.pct)}
                      r="3.5"
                      fill={color}
                      strokeWidth="1.5"
                      className="stroke-white dark:stroke-dark-surface-container-low cursor-pointer"
                      onMouseMove={(e) =>
                        onTooltip({
                          visible: true,
                          text: `${row.skillName} — ${m.label}: ${m.pct}% (${m.count} of ${m.total} postings)`,
                          x: e.clientX,
                          y: e.clientY,
                        })
                      }
                      onMouseLeave={() => onTooltip({ visible: false, text: '', x: 0, y: 0 })}
                    />
                  ))}
                </g>
              );
            })}

            {trends.months.map((m, idx) => {
              const show = trends.months.length <= 12 || idx % 2 === 0 || idx === trends.months.length - 1;
              if (!show) return null;
              return (
                <text
                  key={m.month}
                  x={toX(idx, trends.months.length)}
                  y={dims.h - 12}
                  textAnchor="middle"
                  fontSize="11"
                  className="fill-light-on-surface-variant dark:fill-dark-on-surface-variant"
                >
                  {m.label}
                </text>
              );
            })}
          </svg>
        </div>
      </section>

      {/* Trend Significance Table */}
      <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-4">
        <header>
          <h2 className="text-base font-semibold">Emerging &amp; Declining Skills Table</h2>
          <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            Two-tailed linear regression slope test at α = 0.05 (|t| ≥ t_crit for df = months − 2). Short periods or noisy moves default to Stable.
          </p>
        </header>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant">
                <th className="py-2.5 px-3 text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">Skill</th>
                <th className="py-2.5 px-3 text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant text-right">Avg First 3 Months</th>
                <th className="py-2.5 px-3 text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant text-right">Avg Last 3 Months</th>
                <th className="py-2.5 px-3 text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant text-right">Slope (pp / month)</th>
                <th className="py-2.5 px-3 text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant text-right">t-stat</th>
                <th className="py-2.5 px-3 text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant tabular-nums">
              {trends.rows.map((row) => (
                <tr
                  key={row.skillId}
                  className="hover:bg-light-surface-container-low/70 dark:hover:bg-dark-surface-container/60"
                >
                  <td className="py-2.5 px-3 font-medium">
                    <div>{row.skillName}</div>
                    <div className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant font-normal">
                      {row.category}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-right">{row.first3AvgPct.toFixed(1)}%</td>
                  <td className="py-2.5 px-3 text-right">{row.last3AvgPct.toFixed(1)}%</td>
                  <td className="py-2.5 px-3 text-right font-semibold">
                    {trends.enoughMonths
                      ? `${row.slopePpPerMonth > 0 ? '+' : ''}${row.slopePpPerMonth.toFixed(2)}`
                      : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {trends.enoughMonths ? row.tStat.toFixed(2) : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <TrendBadge label={row.label} />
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
