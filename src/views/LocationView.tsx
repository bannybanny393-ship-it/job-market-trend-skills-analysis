import { useMemo, useState } from 'react';
import { EmptyState } from '../components/EmptyState';
import { ExportMenu } from '../components/ExportMenu';
import { CleanPosting, FilterState, ProcessedDataset, TooltipState } from '../types';
import { downloadCsv } from '../utils/exportCsv';

interface LocationViewProps {
  dataset: ProcessedDataset;
  postings: CleanPosting[];
  filters: FilterState;
  onChangeFilters: (next: FilterState) => void;
  onResetFilters: () => void;
  onTooltip: (state: TooltipState) => void;
  onNotify: (msg: string) => void;
}

export function LocationView({
  dataset,
  postings,
  filters,
  onChangeFilters,
  onResetFilters,
  onTooltip,
  onNotify,
}: LocationViewProps) {
  const [selectedSkill, setSelectedSkill] = useState<string>('all');

  const effectiveSkill = useMemo(() => {
    if (selectedSkill === 'all') return 'all';
    return dataset.skillsDict.some((s) => s.skill_name === selectedSkill) ? selectedSkill : 'all';
  }, [selectedSkill, dataset.skillsDict]);

  const cityRows = useMemo(() => {
    const map = new Map<string, { total: number; skillHits: number; topSkills: Map<string, number> }>();

    for (const p of postings) {
      const entry = map.get(p.location) ?? { total: 0, skillHits: 0, topSkills: new Map() };
      entry.total++;
      if (effectiveSkill === 'all' || p.skills.includes(effectiveSkill)) {
        entry.skillHits++;
      }
      for (const s of p.skills) {
        entry.topSkills.set(s, (entry.topSkills.get(s) ?? 0) + 1);
      }
      map.set(p.location, entry);
    }

    return Array.from(map.entries())
      .map(([location, info]) => {
        let topSkill = '—';
        let topCount = -1;
        for (const [skill, c] of info.topSkills.entries()) {
          if (c > topCount) {
            topCount = c;
            topSkill = skill;
          }
        }
        const displayCount = effectiveSkill === 'all' ? info.total : info.skillHits;
        const sharePct = info.total > 0 ? Number(((displayCount / info.total) * 100).toFixed(1)) : 0;
        return {
          location,
          total: info.total,
          displayCount,
          sharePct,
          topSkill,
        };
      })
      .sort((a, b) => b.displayCount - a.displayCount);
  }, [postings, effectiveSkill]);

  const maxAxis = useMemo(() => {
    const peak = Math.max(...cityRows.map((c) => c.displayCount), 10);
    if (peak > 400) return Math.ceil(peak / 100) * 100;
    if (peak > 150) return Math.ceil(peak / 50) * 50;
    return Math.ceil(peak / 20) * 20;
  }, [cityRows]);

  const handleExportCsv = () => {
    downloadCsv(
      `skillscope-location-${effectiveSkill.toLowerCase().replace(/\s+/g, '-')}.csv`,
      ['Location', 'Postings', 'Total in City', 'Share (%)', 'Top Skill'],
      cityRows.map((r) => [r.location, r.displayCount, r.total, r.sharePct, r.topSkill])
    );
    onNotify('Downloaded location demand CSV');
  };

  if (postings.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Location &amp; Regional Demand</h1>
          <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            Compare posting counts by city/state and filter by a specific skill.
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
          <h1 className="text-2xl font-bold tracking-tight">Location &amp; Regional Demand</h1>
          <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            Select a skill to see where postings requesting that skill are concentrated.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 no-print">
          <label className="flex items-center gap-2">
            <span className="text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap">
              Filter by Skill
            </span>
            <select
              value={effectiveSkill}
              onChange={(e) => setSelectedSkill(e.target.value)}
              className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-sm font-medium py-1.5 pl-3 pr-8 focus:outline-none focus:ring-2 focus:ring-light-primary cursor-pointer"
            >
              <option value="all">All Skills ({postings.length})</option>
              {dataset.skillsDict.map((s) => (
                <option key={s.skill_id} value={s.skill_name}>
                  {s.skill_name}
                </option>
              ))}
            </select>
          </label>
          <ExportMenu
            onExportCsv={handleExportCsv}
            onExportPdf={() => {
              onNotify('Opening print preview for PDF export...');
              window.print();
            }}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <article className="lg:col-span-7 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-4">
          <header className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold">
                Postings by City — {effectiveSkill === 'all' ? 'All Skills' : effectiveSkill}
              </h2>
              <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                Click any city bar to apply or clear the global location filter
              </p>
            </div>
            <span className="inline-flex items-center gap-2 text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <span className="w-2.5 h-2.5 rounded-xs bg-brand-blue dark:bg-dark-primary inline-block" />
              Postings
            </span>
          </header>

          <div className="flex flex-col gap-2.5">
            {cityRows.map((item) => {
              const isSelected = filters.location === item.location;
              return (
                <button
                  key={item.location}
                  type="button"
                  onClick={() =>
                    onChangeFilters({
                      ...filters,
                      location: isSelected ? 'all' : item.location,
                    })
                  }
                  onMouseMove={(e) =>
                    onTooltip({
                      visible: true,
                      text: `${item.location}: ${item.displayCount} postings${
                        effectiveSkill !== 'all' ? ` (${item.sharePct}% of city)` : ''
                      } · Top skill: ${item.topSkill}`,
                      x: e.clientX,
                      y: e.clientY,
                    })
                  }
                  onMouseLeave={() => onTooltip({ visible: false, text: '', x: 0, y: 0 })}
                  className={`w-full flex items-center gap-3 text-left px-2 py-1.5 rounded-lg transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-light-primary-container/60 dark:bg-dark-primary-container/40'
                      : 'hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container'
                  }`}
                >
                  <span
                    className={`w-36 sm:w-44 shrink-0 text-xs sm:text-sm truncate ${
                      isSelected ? 'font-semibold text-light-primary dark:text-dark-primary' : 'font-medium'
                    }`}
                  >
                    {item.location}
                  </span>
                  <div className="flex-1 h-5 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container overflow-hidden">
                    <div
                      className={`h-full rounded-sm transition-colors ${
                        isSelected ? 'bg-accent-teal dark:bg-dark-secondary' : 'bg-brand-blue dark:bg-dark-primary'
                      }`}
                      style={{ width: `${Math.min(100, (item.displayCount / maxAxis) * 100)}%` }}
                    />
                  </div>
                  <span className="w-12 shrink-0 text-right text-xs sm:text-sm font-medium tabular-nums">
                    {item.displayCount}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex justify-between pl-40 sm:pl-48 pr-14 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
            <span>0</span>
            <span>{Math.round(maxAxis * 0.25)}</span>
            <span>{Math.round(maxAxis * 0.5)}</span>
            <span>{Math.round(maxAxis * 0.75)}</span>
            <span>{maxAxis}</span>
          </div>
        </article>

        <article className="lg:col-span-5 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-4">
          <header>
            <h2 className="text-base font-semibold">Locations &amp; Leading Skill</h2>
            <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
              Ranked by posting volume · Click a row to filter
            </p>
          </header>

          <div className="w-full overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant">
                  <th className="py-2.5 px-2 text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    City / State
                  </th>
                  <th className="py-2.5 px-2 text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant text-right">
                    Postings
                  </th>
                  <th className="py-2.5 px-2 text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Top Skill
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant">
                {cityRows.map((row) => {
                  const selected = filters.location === row.location;
                  return (
                    <tr
                      key={row.location}
                      onClick={() =>
                        onChangeFilters({
                          ...filters,
                          location: selected ? 'all' : row.location,
                        })
                      }
                      className={`cursor-pointer transition-colors ${
                        selected
                          ? 'bg-light-primary-container/40 dark:bg-dark-primary-container/30'
                          : 'hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container'
                      }`}
                    >
                      <td className="py-2.5 px-2 text-sm font-medium">{row.location}</td>
                      <td className="py-2.5 px-2 text-right tabular-nums text-sm font-semibold">
                        {row.displayCount}
                      </td>
                      <td className="py-2.5 px-2 text-xs font-semibold text-light-primary dark:text-dark-primary">
                        {row.topSkill}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </article>
      </div>
    </div>
  );
}
