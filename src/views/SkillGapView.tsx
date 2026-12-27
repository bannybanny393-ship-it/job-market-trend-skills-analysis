import { useEffect, useMemo, useState } from 'react';
import { CheckSquare, Info, Square, Target } from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { ExportMenu } from '../components/ExportMenu';
import { CleanPosting, ProcessedDataset, TooltipState } from '../types';
import { computeSkillGap } from '../utils/advancedAnalytics';
import { downloadCsv } from '../utils/exportCsv';

interface SkillGapViewProps {
  dataset: ProcessedDataset;
  postings: CleanPosting[];
  onResetFilters: () => void;
  onTooltip: (state: TooltipState) => void;
  onNotify: (msg: string) => void;
}

const STORAGE_KEY = 'skillscope-my-skills-v1';

function loadSavedSkills(validNames: Set<string>): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return ['SQL', 'Excel'].filter((s) => validNames.has(s));
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === 'string' && validNames.has(item));
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

export function SkillGapView({
  dataset,
  postings,
  onResetFilters,
  onTooltip,
  onNotify,
}: SkillGapViewProps) {
  const validSkillNames = useMemo(
    () => new Set(dataset.skillsDict.map((s) => s.skill_name)),
    [dataset.skillsDict]
  );

  const availableRoles = useMemo(() => {
    const set = new Set(postings.map((p) => p.standard_role));
    return dataset.allRoles.filter((r) => set.has(r));
  }, [dataset.allRoles, postings]);

  const [targetRole, setTargetRole] = useState<string>(() => {
    return dataset.allRoles.includes('Data Analyst')
      ? 'Data Analyst'
      : dataset.allRoles[0] ?? 'Data Analyst';
  });

  const [knownSkills, setKnownSkills] = useState<string[]>(() => loadSavedSkills(validSkillNames));

  useEffect(() => {
    if (availableRoles.length > 0 && !availableRoles.includes(targetRole)) {
      setTargetRole(availableRoles[0]);
    }
  }, [availableRoles, targetRole]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(knownSkills));
    } catch {
      // ignore storage errors
    }
  }, [knownSkills]);

  const gap = useMemo(
    () => computeSkillGap(postings, dataset.skillsDict, targetRole, knownSkills),
    [postings, dataset.skillsDict, targetRole, knownSkills]
  );

  const toggleSkill = (name: string) => {
    setKnownSkills((prev) =>
      prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name]
    );
  };

  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (Math.min(100, Math.max(0, gap.matchPct)) / 100) * circumference;

  const maxUnlock = useMemo(() => {
    return Math.max(...gap.nextSkills.map((s) => s.extraPostingsUnlocked), 1);
  }, [gap.nextSkills]);

  const handleExportCsv = () => {
    downloadCsv(
      'skillscope-my-skill-gap.csv',
      ['Skill to Learn', 'Category', 'Extra Postings Unlocked', 'New Match %', 'Appears In Postings'],
      gap.nextSkills.map((s) => [
        s.skillName,
        s.category,
        s.extraPostingsUnlocked,
        s.newMatchPct,
        s.appearsInPostings,
      ])
    );
    onNotify('Downloaded skillscope-my-skill-gap.csv');
  };

  if (postings.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">My Skill Gap</h1>
          <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            Compare your current skills against role postings and see which new skill unlocks the most openings.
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
          <h1 className="text-2xl font-bold tracking-tight">My Skill Gap</h1>
          <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            Pick a target role and check off the skills you know to calculate your 50%+ posting match rate.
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

      {/* Controls: Target Role + Known Skills */}
      <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2.5">
            <Target className="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true" />
            <span className="text-xs font-semibold">Target Role</span>
            <select
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-sm font-medium py-1.5 px-3 focus:outline-none focus:ring-2 focus:ring-light-primary cursor-pointer"
            >
              {availableRoles.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>

          <div className="flex items-center gap-2 text-xs no-print">
            <button
              type="button"
              onClick={() => setKnownSkills(dataset.skillsDict.map((s) => s.skill_name))}
              className="px-2.5 py-1 rounded-md border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container-low cursor-pointer"
            >
              Select all
            </button>
            <button
              type="button"
              onClick={() => setKnownSkills([])}
              className="px-2.5 py-1 rounded-md border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container-low cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
          {dataset.skillsDict.map((s) => {
            const checked = knownSkills.includes(s.skill_name);
            return (
              <button
                key={s.skill_id}
                type="button"
                aria-pressed={checked}
                onClick={() => toggleSkill(s.skill_name)}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-left text-xs font-medium transition-colors cursor-pointer ${
                  checked
                    ? 'bg-light-primary-container text-light-on-primary-container border-light-primary dark:bg-dark-primary-container dark:text-dark-on-primary-container dark:border-dark-primary'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant/70 dark:border-dark-outline-variant hover:border-light-outline'
                }`}
              >
                {checked ? (
                  <CheckSquare className="w-4 h-4 shrink-0 text-light-primary dark:text-dark-primary" aria-hidden="true" />
                ) : (
                  <Square className="w-4 h-4 shrink-0 opacity-60" aria-hidden="true" />
                )}
                <span className="truncate">{s.skill_name}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Progress Ring + Plain-English Summary + Next-Skill Bar Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <article className="lg:col-span-4 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col items-center justify-between gap-4 text-center">
          <header className="w-full text-left">
            <h2 className="text-base font-semibold">Posting Match Rate</h2>
            <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
              Share of {targetRole} postings where you know ≥ 50% of listed skills
            </p>
          </header>

          <svg viewBox="0 0 156 156" className="w-44 h-44" role="img" aria-label={`Match rate ${gap.matchPct}%`}>
            <circle
              cx="78"
              cy="78"
              r={radius}
              fill="none"
              strokeWidth="14"
              className="stroke-light-surface-container-high dark:stroke-dark-surface-container-highest"
            />
            <circle
              cx="78"
              cy="78"
              r={radius}
              fill="none"
              strokeWidth="14"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              transform="rotate(-90 78 78)"
              className={
                gap.matchPct >= 70
                  ? 'stroke-accent-teal dark:stroke-dark-secondary transition-all duration-300'
                  : 'stroke-brand-blue dark:stroke-dark-primary transition-all duration-300'
              }
            />
            <text
              x="78"
              y="74"
              textAnchor="middle"
              fontSize="26"
              fontWeight="700"
              className="fill-light-on-surface dark:fill-dark-on-surface tabular-nums"
            >
              {gap.matchPct}%
            </text>
            <text
              x="78"
              y="95"
              textAnchor="middle"
              fontSize="11"
              className="fill-light-on-surface-variant dark:fill-dark-on-surface-variant tabular-nums"
            >
              {gap.alreadyMatchedCount} / {gap.eligiblePostings} postings
            </text>
          </svg>

          <p className="text-sm leading-relaxed text-light-on-surface dark:text-dark-on-surface bg-light-surface-container-low dark:bg-dark-surface-container rounded-lg p-3.5 text-left w-full">
            {gap.summaryText}
          </p>
        </article>

        <article className="lg:col-span-8 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-4">
          <header className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold">Best Skills to Learn Next</h2>
              <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                Extra {targetRole} postings pushed over the 50% skill threshold by learning each single skill
              </p>
            </div>
            <span className="text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {knownSkills.length} known · {gap.nextSkills.length} remaining
            </span>
          </header>

          {gap.nextSkills.length === 0 ? (
            <div className="p-8 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container text-center text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              You have checked every skill appearing in {targetRole} postings.
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {gap.nextSkills.map((item) => (
                <div
                  key={item.skillName}
                  className="flex items-center gap-3 py-1.5 px-2 rounded-lg hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition-colors"
                  onMouseMove={(e) =>
                    onTooltip({
                      visible: true,
                      text: `${item.skillName} (${item.category}): unlocks +${item.extraPostingsUnlocked} postings (${gap.matchPct}% → ${item.newMatchPct}%). Appears in ${item.appearsInPostings} ${targetRole} postings.`,
                      x: e.clientX,
                      y: e.clientY,
                    })
                  }
                  onMouseLeave={() => onTooltip({ visible: false, text: '', x: 0, y: 0 })}
                >
                  <button
                    type="button"
                    onClick={() => toggleSkill(item.skillName)}
                    title={`Add ${item.skillName} to your known skills`}
                    className="w-36 shrink-0 text-left text-xs sm:text-sm font-medium hover:text-light-primary dark:hover:text-dark-primary truncate cursor-pointer"
                  >
                    {item.skillName}
                  </button>
                  <div className="flex-1 h-5 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container overflow-hidden">
                    <div
                      className={`h-full rounded-sm transition-all ${
                        item.extraPostingsUnlocked > 0
                          ? 'bg-accent-teal dark:bg-dark-secondary'
                          : 'bg-light-outline-variant dark:bg-dark-outline-variant'
                      }`}
                      style={{
                        width: `${
                          item.extraPostingsUnlocked > 0
                            ? Math.max(4, (item.extraPostingsUnlocked / maxUnlock) * 100)
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                  <div className="w-28 shrink-0 text-right text-xs tabular-nums">
                    <span className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                      +{item.extraPostingsUnlocked}
                    </span>{' '}
                    <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      → {item.newMatchPct}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          <p className="mt-auto pt-3 border-t border-light-outline-variant/60 dark:border-dark-outline-variant text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            Results reflect only the loaded dataset and active global filters. Known skills are saved locally in your browser.
          </p>
        </article>
      </div>
    </div>
  );
}
