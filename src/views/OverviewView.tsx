import { useMemo } from 'react';
import { Brain, Briefcase, MapPin, Users, Wallet } from 'lucide-react';
import { AskTheDataCard } from '../components/AskTheDataCard';
import { EmptyState } from '../components/EmptyState';
import { ExportMenu } from '../components/ExportMenu';
import { CleanPosting, ProcessedDataset, RouteId, TooltipState } from '../types';
import { downloadCsv } from '../utils/exportCsv';

interface OverviewViewProps {
  dataset: ProcessedDataset;
  postings: CleanPosting[];
  onResetFilters: () => void;
  onNavigate: (route: RouteId) => void;
  onSelectSkill: (skillName: string) => void;
  onTooltip: (state: TooltipState) => void;
  onNotify: (msg: string) => void;
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function OverviewView({
  dataset,
  postings,
  onResetFilters,
  onNavigate,
  onSelectSkill,
  onTooltip,
  onNotify,
}: OverviewViewProps) {
  const kpis = useMemo(() => {
    const total = postings.length;
    const distinctSkills = new Set<string>();
    const roles = new Set<string>();
    const locs = new Set<string>();
    let withSalary = 0;

    for (const p of postings) {
      roles.add(p.standard_role);
      locs.add(p.location);
      if (p.has_salary) withSalary++;
      for (const s of p.skills) distinctSkills.add(s);
    }

    const coveragePct = total > 0 ? Number(((withSalary / total) * 100).toFixed(1)) : 0;
    return {
      total,
      distinctSkills: distinctSkills.size,
      totalDictSkills: dataset.skillsDict.length,
      roles: roles.size,
      locations: locs.size,
      withSalary,
      coveragePct,
    };
  }, [postings, dataset.skillsDict.length]);

  const monthlySeries = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of postings) {
      map.set(p.posting_month, (map.get(p.posting_month) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([ym, count]) => {
        const [y, m] = ym.split('-');
        const label = `${MONTH_NAMES[parseInt(m, 10) - 1] ?? m} ${y.slice(2)}`;
        const shortMonth = MONTH_NAMES[parseInt(m, 10) - 1] ?? m;
        return { ym, label, shortMonth, count };
      });
  }, [postings]);

  const expBreakdown = useMemo(() => {
    const counts = { Entry: 0, Mid: 0, Senior: 0 };
    for (const p of postings) counts[p.experience_level]++;
    const total = postings.length || 1;
    return [
      { level: 'Entry' as const, label: 'Entry (0–2 yrs)', count: counts.Entry, share: Math.round((counts.Entry / total) * 100), color: '#1F4E79', swatch: 'bg-brand-blue' },
      { level: 'Mid' as const, label: 'Mid (3–5 yrs)', count: counts.Mid, share: Math.round((counts.Mid / total) * 100), color: '#0D9488', swatch: 'bg-accent-teal' },
      { level: 'Senior' as const, label: 'Senior (6+ yrs)', count: counts.Senior, share: Math.round((counts.Senior / total) * 100), color: '#D97706', swatch: 'bg-accent-amber' },
    ];
  }, [postings]);

