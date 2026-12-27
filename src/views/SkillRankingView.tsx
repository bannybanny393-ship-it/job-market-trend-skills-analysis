import { useMemo, useState } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { ExportMenu } from '../components/ExportMenu';
import { CleanPosting, ProcessedDataset, TooltipState } from '../types';
import { downloadCsv } from '../utils/exportCsv';

interface SkillRankingViewProps {
  dataset: ProcessedDataset;
  postings: CleanPosting[];
  onResetFilters: () => void;
  selectedSkillName: string;
  onSelectSkill: (name: string) => void;
  onCompareSkill: (skillA: string, skillB?: string) => void;
  onTooltip: (state: TooltipState) => void;
  onNotify: (msg: string) => void;
}

export function SkillRankingView({
  dataset,
  postings,
  onResetFilters,
  selectedSkillName,
  onSelectSkill,
  onCompareSkill,
  onTooltip,
  onNotify,
}: SkillRankingViewProps) {
  const [activeCategory, setActiveCategory] = useState<string>('All');
  const categories = useMemo(() => ['All', ...dataset.allCategories], [dataset.allCategories]);

  // SQL Query 1: Most frequent skills (% of filtered postings)
  const skillStats = useMemo(() => {
    const denom = postings.length || 1;
    const countMap = new Map<string, number>();
    for (const p of postings) {
      for (const s of p.skills) {
        countMap.set(s, (countMap.get(s) ?? 0) + 1);
      }
    }

    return dataset.skillsDict
      .map((entry) => {
        const count = countMap.get(entry.skill_name) ?? 0;
        return {
          ...entry,
          count,
          pct: Number(((count / denom) * 100).toFixed(1)),
        };
      })
      .sort((a, b) => b.count - a.count || a.skill_name.localeCompare(b.skill_name));
  }, [dataset.skillsDict, postings]);

  const visibleSkills = useMemo(() => {
    if (activeCategory === 'All') return skillStats;
    return skillStats.filter((s) => s.category === activeCategory);
  }, [skillStats, activeCategory]);

  const selectedSkill = useMemo(() => {
    return (
      skillStats.find((s) => s.skill_name === selectedSkillName) ||
      visibleSkills[0] ||
      skillStats[0]
    );
  }, [skillStats, visibleSkills, selectedSkillName]);

  // Sparkline by month for selected skill
  const selectedSkillMonthly = useMemo(() => {
    if (!selectedSkill) return [];
    const months = Array.from(new Set(postings.map((p) => p.posting_month))).sort();
    return months.map((m) => {
      const mPosts = postings.filter((p) => p.posting_month === m);
      const hits = mPosts.filter((p) => p.skills.includes(selectedSkill.skill_name)).length;
      return { month: m, pct: mPosts.length > 0 ? Math.round((hits / mPosts.length) * 100) : 0, hits };
    });
  }, [postings, selectedSkill]);

  const sparkPoints = useMemo(() => {
    if (selectedSkillMonthly.length < 2) return '';
    const vals = selectedSkillMonthly.map((m) => m.pct);
    const min = Math.max(0, Math.min(...vals) - 6);
    const max = Math.min(100, Math.max(...vals) + 6);
    const range = Math.max(max - min, 1);
    return selectedSkillMonthly
      .map((m, idx) => {
        const x = 10 + (idx / (selectedSkillMonthly.length - 1)) * 260;
        const y = 62 - ((m.pct - min) / range) * 50;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [selectedSkillMonthly]);

  // Role breakdown for selected skill
  const roleShares = useMemo(() => {
    if (!selectedSkill) return [];
    const roles = Array.from(new Set(postings.map((p) => p.standard_role)));
    return roles
      .map((role) => {
        const rPosts = postings.filter((p) => p.standard_role === role);
        const hits = rPosts.filter((p) => p.skills.includes(selectedSkill.skill_name)).length;
        return {
          role,
          count: hits,
          total: rPosts.length,
          pct: rPosts.length > 0 ? Number(((hits / rPosts.length) * 100).toFixed(1)) : 0,
        };
      })
      .sort((a, b) => b.pct - a.pct);
  }, [postings, selectedSkill]);

  // SQL Query 3: Co-occurring skill pairs (p1.skill_id < p2.skill_id)
  const coOccurrencePairs = useMemo(() => {
    const pairMap = new Map<string, { a: string; b: string; count: number }>();
    const denom = postings.length || 1;
    const focusName = selectedSkill?.skill_name;

    for (const p of postings) {
      const sorted = [...p.skills].sort();
      for (let i = 0; i < sorted.length; i++) {
        for (let j = i + 1; j < sorted.length; j++) {
          const a = sorted[i];
          const b = sorted[j];
          if (focusName && a !== focusName && b !== focusName) continue;
          const key = `${a}||${b}`;
          const existing = pairMap.get(key);
          if (existing) existing.count++;
          else pairMap.set(key, { a, b, count: 1 });
        }
      }
    }

    return Array.from(pairMap.values())
      .map((item) => ({
        label: `${item.a} + ${item.b}`,
        count: item.count,
        pct: Number(((item.count / denom) * 100).toFixed(1)),
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);
  }, [postings, selectedSkill]);

  // Top overall pairs across entire filtered dataset (SQL Query 3)
  const overallTopPairs = useMemo(() => {
    const pairMap = new Map<string, { a: string; b: string; count: number }>();
    const denom = postings.length || 1;
    for (const p of postings) {
      const sorted = [...p.skills].sort();
      for (let i = 0; i < sorted.length; i++) {
        for (let j = i + 1; j < sorted.length; j++) {
          const key = `${sorted[i]}||${sorted[j]}`;
          const existing = pairMap.get(key);
          if (existing) existing.count++;
          else pairMap.set(key, { a: sorted[i], b: sorted[j], count: 1 });
        }
      }
    }
    return Array.from(pairMap.values())
      .map((item) => ({
        label: `${item.a} + ${item.b}`,
        count: item.count,
        pct: Number(((item.count / denom) * 100).toFixed(1)),
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 4);
  }, [postings]);

  const maxAxisPct = useMemo(() => {
    const peak = Math.max(...visibleSkills.map((s) => s.pct), 40);
    return peak > 80 ? 100 : 80;
  }, [visibleSkills]);

  const handleExportCsv = () => {
    downloadCsv(
      'skillscope-skill-ranking.csv',
      ['Skill', 'Category', 'Aliases', 'Postings', 'Share (%)'],
      visibleSkills.map((s) => [s.skill_name, s.category, s.aliases.join(' | '), s.count, s.pct])
    );
    onNotify('Downloaded skillscope-skill-ranking.csv');
  };

  if (postings.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Skill Ranking &amp; Co-Occurrence</h1>
          <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            Top skills detected via case-insensitive whole-word alias matching (SQL Queries 1 &amp; 3).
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
          <h1 className="text-2xl font-bold tracking-tight">Skill Ranking &amp; Co-Occurrence</h1>
          <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            Detected from cleaned descriptions using {dataset.skillsDict.length} dictionary skills (SQL Queries 1 &amp; 3).
          </p>
        </div>
        <div className="flex items-center gap-2 no-print">
          <button
            type="button"
            onClick={() => onCompareSkill(selectedSkill?.skill_name ?? selectedSkillName)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-xs font-semibold hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high transition-colors whitespace-nowrap cursor-pointer"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Compare two skills</span>
          </button>
          <ExportMenu
            onExportCsv={handleExportCsv}
            onExportPdf={() => {
              onNotify('Opening print preview for PDF export...');
              window.print();
            }}
          />
        </div>
      </div>

      {/* Category Filter */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-print" role="group" aria-label="Skill categories">
        <span className="text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant mr-1 shrink-0">
          Category:
        </span>
        {categories.map((cat) => {
          const active = activeCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              aria-pressed={active}
              onClick={() => setActiveCategory(cat)}
              className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary'
                  : 'bg-light-surface-container-lowest text-light-on-surface-variant border border-light-outline-variant dark:bg-dark-surface-container dark:text-dark-on-surface-variant dark:border-dark-outline-variant hover:bg-light-surface-container-low'
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Ranked Bar Chart */}
        <article className="lg:col-span-8 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-4">
          <header className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold">
                {activeCategory === 'All' ? 'All Skills' : activeCategory} by Share of Postings (%)
              </h2>
              <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                Click any skill bar to inspect aliases, trend, role share, and co-occurring pairs
              </p>
            </div>
            <span className="inline-flex items-center gap-2 text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <span className="w-2.5 h-2.5 rounded-xs bg-brand-blue dark:bg-dark-primary inline-block" />
              Share (%)
            </span>
          </header>

          <div className="flex flex-col gap-2">
            {visibleSkills.map((skill) => {
              const isSelected = selectedSkill?.skill_name === skill.skill_name;
              return (
                <button
                  key={skill.skill_id}
                  type="button"
                  onClick={() => onSelectSkill(skill.skill_name)}
                  onMouseMove={(e) =>
                    onTooltip({
                      visible: true,
                      text: `${skill.skill_name} (${skill.category}): ${skill.pct}% · ${skill.count} of ${postings.length} postings`,
                      x: e.clientX,
                      y: e.clientY,
                    })
                  }
                  onMouseLeave={() => onTooltip({ visible: false, text: '', x: 0, y: 0 })}
                  className={`w-full flex items-center gap-3 text-left py-1.5 px-2 rounded-lg transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-light-secondary-container/60 dark:bg-dark-secondary-container/40'
                      : 'hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container'
                  }`}
                >
                  <span
                    className={`w-32 sm:w-36 shrink-0 text-xs sm:text-sm truncate ${
                      isSelected ? 'font-semibold text-light-secondary dark:text-dark-secondary' : 'font-medium'
                    }`}
                  >
                    {skill.skill_name}
                  </span>
                  <div className="flex-1 h-5 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container overflow-hidden">
                    <div
                      className={`h-full rounded-sm transition-colors ${
                        isSelected ? 'bg-accent-teal dark:bg-dark-secondary' : 'bg-brand-blue dark:bg-dark-primary'
                      }`}
                      style={{ width: `${Math.min(100, (skill.pct / maxAxisPct) * 100)}%` }}
                    />
                  </div>
                  <span className="w-12 shrink-0 text-right text-xs sm:text-sm font-medium tabular-nums">
                    {skill.pct}%
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex justify-between pl-36 sm:pl-40 pr-14 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
            <span>0%</span>
            <span>{maxAxisPct * 0.25}%</span>
            <span>{maxAxisPct * 0.5}%</span>
            <span>{maxAxisPct * 0.75}%</span>
            <span>{maxAxisPct}%</span>
          </div>
        </article>

        {/* Selected Skill Detail Panel */}
        {selectedSkill && (
          <aside className="lg:col-span-4 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-5">
            <header className="border-b border-light-outline-variant dark:border-dark-outline-variant pb-4 flex flex-col gap-3">
              <div>
                <p className="text-xs font-semibold text-light-secondary dark:text-dark-secondary">
                  Selected Skill
                </p>
                <h2 className="text-xl font-bold mt-0.5">{selectedSkill.skill_name}</h2>
                <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1 tabular-nums">
                  {selectedSkill.category} · {selectedSkill.pct}% ({selectedSkill.count} postings)
                </p>
                <p className="text-[11px] font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant mt-2 break-words">
                  Aliases: {selectedSkill.aliases.join(' | ')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onCompareSkill(selectedSkill.skill_name)}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-xs font-semibold hover:opacity-95 transition-opacity cursor-pointer no-print"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Compare {selectedSkill.skill_name} side-by-side</span>
              </button>
            </header>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold">Monthly Share Trend</span>
                <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">% of postings</span>
              </div>
              <svg
                viewBox="0 0 280 72"
                className="w-full h-20 bg-light-surface-container-low dark:bg-dark-surface-container rounded-lg p-2"
                role="img"
                aria-label={`Monthly trend sparkline for ${selectedSkill.skill_name}`}
              >
                {sparkPoints && (
                  <polyline
                    fill="none"
                    strokeWidth="2.5"
                    className="stroke-accent-teal dark:stroke-dark-secondary"
                    points={sparkPoints}
                  />
                )}
              </svg>
            </div>

            <div className="flex flex-col gap-3">
              <h3 className="text-xs font-semibold">Share by Role (%)</h3>
              <div className="flex flex-col gap-2.5">
                {roleShares.map((r) => (
                  <div key={r.role} className="flex flex-col gap-1">
                    <div className="flex justify-between text-xs">
                      <span>{r.role}</span>
                      <span className="tabular-nums font-semibold">
                        {r.pct}% ({r.count})
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-highest overflow-hidden">
                      <div
                        className="h-full bg-accent-teal dark:bg-dark-secondary rounded-sm"
                        style={{ width: `${r.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* Co-Occurring Pairs */}
      <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-4">
        <header>
          <h2 className="text-base font-semibold">
            Skills That Appear Together (Paired with {selectedSkill?.skill_name ?? 'All'})
          </h2>
          <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            Computed directly from co-occurring posting–skill pairs (SQL Query 3).
          </p>
        </header>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {coOccurrencePairs.map((pair) => {
            const [pairA, pairB] = pair.label.split(' + ');
            return (
              <button
                key={pair.label}
                type="button"
                onClick={() => onCompareSkill(pairA, pairB)}
                className="p-4 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary text-left flex flex-col gap-1 transition-colors cursor-pointer"
                title={`Compare ${pairA} and ${pairB}`}
              >
                <div className="flex items-center justify-between gap-2 w-full">
                  <span className="text-sm font-semibold truncate">{pair.label}</span>
                  <span className="text-xs font-semibold tabular-nums text-light-primary dark:text-dark-secondary shrink-0">
                    {pair.pct}%
                  </span>
                </div>
                <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {pair.count} postings together · Compare →
                </p>
              </button>
            );
          })}
        </div>

        <div className="pt-3 border-t border-light-outline-variant/60 dark:border-dark-outline-variant">
          <p className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant mb-2">
            Top overall pairs in current filter:
          </p>
          <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs">
            {overallTopPairs.map((p) => (
              <span key={p.label} className="tabular-nums">
                <strong>{p.label}</strong> · {p.pct}% ({p.count})
              </span>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
