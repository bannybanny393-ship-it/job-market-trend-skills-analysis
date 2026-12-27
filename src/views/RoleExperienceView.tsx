import { useMemo, useState } from 'react';
import { GraduationCap } from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { ExportMenu } from '../components/ExportMenu';
import { CleanPosting, ExperienceLevel, ProcessedDataset, TooltipState } from '../types';
import { downloadCsv } from '../utils/exportCsv';

interface RoleExperienceViewProps {
  dataset: ProcessedDataset;
  postings: CleanPosting[];
  onResetFilters: () => void;
  onTooltip: (state: TooltipState) => void;
  onNotify: (msg: string) => void;
}

export function RoleExperienceView({
  postings,
  onResetFilters,
  onTooltip,
  onNotify,
}: RoleExperienceViewProps) {
  const [selectedRole, setSelectedRole] = useState<string>('');
  const [roadmapLevel, setRoadmapLevel] = useState<ExperienceLevel>('Entry');

  // Role x Level Matrix
  const matrixRows = useMemo(() => {
    const map = new Map<string, { Entry: number; Mid: number; Senior: number; total: number }>();
    for (const p of postings) {
      const entry = map.get(p.standard_role) ?? { Entry: 0, Mid: 0, Senior: 0, total: 0 };
      entry[p.experience_level]++;
      entry.total++;
      map.set(p.standard_role, entry);
    }
    return Array.from(map.entries())
      .map(([role, counts]) => ({ role, ...counts }))
      .sort((a, b) => b.total - a.total);
  }, [postings]);

  const activeRole = useMemo(() => {
    if (selectedRole && matrixRows.some((r) => r.role === selectedRole)) return selectedRole;
    return matrixRows[0]?.role ?? '';
  }, [matrixRows, selectedRole]);

  const maxCellVal = useMemo(() => {
    const all = matrixRows.flatMap((r) => [r.Entry, r.Mid, r.Senior]);
    return Math.max(...all, 1);
  }, [matrixRows]);

  const cellClass = (val: number) => {
    if (val === 0) {
      return 'bg-light-surface-container-low/50 text-light-on-surface-variant/50 dark:bg-dark-surface-container/40 dark:text-dark-on-surface-variant/40';
    }
    const ratio = val / maxCellVal;
    if (ratio >= 0.7) {
      return 'bg-brand-blue text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary';
    }
    if (ratio >= 0.35) {
      return 'bg-light-primary-container text-light-on-primary-container dark:bg-dark-primary-container dark:text-dark-on-primary-container';
    }
    return 'bg-light-surface-container text-light-on-surface dark:bg-dark-surface-container-high dark:text-dark-on-surface';
  };

  // "What to learn first" for activeRole + roadmapLevel
  const roadmapSkills = useMemo(() => {
    const subset = postings.filter(
      (p) => p.standard_role === activeRole && p.experience_level === roadmapLevel
    );
    const pool = subset.length > 0 ? subset : postings.filter((p) => p.standard_role === activeRole);
    const counts = new Map<string, number>();
    for (const p of pool) {
      for (const s of p.skills) counts.set(s, (counts.get(s) ?? 0) + 1);
    }
    const denom = pool.length || 1;
    return {
      isFallbackToAllLevels: subset.length === 0,
      sampleCount: pool.length,
      items: Array.from(counts.entries())
        .map(([name, count]) => ({
          name,
          count,
          pct: Number(((count / denom) * 100).toFixed(1)),
        }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5),
    };
  }, [postings, activeRole, roadmapLevel]);

  // Skill share (%) by experience level for top 6 skills of activeRole (SQL Query 2)
  const levelSkillShares = useMemo(() => {
    const rolePosts = postings.filter((p) => p.standard_role === activeRole);
    const skillCounts = new Map<string, number>();
    for (const p of rolePosts) {
      for (const s of p.skills) skillCounts.set(s, (skillCounts.get(s) ?? 0) + 1);
    }
    const top6 = Array.from(skillCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name]) => name);

    const byLevel: Record<ExperienceLevel, CleanPosting[]> = {
      Entry: rolePosts.filter((p) => p.experience_level === 'Entry'),
      Mid: rolePosts.filter((p) => p.experience_level === 'Mid'),
      Senior: rolePosts.filter((p) => p.experience_level === 'Senior'),
    };

    return top6.map((skill) => ({
      skill,
      Entry:
        byLevel.Entry.length > 0
          ? Number(((byLevel.Entry.filter((p) => p.skills.includes(skill)).length / byLevel.Entry.length) * 100).toFixed(1))
          : 0,
      Mid:
        byLevel.Mid.length > 0
          ? Number(((byLevel.Mid.filter((p) => p.skills.includes(skill)).length / byLevel.Mid.length) * 100).toFixed(1))
          : 0,
      Senior:
        byLevel.Senior.length > 0
          ? Number(((byLevel.Senior.filter((p) => p.skills.includes(skill)).length / byLevel.Senior.length) * 100).toFixed(1))
          : 0,
    }));
  }, [postings, activeRole]);

  const handleExportCsv = () => {
    downloadCsv(
      'skillscope-role-experience.csv',
      ['Role', 'Entry (0-2y)', 'Mid (3-5y)', 'Senior (6+y)', 'Total'],
      matrixRows.map((r) => [r.role, r.Entry, r.Mid, r.Senior, r.total])
    );
    onNotify('Downloaded skillscope-role-experience.csv');
  };

  if (postings.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Role &amp; Experience Analysis</h1>
          <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            Compare Entry (0–2 yrs), Mid (3–5 yrs), and Senior (6+ yrs) demand by role.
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
          <h1 className="text-2xl font-bold tracking-tight">Role &amp; Experience Analysis</h1>
          <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            Derived thresholds: Entry (0–2 yrs), Mid (3–5 yrs), Senior (6+ yrs) · SQL Query 2.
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Matrix Heatmap Table */}
        <article className="lg:col-span-7 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-4">
          <header>
            <h2 className="text-base font-semibold">Posting Count Matrix (Role × Level)</h2>
            <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
              Click any role row to update &ldquo;What to learn first&rdquo; and the grouped bar chart
            </p>
          </header>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant">
                  <th className="py-2.5 px-3 text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Role
                  </th>
                  <th className="py-2.5 px-2 text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant text-center">
                    Entry (0–2y)
                  </th>
                  <th className="py-2.5 px-2 text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant text-center">
                    Mid (3–5y)
                  </th>
                  <th className="py-2.5 px-2 text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant text-center">
                    Senior (6+y)
                  </th>
                  <th className="py-2.5 px-3 text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant text-right">
                    Total
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant">
                {matrixRows.map((row) => {
                  const selected = activeRole === row.role;
                  return (
                    <tr
                      key={row.role}
                      onClick={() => setSelectedRole(row.role)}
                      className={`cursor-pointer transition-colors ${
                        selected
                          ? 'bg-light-surface-container-low dark:bg-dark-surface-container'
                          : 'hover:bg-light-surface-container-low/70 dark:hover:bg-dark-surface-container/60'
                      }`}
                    >
                      <td
                        className={`py-2.5 px-3 text-sm whitespace-nowrap ${
                          selected ? 'font-semibold text-light-primary dark:text-dark-primary' : 'font-medium'
                        }`}
                      >
                        {row.role}
                      </td>
                      <td className="py-2 px-1.5 text-center">
                        <span className={`inline-block w-full min-w-[44px] py-1.5 rounded-sm text-xs font-semibold tabular-nums ${cellClass(row.Entry)}`}>
                          {row.Entry}
                        </span>
                      </td>
                      <td className="py-2 px-1.5 text-center">
                        <span className={`inline-block w-full min-w-[44px] py-1.5 rounded-sm text-xs font-semibold tabular-nums ${cellClass(row.Mid)}`}>
                          {row.Mid}
                        </span>
                      </td>
                      <td className="py-2 px-1.5 text-center">
                        <span className={`inline-block w-full min-w-[44px] py-1.5 rounded-sm text-xs font-semibold tabular-nums ${cellClass(row.Senior)}`}>
                          {row.Senior}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right text-sm font-semibold tabular-nums">{row.total}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </article>

        {/* What to learn first */}
        <article className="lg:col-span-5 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col justify-between gap-4">
          <header className="flex flex-col gap-3 border-b border-light-outline-variant dark:border-dark-outline-variant pb-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-light-secondary dark:text-dark-secondary">
                  Student Roadmap
                </p>
                <h2 className="text-xl font-bold mt-0.5">What to learn first</h2>
                <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 tabular-nums">
                  {activeRole} · {roadmapLevel} ({roadmapSkills.sampleCount} postings
                  {roadmapSkills.isFallbackToAllLevels ? ', all levels fallback' : ''})
                </p>
              </div>
              <GraduationCap className="w-6 h-6 text-light-secondary dark:text-dark-secondary shrink-0" aria-hidden="true" />
            </div>

            <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container self-start">
              {(['Entry', 'Mid', 'Senior'] as ExperienceLevel[]).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setRoadmapLevel(lvl)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    roadmapLevel === lvl
                      ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </header>

          <ol className="flex flex-col gap-2.5">
            {roadmapSkills.items.map((skill, idx) => (
              <li
                key={skill.name}
                className="flex items-center justify-between p-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-6 h-6 rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary flex items-center justify-center text-xs font-semibold shrink-0 tabular-nums">
                    {idx + 1}
                  </span>
                  <span className="text-sm font-medium truncate">{skill.name}</span>
                </div>
                <span className="text-xs font-semibold tabular-nums text-light-secondary dark:text-dark-secondary shrink-0">
                  {skill.pct}%
                </span>
              </li>
            ))}
          </ol>
        </article>
      </div>

      {/* Grouped Bar Chart: Skill Share % by Experience Level */}
      <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-4">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold">
              Skill Share (%) by Experience Level — {activeRole}
            </h2>
            <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
              Percent of postings inside each experience level requesting the skill (hover bars for exact %)
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-medium">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-brand-blue inline-block" />
              Entry (0–2y)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-accent-teal inline-block" />
              Mid (3–5y)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-accent-amber inline-block" />
              Senior (6+y)
            </span>
          </div>
        </header>

        <div className="w-full overflow-x-auto">
          <svg
            viewBox="0 0 860 235"
            className="w-full min-w-[560px] h-auto"
            role="img"
            aria-label={`Grouped bar chart of skill share by experience level for ${activeRole}`}
          >
            {[0, 25, 50, 75, 100].map((val) => {
              const y = 186 - (val / 100) * 162;
              return (
                <g key={val}>
                  <line
                    x1="56"
                    y1={y}
                    x2="830"
                    y2={y}
                    className="stroke-light-outline-variant dark:stroke-dark-outline-variant"
                    strokeOpacity={val === 0 ? 0.9 : 0.45}
                    strokeDasharray={val === 0 ? undefined : '3 3'}
                  />
                  <text
                    x="48"
                    y={y + 4}
                    textAnchor="end"
                    fontSize="11"
                    className="fill-light-on-surface-variant dark:fill-dark-on-surface-variant tabular-nums"
                  >
                    {val}%
                  </text>
                </g>
              );
            })}

            {levelSkillShares.map((item, idx) => {
              const groupX = 82 + idx * 124;
              const bars: { key: ExperienceLevel; val: number; color: string; offset: number }[] = [
                { key: 'Entry', val: item.Entry, color: '#1F4E79', offset: 0 },
                { key: 'Mid', val: item.Mid, color: '#0D9488', offset: 24 },
                { key: 'Senior', val: item.Senior, color: '#D97706', offset: 48 },
              ];
              return (
                <g key={item.skill}>
                  {bars.map((b) => {
                    const h = (b.val / 100) * 162;
                    return (
                      <rect
                        key={b.key}
                        x={groupX + b.offset}
                        y={186 - h}
                        width={20}
                        height={Math.max(h, b.val > 0 ? 2 : 0)}
                        rx="3"
                        fill={b.color}
                        className="cursor-pointer hover:opacity-85 transition-opacity"
                        onMouseMove={(e) =>
                          onTooltip({
                            visible: true,
                            text: `${item.skill} · ${b.key}: ${b.val}%`,
                            x: e.clientX,
                            y: e.clientY,
                          })
                        }
                        onMouseLeave={() => onTooltip({ visible: false, text: '', x: 0, y: 0 })}
                      />
                    );
                  })}
                  <text
                    x={groupX + 34}
                    y={208}
                    textAnchor="middle"
                    fontSize="11"
                    className="fill-light-on-surface dark:fill-dark-on-surface font-medium"
                  >
                    {item.skill.length > 14 ? `${item.skill.slice(0, 12)}…` : item.skill}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </article>
    </div>
  );
}
