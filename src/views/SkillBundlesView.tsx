import { useMemo, useState } from 'react';
import { ArrowLeftRight, Layers } from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { ExportMenu } from '../components/ExportMenu';
import { CleanPosting, ProcessedDataset, TooltipState } from '../types';
import { computeSkillBundles, SkillPairRow } from '../utils/advancedAnalytics';
import { downloadCsv } from '../utils/exportCsv';

interface SkillBundlesViewProps {
  dataset: ProcessedDataset;
  postings: CleanPosting[];
  onResetFilters: () => void;
  onComparePair: (skillA: string, skillB: string) => void;
  onTooltip: (state: TooltipState) => void;
  onNotify: (msg: string) => void;
}

export function SkillBundlesView({
  dataset,
  postings,
  onResetFilters,
  onComparePair,
  onTooltip,
  onNotify,
}: SkillBundlesViewProps) {
  const bundles = useMemo(
    () => computeSkillBundles(postings, dataset.skillsDict),
    [postings, dataset.skillsDict]
  );

  const [rankMode, setRankMode] = useState<'count' | 'lift'>('count');
  const [selectedPairKey, setSelectedPairKey] = useState<string>('');

  const displayedPairs = rankMode === 'count' ? bundles.topByCount : bundles.topByLift;

  const selectedPair: SkillPairRow | null = useMemo(() => {
    const found = displayedPairs.find((p) => `${p.skillA}||${p.skillB}` === selectedPairKey);
    return found ?? displayedPairs[0] ?? null;
  }, [displayedPairs, selectedPairKey]);

  const heatBg = (count: number, isDiag: boolean): string => {
    if (isDiag) return 'rgba(31, 78, 121, 0.14)';
    if (count === 0 || bundles.maxOffDiagCount === 0) return 'transparent';
    const ratio = count / bundles.maxOffDiagCount;
    const alpha = 0.08 + ratio * 0.78;
    return `rgba(13, 148, 136, ${alpha.toFixed(2)})`;
  };

  const handleExportCsv = () => {
    downloadCsv(
      `skillscope-skill-bundles-${rankMode}.csv`,
      ['Skill A', 'Skill B', 'Co-occurring Postings', 'Share (%)', 'Lift', 'Top Role'],
      displayedPairs.map((p) => [
        p.skillA,
        p.skillB,
        p.count,
        p.pct,
        p.lift,
        p.roles[0]?.role ?? '',
      ])
    );
    onNotify(`Downloaded skillscope-skill-bundles-${rankMode}.csv`);
  };

  if (postings.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Skill Bundles</h1>
          <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            Co-occurrence heatmap, top 15 skill pairs by volume and lift, and recommended bundles per role.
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
          <h1 className="text-2xl font-bold tracking-tight">Skill Bundles</h1>
          <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            Explore which skills appear together in the same posting across {postings.length.toLocaleString()} filtered listings.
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

      {/* Recommended Bundles per Role */}
      <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-4">
        <header className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-light-primary dark:text-dark-primary" aria-hidden="true" />
          <div>
            <h2 className="text-base font-semibold">Recommended Bundles per Role</h2>
            <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Most frequent 3-skill combination appearing together in postings for each role
            </p>
          </div>
        </header>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {bundles.recommendedByRole.map((bundle) => (
            <article
              key={bundle.role}
              className="p-4 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant flex flex-col gap-2"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold">{bundle.role}</h3>
                <span className="text-xs font-semibold tabular-nums text-light-secondary dark:text-dark-secondary">
                  {bundle.bundlePct}%
                </span>
              </div>
              <p className="text-xs font-semibold text-light-primary dark:text-dark-primary">
                {bundle.topSkills.join(' + ')}
              </p>
              <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                Together in {bundle.bundleCount} of {bundle.totalPostings} postings
              </p>
            </article>
          ))}
        </div>
      </section>

      {/* Co-occurrence Heatmap Matrix */}
      <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-4">
        <header>
          <h2 className="text-base font-semibold">Skill Co-Occurrence Matrix (Heatmap)</h2>
          <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            Off-diagonal cells show postings containing both skills. Hover any cell for exact counts and share; click to inspect pair roles.
          </p>
        </header>

        <div className="overflow-x-auto">
          <table className="border-collapse text-[11px] tabular-nums">
            <thead>
              <tr>
                <th className="p-2 text-left sticky left-0 bg-light-surface-container-lowest dark:bg-dark-surface-container-low z-10 min-w-[116px]">
                  Skill
                </th>
                {bundles.skills.map((s) => (
                  <th
                    key={s}
                    className="p-1.5 font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-[68px] truncate"
                    title={s}
                  >
                    {s.length > 8 ? `${s.slice(0, 7)}…` : s}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bundles.skills.map((rowSkill, rIdx) => (
                <tr key={rowSkill}>
                  <th className="py-1.5 px-2 text-left font-medium sticky left-0 bg-light-surface-container-lowest dark:bg-dark-surface-container-low z-10 whitespace-nowrap">
                    {rowSkill}
                  </th>
                  {bundles.skills.map((colSkill, cIdx) => {
                    const cnt = bundles.matrix[rIdx][cIdx];
                    const pct = bundles.matrixPct[rIdx][cIdx];
                    const isDiag = rIdx === cIdx;
                    const highContrast = !isDiag && bundles.maxOffDiagCount > 0 && cnt / bundles.maxOffDiagCount > 0.55;
                    return (
                      <td
                        key={colSkill}
                        onClick={() => {
                          if (!isDiag && cnt > 0) {
                            const [a, b] = rIdx < cIdx ? [rowSkill, colSkill] : [colSkill, rowSkill];
                            setSelectedPairKey(`${a}||${b}`);
                          }
                        }}
                        onMouseMove={(e) =>
                          onTooltip({
                            visible: true,
                            text: isDiag
                              ? `${rowSkill}: ${cnt} postings (${pct}%)`
                              : `${rowSkill} + ${colSkill}: ${cnt} postings together (${pct}%)`,
                            x: e.clientX,
                            y: e.clientY,
                          })
                        }
                        onMouseLeave={() => onTooltip({ visible: false, text: '', x: 0, y: 0 })}
                        className={`p-1.5 text-center border border-light-outline-variant/40 dark:border-dark-outline-variant/50 min-w-[44px] ${
                          isDiag
                            ? 'font-semibold text-light-primary dark:text-dark-primary'
                            : cnt > 0
                            ? 'cursor-pointer hover:ring-1 hover:ring-light-primary'
                            : 'text-light-on-surface-variant/40'
                        } ${highContrast ? 'text-white font-semibold' : ''}`}
                        style={{ backgroundColor: heatBg(cnt, isDiag) }}
                      >
                        {cnt}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Top 15 Pairs List + Example Roles Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <article className="lg:col-span-8 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-4">
          <header className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold">Top 15 Skill Pairs</h2>
              <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                Lift &gt; 1.0 means the pair appears together more often than expected by chance. Click a pair to see example roles.
              </p>
            </div>
            <div
              role="group"
              aria-label="Rank skill pairs by"
              className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant"
            >
              {(
                [
                  { id: 'count', label: 'By Postings' },
                  { id: 'lift', label: 'By Lift' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={rankMode === m.id}
                  onClick={() => setRankMode(m.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    rankMode === m.id
                      ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </header>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant">
                  <th className="py-2 px-3 text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">#</th>
                  <th className="py-2 px-3 text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">Pair</th>
                  <th className="py-2 px-3 text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant text-right">Postings</th>
                  <th className="py-2 px-3 text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant text-right">Share %</th>
                  <th className="py-2 px-3 text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant text-right">Lift</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant tabular-nums">
                {displayedPairs.map((pair, idx) => {
                  const key = `${pair.skillA}||${pair.skillB}`;
                  const active = selectedPair && `${selectedPair.skillA}||${selectedPair.skillB}` === key;
                  return (
                    <tr
                      key={key}
                      onClick={() => setSelectedPairKey(key)}
                      className={`cursor-pointer transition-colors ${
                        active
                          ? 'bg-light-secondary-container/50 dark:bg-dark-secondary-container/35'
                          : 'hover:bg-light-surface-container-low/70 dark:hover:bg-dark-surface-container/60'
                      }`}
                    >
                      <td className="py-2 px-3 text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">{idx + 1}</td>
                      <td className="py-2 px-3 font-medium">
                        {pair.skillA} + {pair.skillB}
                      </td>
                      <td className="py-2 px-3 text-right">{pair.count}</td>
                      <td className="py-2 px-3 text-right">{pair.pct}%</td>
                      <td className="py-2 px-3 text-right font-semibold text-light-secondary dark:text-dark-secondary">
                        {pair.lift.toFixed(2)}×
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </article>

        {/* Selected Pair Example Roles */}
        {selectedPair && (
          <aside className="lg:col-span-4 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-4">
            <header className="border-b border-light-outline-variant dark:border-dark-outline-variant pb-3">
              <p className="text-xs font-semibold text-light-secondary dark:text-dark-secondary">Selected Pair</p>
              <h3 className="text-lg font-bold mt-0.5">
                {selectedPair.skillA} + {selectedPair.skillB}
              </h3>
              <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1 tabular-nums">
                {selectedPair.count} postings ({selectedPair.pct}%) · Lift {selectedPair.lift.toFixed(2)}×
              </p>
            </header>

            <div className="flex flex-col gap-2.5">
              <h4 className="text-xs font-semibold">Example Roles Where Both Appear</h4>
              {selectedPair.roles.length === 0 ? (
                <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  No role records for this pair.
                </p>
              ) : (
                selectedPair.roles.map((r) => (
                  <div key={r.role} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium">{r.role}</span>
                      <span className="tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {r.count} ({r.pctOfRole}% of role)
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-highest overflow-hidden">
                      <div
                        className="h-full bg-accent-teal dark:bg-dark-secondary rounded-sm"
                        style={{ width: `${Math.min(100, r.pctOfRole)}%` }}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>

            <button
              type="button"
              onClick={() => onComparePair(selectedPair.skillA, selectedPair.skillB)}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-xs font-semibold hover:opacity-95 transition-opacity cursor-pointer no-print"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
              Compare {selectedPair.skillA} vs {selectedPair.skillB}
            </button>
          </aside>
        )}
      </div>
    </div>
  );
}
