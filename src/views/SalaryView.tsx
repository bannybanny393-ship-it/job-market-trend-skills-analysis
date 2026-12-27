import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowUpDown, ShieldCheck } from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { ExportMenu } from '../components/ExportMenu';
import { CleanPosting, TooltipState } from '../types';
import { downloadCsv } from '../utils/exportCsv';

interface SalaryViewProps {
  postings: CleanPosting[];
  onResetFilters: () => void;
  onTooltip: (state: TooltipState) => void;
  onNotify: (msg: string) => void;
}

type SortKey = 'avgLpa' | 'sampleCount' | 'role';

export function SalaryView({
  postings,
  onResetFilters,
  onTooltip,
  onNotify,
}: SalaryViewProps) {
  const [sortBy, setSortBy] = useState<SortKey>('avgLpa');
  const [sortAsc, setSortAsc] = useState(false);

  // SQL Query 4: Average salary midpoint by role ONLY where both min and max exist
  const { withSalaryCount, coveragePct, benchmarks } = useMemo(() => {
    const withSalary = postings.filter((p) => p.has_salary && p.salary_midpoint_lpa !== null);
    const cov = postings.length > 0 ? Number(((withSalary.length / postings.length) * 100).toFixed(1)) : 0;

    const map = new Map<string, { sumLpa: number; count: number; minLpa: number; maxLpa: number }>();
    for (const p of withSalary) {
      const mid = p.salary_midpoint_lpa!;
      const cur = map.get(p.standard_role) ?? { sumLpa: 0, count: 0, minLpa: mid, maxLpa: mid };
      cur.sumLpa += mid;
      cur.count++;
      cur.minLpa = Math.min(cur.minLpa, mid);
      cur.maxLpa = Math.max(cur.maxLpa, mid);
      map.set(p.standard_role, cur);
    }

    const rows = Array.from(map.entries())
      .map(([role, stats]) => ({
        role,
        avgLpa: Number((stats.sumLpa / stats.count).toFixed(1)),
        minLpa: Number(stats.minLpa.toFixed(1)),
        maxLpa: Number(stats.maxLpa.toFixed(1)),
        sampleCount: stats.count,
        isLowSample: stats.count < 30,
      }))
      .sort((a, b) => b.avgLpa - a.avgLpa);

    return {
      withSalaryCount: withSalary.length,
      coveragePct: cov,
      benchmarks: rows,
    };
  }, [postings]);

  const lowSampleRoles = benchmarks.filter((b) => b.isLowSample);

  const sortedRows = useMemo(() => {
    const copy = [...benchmarks];
    copy.sort((a, b) => {
      if (sortBy === 'role') return sortAsc ? a.role.localeCompare(b.role) : b.role.localeCompare(a.role);
      return sortAsc ? a[sortBy] - b[sortBy] : b[sortBy] - a[sortBy];
    });
    return copy;
  }, [benchmarks, sortBy, sortAsc]);

  const maxAxisLpa = useMemo(() => {
    const peak = Math.max(...benchmarks.map((b) => b.avgLpa), 15);
    return Math.ceil(peak / 5) * 5;
  }, [benchmarks]);

  const handleSort = (key: SortKey) => {
    if (sortBy === key) setSortAsc((p) => !p);
    else {
      setSortBy(key);
      setSortAsc(false);
    }
  };

  const handleExportCsv = () => {
    downloadCsv(
      'skillscope-salary-by-role.csv',
      ['Role', 'Avg Salary Midpoint (INR LPA)', 'Disclosed Count (n)', 'Min Midpoint', 'Max Midpoint', 'Sample Warning'],
      sortedRows.map((r) => [
        r.role,
        r.avgLpa,
        r.sampleCount,
        r.minLpa,
        r.maxLpa,
        r.isLowSample ? 'Low sample (n < 30)' : 'Adequate (n >= 30)',
      ])
    );
    onNotify('Downloaded skillscope-salary-by-role.csv');
  };

  if (postings.length === 0 || withSalaryCount === 0) {
    return (
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Salary Benchmarks &amp; Coverage</h1>
          <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            Average salary midpoint computed strictly where both salary_min_inr and salary_max_inr exist.
          </p>
        </div>
        <EmptyState
          title="No disclosed salaries match these filters"
          description="Missing salary values are excluded rather than imputed. Broaden your filters to inspect disclosed compensation."
          onReset={onResetFilters}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Salary Benchmarks &amp; Coverage</h1>
          <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            Average annual midpoint (INR LPA) using only postings with both min and max salary reported (SQL Query 4).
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

      {/* Coverage KPI + Low Sample Warning Banner */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <article className="lg:col-span-4 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Salary Coverage %
            </span>
            <ShieldCheck className="w-5 h-5 text-light-secondary dark:text-dark-secondary" aria-hidden="true" />
          </div>
          <div className="flex items-baseline gap-3 flex-wrap">
            <span className="text-4xl font-bold tabular-nums">{coveragePct}%</span>
            <span className="text-xs tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {withSalaryCount.toLocaleString()} of {postings.length.toLocaleString()} postings
            </span>
          </div>
          <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
            {(100 - coveragePct).toFixed(1)}% blank/missing salaries excluded (never imputed).
          </p>
        </article>

        <aside
          role="alert"
          className="lg:col-span-8 bg-light-tertiary-container text-light-on-tertiary-container dark:bg-dark-tertiary-container dark:text-dark-on-tertiary-container border border-accent-amber rounded-xl p-6 flex items-start gap-4"
        >
          <AlertTriangle className="w-6 h-6 shrink-0 mt-0.5 text-accent-amber dark:text-dark-tertiary" aria-hidden="true" />
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold">
                {lowSampleRoles.length > 0
                  ? 'Low sample size: indicative only (n < 30 postings)'
                  : 'All displayed roles meet the n ≥ 30 threshold'}
              </h2>
            </div>
            <p className="text-sm leading-relaxed">
              {lowSampleRoles.length > 0 ? (
                <>
                  {lowSampleRoles.map((r, i) => (
                    <span key={r.role}>
                      <strong>
                        {r.role} (n = {r.sampleCount})
                      </strong>
                      {i < lowSampleRoles.length - 1 ? ', ' : ''}
                    </span>
                  ))}{' '}
                  {lowSampleRoles.length === 1 ? 'has' : 'have'} fewer than 30 disclosed-salary postings in the current filter. Per the paper&apos;s SQL <code>HAVING COUNT(*) &gt;= 30</code> guideline, treat these bars as indicative only.
                </>
              ) : (
                'Every role shown contains at least 30 postings with disclosed minimum and maximum salary.'
              )}
            </p>
          </div>
        </aside>
      </div>

      {/* Bar Chart */}
      <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-4">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold">Average Salary Midpoint by Role (INR LPA)</h2>
            <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
              Hover bars for exact sample size (n) and midpoint range
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-brand-blue inline-block" />
              n ≥ 30
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-accent-amber inline-block" />
              n &lt; 30 (Low sample)
            </span>
          </div>
        </header>

        <div className="w-full overflow-x-auto">
          <svg viewBox="0 0 820 280" className="w-full min-w-[460px] h-auto" role="img" aria-label="Average salary midpoint by role">
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const y = 224 - t * 196;
              const val = Math.round(maxAxisLpa * t);
              return (
                <g key={t}>
                  <line
                    x1="64"
                    y1={y}
                    x2="788"
                    y2={y}
                    className="stroke-light-outline-variant dark:stroke-dark-outline-variant"
                    strokeOpacity={t === 0 ? 0.9 : 0.45}
                    strokeDasharray={t === 0 ? undefined : '3 3'}
                  />
                  <text
                    x="54"
                    y={y + 4}
                    textAnchor="end"
                    fontSize="11"
                    className="fill-light-on-surface-variant dark:fill-dark-on-surface-variant tabular-nums"
                  >
                    ₹{val}L
                  </text>
                </g>
              );
            })}

            {benchmarks.map((item, idx) => {
              const slotWidth = 700 / Math.max(benchmarks.length, 1);
              const barWidth = Math.min(64, slotWidth * 0.55);
              const cx = 78 + slotWidth * idx + slotWidth / 2;
              const x = cx - barWidth / 2;
              const h = (item.avgLpa / maxAxisLpa) * 196;
              const y = 224 - h;
              const fill = item.isLowSample ? '#D97706' : '#1F4E79';
              return (
                <g key={item.role}>
                  <rect
                    x={x}
                    y={y}
                    width={barWidth}
                    height={h}
                    rx="4"
                    fill={fill}
                    className="cursor-pointer hover:opacity-85 transition-opacity"
                    onMouseMove={(e) =>
                      onTooltip({
                        visible: true,
                        text: `${item.role}: ₹${item.avgLpa} LPA (n = ${item.sampleCount}, range ₹${item.minLpa}L–₹${item.maxLpa}L)${
                          item.isLowSample ? ' · Low sample' : ''
                        }`,
                        x: e.clientX,
                        y: e.clientY,
                      })
                    }
                    onMouseLeave={() => onTooltip({ visible: false, text: '', x: 0, y: 0 })}
                  />
                  <text
                    x={cx}
                    y={y - 8}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="600"
                    className={
                      item.isLowSample
                        ? 'fill-light-tertiary dark:fill-dark-tertiary tabular-nums'
                        : 'fill-light-primary dark:fill-dark-primary tabular-nums'
                    }
                  >
                    ₹{item.avgLpa}L{item.isLowSample ? '*' : ''}
                  </text>
                  <text
                    x={cx}
                    y={244}
                    textAnchor="middle"
                    fontSize="11"
                    className="fill-light-on-surface-variant dark:fill-dark-on-surface-variant"
                  >
                    {item.role}
                    {item.isLowSample ? '*' : ''}
                  </text>
                </g>
              );
            })}
            <text
              x="426"
              y="270"
              textAnchor="middle"
              fontSize="11"
              fontWeight="600"
              className="fill-light-on-surface-variant dark:fill-dark-on-surface-variant"
            >
              Standardized Role (* denotes n &lt; 30 postings)
            </text>
          </svg>
        </div>
      </article>

      {/* Sortable Summary Table */}
      <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-4">
        <header>
          <h2 className="text-base font-semibold">Compensation Summary Table</h2>
        </header>
        <div className="w-full overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant">
                <th className="py-2.5 px-3">
                  <button
                    type="button"
                    onClick={() => handleSort('role')}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant cursor-pointer"
                  >
                    Role <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('avgLpa')}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant cursor-pointer"
                  >
                    Avg Midpoint (LPA) <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('sampleCount')}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant cursor-pointer"
                  >
                    Sample Size (n) <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Min–Max Midpoint
                </th>
                <th className="py-2.5 px-3 text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant">
              {sortedRows.map((row) => (
                <tr key={row.role} className="hover:bg-light-surface-container-low/70 dark:hover:bg-dark-surface-container/60">
                  <td className="py-3 px-3 text-sm font-medium">{row.role}</td>
                  <td className="py-3 px-3 text-right text-sm font-semibold tabular-nums">₹{row.avgLpa.toFixed(1)}L</td>
                  <td className="py-3 px-3 text-right text-sm tabular-nums">{row.sampleCount}</td>
                  <td className="py-3 px-3 text-right text-xs tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    ₹{row.minLpa}L – ₹{row.maxLpa}L
                  </td>
                  <td
                    className={`py-3 px-3 text-xs font-semibold ${
                      row.isLowSample
                        ? 'text-light-tertiary dark:text-dark-tertiary'
                        : 'text-light-secondary dark:text-dark-secondary'
                    }`}
                  >
                    {row.isLowSample ? 'Low sample (indicative only)' : 'Adequate (n ≥ 30)'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </article>
    </div>
  );
}