  const topSkills = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of postings) {
      for (const s of p.skills) counts.set(s, (counts.get(s) ?? 0) + 1);
    }
    const denom = postings.length || 1;
    return Array.from(counts.entries())
      .map(([name, count]) => ({
        name,
        count,
        pct: Number(((count / denom) * 100).toFixed(1)),
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [postings]);

  const maxMonthVal = useMemo(() => {
    const highest = Math.max(...monthlySeries.map((m) => m.count), 1);
    return Math.ceil(highest / 40) * 40 || 40;
  }, [monthlySeries]);

  const chartLeft = 56;
  const chartRight = 696;
  const chartTop = 20;
  const chartBottom = 212;
  const chartHeight = chartBottom - chartTop;

  const linePoints = useMemo(() => {
    if (monthlySeries.length === 0) return [];
    const step = monthlySeries.length > 1 ? (chartRight - chartLeft) / (monthlySeries.length - 1) : 0;
    return monthlySeries.map((m, idx) => {
      const x = monthlySeries.length > 1 ? chartLeft + idx * step : (chartLeft + chartRight) / 2;
      const y = chartBottom - (m.count / maxMonthVal) * chartHeight;
      return { ...m, x, y };
    });
  }, [monthlySeries, maxMonthVal, chartHeight]);

  const polylineStr = linePoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const areaStr =
    linePoints.length > 0
      ? `${linePoints[0].x.toFixed(1)},${chartBottom} ${polylineStr} ${linePoints[linePoints.length - 1].x.toFixed(1)},${chartBottom}`
      : '';

  const radius = 70;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  const donutSegments = expBreakdown
    .filter((d) => d.count > 0)
    .map((d) => {
      const len = (d.count / (postings.length || 1)) * circumference;
      const seg = { ...d, len, offset: -offset };
      offset += len;
      return seg;
    });

  const handleExportCsv = () => {
    downloadCsv(
      'skillscope-overview-monthly.csv',
      ['Month', 'Postings'],
      monthlySeries.map((m) => [m.ym, m.count])
    );
    onNotify('Downloaded skillscope-overview-monthly.csv');
  };

  if (postings.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface">
            Market Overview
          </h1>
          <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            Dataset coverage, posting volume per month, experience distribution, and top skills.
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
          <h1 className="text-2xl font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface">
            Market Overview
          </h1>
          <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            Cleaned from {dataset.audit.rawCount.toLocaleString()} raw rows ({dataset.audit.emptyDescRemoved} blank descriptions and {dataset.audit.duplicatesRemoved} duplicates removed).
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

      {/* 5 KPI Cards */}
      <section aria-label="Key Metrics" className="grid grid-cols-2 lg:grid-cols-5 gap-4 items-stretch">
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Total Postings
            </span>
            <Briefcase className="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl lg:text-[28px] font-bold tabular-nums">{kpis.total.toLocaleString()}</span>
            <span className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              After cleaning
            </span>
          </div>
        </article>

        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Distinct Skills
            </span>
            <Brain className="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl lg:text-[28px] font-bold tabular-nums">{kpis.distinctSkills}</span>
            <span className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              of {kpis.totalDictSkills} in dict
            </span>
          </div>
        </article>

        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Roles
            </span>
            <Users className="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl lg:text-[28px] font-bold tabular-nums">{kpis.roles}</span>
            <span className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Standardized
            </span>
          </div>
        </article>

        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Locations
            </span>
            <MapPin className="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl lg:text-[28px] font-bold tabular-nums">{kpis.locations}</span>
            <span className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Cities / Remote
            </span>
          </div>
        </article>

        <article className="col-span-2 lg:col-span-1 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Salary Coverage %
            </span>
            <Wallet className="w-4 h-4 text-light-secondary dark:text-dark-secondary shrink-0" aria-hidden="true" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl lg:text-[28px] font-bold tabular-nums">{kpis.coveragePct}%</span>
            <span className="text-[11px] tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {kpis.withSalary} / {kpis.total}
            </span>
          </div>
        </article>
      </section>

      {/* Postings per Month + Experience Donut */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <article className="lg:col-span-8 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-4">
          <header className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold">Postings per Month</h2>
              <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                Hover points to view exact monthly posting count (SQL Query 5)
              </p>
            </div>
            <span className="inline-flex items-center gap-2 text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <span className="w-2.5 h-2.5 rounded-xs bg-brand-blue dark:bg-dark-primary inline-block" />
              Postings Count
            </span>
          </header>

          <div className="w-full overflow-x-auto">
            <svg viewBox="0 0 720 256" className="w-full min-w-[440px] h-auto" role="img" aria-label="Monthly job postings chart">
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const y = chartBottom - t * chartHeight;
                const val = Math.round(maxMonthVal * t);
                return (
                  <g key={t}>
                    <line
                      x1={chartLeft}
                      y1={y}
                      x2={chartRight}
                      y2={y}
                      className="stroke-light-outline-variant dark:stroke-dark-outline-variant"
                      strokeOpacity={t === 0 ? 0.9 : 0.45}
                      strokeDasharray={t === 0 ? undefined : '3 3'}
                    />
                    <text
                      x={chartLeft - 10}
                      y={y + 4}
                      textAnchor="end"
                      fontSize="11"
                      className="fill-light-on-surface-variant dark:fill-dark-on-surface-variant tabular-nums"
                    >
                      {val}
                    </text>
                  </g>
                );
              })}

              {areaStr && <polygon points={areaStr} className="fill-brand-blue/10 dark:fill-dark-primary/15" />}
              {polylineStr && (
                <polyline
                  fill="none"
                  strokeWidth="2.5"
                  className="stroke-brand-blue dark:stroke-dark-primary"
                  points={polylineStr}
                />
              )}

              {linePoints.map((pt) => (
                <g key={pt.ym}>
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={5}
                    strokeWidth={2}
                    className="fill-brand-blue dark:fill-dark-primary stroke-white dark:stroke-dark-surface-container-low cursor-pointer transition-transform hover:scale-125"
                    style={{ transformOrigin: `${pt.x}px ${pt.y}px` }}
                    onMouseMove={(e) =>
                      onTooltip({
                        visible: true,
                        text: `${pt.label}: ${pt.count} postings`,
                        x: e.clientX,
                        y: e.clientY,
                      })
                    }
                    onMouseLeave={() => onTooltip({ visible: false, text: '', x: 0, y: 0 })}
                  />
                  <text
                    x={pt.x}
                    y={232}
                    textAnchor="middle"
                    fontSize="11"
                    className="fill-light-on-surface-variant dark:fill-dark-on-surface-variant"
                  >
                    {pt.shortMonth}
                  </text>
                </g>
              ))}

              <text
                x={16}
                y={116}
                transform="rotate(-90 16 116)"
                textAnchor="middle"
                fontSize="11"
                fontWeight="600"
                className="fill-light-on-surface-variant dark:fill-dark-on-surface-variant"
              >
                Postings
              </text>
              <text
                x={376}
                y={250}
                textAnchor="middle"
                fontSize="11"
                fontWeight="600"
                className="fill-light-on-surface-variant dark:fill-dark-on-surface-variant"
              >
                Month
              </text>
            </svg>
          </div>
        </article>

        <article className="lg:col-span-4 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col justify-between gap-4">
          <header>
            <h2 className="text-base font-semibold">Experience Level Mix</h2>
            <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
              Derived from years of experience in CSV
            </p>
          </header>

          <div className="flex items-center justify-center py-2">
            <svg viewBox="0 0 200 200" className="w-44 h-44" role="img" aria-label="Experience level distribution">
              <circle
                cx="100"
                cy="100"
                r={radius}
                fill="none"
                strokeWidth="24"
                className="stroke-light-surface-container-high dark:stroke-dark-surface-container-highest"
              />
              {donutSegments.map((seg) => (
                <circle
                  key={seg.level}
                  cx="100"
                  cy="100"
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="24"
                  strokeDasharray={`${seg.len} ${circumference}`}
                  strokeDashoffset={seg.offset}
                  transform="rotate(-90 100 100)"
                  className="cursor-pointer hover:opacity-85 transition-opacity"
                  onMouseMove={(e) =>
                    onTooltip({
                      visible: true,
                      text: `${seg.label}: ${seg.count} postings (${seg.share}%)`,
                      x: e.clientX,
                      y: e.clientY,
                    })
                  }
                  onMouseLeave={() => onTooltip({ visible: false, text: '', x: 0, y: 0 })}
                />
              ))}
              <text
                x="100"
                y="96"
                textAnchor="middle"
                fontSize="22"
                fontWeight="700"
                className="fill-light-on-surface dark:fill-dark-on-surface tabular-nums"
              >
                {postings.length.toLocaleString()}
              </text>
              <text
                x="100"
                y="114"
                textAnchor="middle"
                fontSize="11"
                className="fill-light-on-surface-variant dark:fill-dark-on-surface-variant"
              >
                Postings
              </text>
            </svg>
          </div>

          <ul className="flex flex-col gap-2.5 text-xs">
            {expBreakdown.map((row) => (
              <li key={row.level} className={`flex items-center justify-between ${row.count === 0 ? 'opacity-40' : ''}`}>
                <span className="flex items-center gap-2">
                  <span className={`w-2.5 h-2.5 rounded-xs ${row.swatch}`} />
                  {row.label}
                </span>
                <span className="font-semibold tabular-nums">
                  {row.share}% ({row.count})
                </span>
              </li>
            ))}
          </ul>
        </article>
      </section>

      {/* Top 5 Skills */}
      <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-4">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">Top 5 In-Demand Skills</h2>
            <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
              Share of filtered postings mentioning each skill · Click to inspect in Skill Ranking
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('skill-ranking')}
            className="text-xs font-semibold text-light-primary dark:text-dark-primary hover:underline cursor-pointer"
          >
            View All {dataset.skillsDict.length} Skills →
          </button>
        </header>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {topSkills.map((skill, idx) => (
            <button
              key={skill.name}
              type="button"
              onClick={() => {
                onSelectSkill(skill.name);
                onNavigate('skill-ranking');
              }}
              className="text-left p-4 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high transition-colors flex flex-col gap-2 cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold truncate">
                  {idx + 1}. {skill.name}
                </span>
                <span className="text-xs font-semibold tabular-nums text-light-primary dark:text-dark-primary shrink-0">
                  {skill.pct}%
                </span>
              </div>
              <div className="w-full h-2 rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-highest overflow-hidden">
                <div
                  className="h-full bg-brand-blue dark:bg-dark-primary rounded-sm"
                  style={{ width: `${Math.min(100, skill.pct)}%` }}
                />
              </div>
              <span className="text-xs tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {skill.count} postings
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Ask the Data (Deterministic Lookup) */}
      <AskTheDataCard dataset={dataset} postings={postings} />
    </div>
  );
}
