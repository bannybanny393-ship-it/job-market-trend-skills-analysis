import { useEffect, useMemo, useState } from 'react';
import { CheckSquare, ExternalLink, Info, RotateCcw, Square } from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { ExportMenu } from '../components/ExportMenu';
import { CleanPosting, ExperienceLevel, ProcessedDataset } from '../types';
import { computeRoadmap } from '../utils/advancedAnalytics';
import { downloadCsv } from '../utils/exportCsv';

interface LearningRoadmapViewProps {
  dataset: ProcessedDataset;
  postings: CleanPosting[];
  onResetFilters: () => void;
  onNotify: (msg: string) => void;
}

interface SavedItemState {
  done: boolean;
  hours: string;
  resource: string;
}

type SavedRoadmapMap = Record<string, SavedItemState>;

const STORAGE_KEY = 'skillscope-roadmap-v1';

function loadSavedMap(): SavedRoadmapMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function LearningRoadmapView({
  dataset,
  postings,
  onResetFilters,
  onNotify,
}: LearningRoadmapViewProps) {
  const availableRoles = useMemo(() => {
    const set = new Set(postings.map((p) => p.standard_role));
    return dataset.allRoles.filter((r) => set.has(r));
  }, [dataset.allRoles, postings]);

  const [role, setRole] = useState<string>(() =>
    dataset.allRoles.includes('Data Analyst') ? 'Data Analyst' : dataset.allRoles[0] ?? 'Data Analyst'
  );
  const [level, setLevel] = useState<ExperienceLevel>('Entry');
  const [saved, setSaved] = useState<SavedRoadmapMap>(loadSavedMap);

  useEffect(() => {
    if (availableRoles.length > 0 && !availableRoles.includes(role)) {
      setRole(availableRoles[0]);
    }
  }, [availableRoles, role]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    } catch {
      // ignore storage errors
    }
  }, [saved]);

  const plan = useMemo(
    () => computeRoadmap(postings, dataset.skillsDict, role, level),
    [postings, dataset.skillsDict, role, level]
  );

  const getItemState = (id: string, defaultHours: number, defaultResource: string): SavedItemState => {
    return (
      saved[id] ?? {
        done: false,
        hours: String(defaultHours),
        resource: defaultResource,
      }
    );
  };

  const updateItem = (id: string, defaultHours: number, defaultResource: string, patch: Partial<SavedItemState>) => {
    setSaved((prev) => {
      const cur = prev[id] ?? {
        done: false,
        hours: String(defaultHours),
        resource: defaultResource,
      };
      return { ...prev, [id]: { ...cur, ...patch } };
    });
  };

  const allItems = plan.months.flatMap((m) => m.items);
  const completedCount = allItems.filter((it) => getItemState(it.id, it.defaultHours, it.defaultResource).done).length;
  const totalHours = allItems.reduce((sum, it) => {
    const val = parseFloat(getItemState(it.id, it.defaultHours, it.defaultResource).hours);
    return sum + (Number.isFinite(val) && val > 0 ? val : 0);
  }, 0);
  const progressPct = allItems.length > 0 ? Math.round((completedCount / allItems.length) * 100) : 0;

  const handleResetProgress = () => {
    setSaved((prev) => {
      const next = { ...prev };
      for (const it of allItems) delete next[it.id];
      return next;
    });
    onNotify(`Reset roadmap progress for ${role} (${level})`);
  };

  const handleExportCsv = () => {
    const rows = allItems.map((it) => {
      const st = getItemState(it.id, it.defaultHours, it.defaultResource);
      return [
        `Month ${it.month}`,
        it.title,
        it.category,
        it.isProject ? 'Project' : `${it.pct}%`,
        st.hours,
        st.resource,
        st.done ? 'Completed' : 'Pending',
      ];
    });
    downloadCsv(
      `skillscope-roadmap-${role.toLowerCase().replace(/\s+/g, '-')}-${level.toLowerCase()}.csv`,
      ['Month', 'Skill / Milestone', 'Category', 'Posting Share', 'Est. Hours', 'Resource URL', 'Status'],
      rows
    );
    onNotify('Downloaded learning roadmap CSV');
  };

  const safeHref = (url: string): string | null => {
    const trimmed = url.trim();
    if (!trimmed) return null;
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return null;
  };

  if (postings.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Learning Roadmap</h1>
          <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            A 3-month study plan tailored to your target role and experience level, saved locally in your browser.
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
          <h1 className="text-2xl font-bold tracking-tight">Learning Roadmap</h1>
          <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            3-month plan derived from top requested skills for {role} ({level}). Edits and checkboxes save automatically in this browser.
          </p>
        </div>
        <div className="flex items-center gap-2 no-print">
          <button
            type="button"
            onClick={handleResetProgress}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-xs font-medium hover:bg-light-surface-container-low cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset plan</span>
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

      {/* Role + Level selector + Progress Summary */}
      <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-xs font-semibold">
            <span>Role</span>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-sm font-medium py-1.5 px-3 focus:outline-none focus:ring-2 focus:ring-light-primary cursor-pointer"
            >
              {availableRoles.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>

          <div className="flex items-center gap-2" role="group" aria-label="Target experience level">
            <span className="text-xs font-semibold">Level</span>
            <div className="inline-flex gap-0.5 p-0.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant">
              {(['Entry', 'Mid', 'Senior'] as ExperienceLevel[]).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  aria-pressed={level === lvl}
                  onClick={() => setLevel(lvl)}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    level === lvl
                      ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs tabular-nums">
          <span>
            Progress: <strong>{completedCount}/{allItems.length} ({progressPct}%)</strong>
          </span>
          <span>
            Est. total: <strong>{totalHours} hrs</strong>
          </span>
        </div>
      </section>

      {plan.usedFallbackLevel && (
        <div className="p-3 rounded-lg bg-light-tertiary-container text-light-on-tertiary-container dark:bg-dark-tertiary-container dark:text-dark-on-tertiary-container text-xs flex items-center gap-2">
          <Info className="w-4 h-4 shrink-0" aria-hidden="true" />
          No {role} postings exist specifically at {level} level under the current filter, so this roadmap falls back to all {role} postings ({plan.postingCount}).
        </div>
      )}

      {/* 3-Month Columns */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
        {plan.months.map((m) => (
          <section
            key={m.month}
            className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-5 flex flex-col gap-4"
          >
            <header className="border-b border-light-outline-variant/70 dark:border-dark-outline-variant pb-3">
              <h2 className="text-sm font-bold text-light-primary dark:text-dark-primary">{m.heading}</h2>
              <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                {m.subtitle}
              </p>
            </header>

            <div className="flex flex-col gap-3 flex-1">
              {m.items.map((item) => {
                const st = getItemState(item.id, item.defaultHours, item.defaultResource);
                const validLink = safeHref(st.resource);
                return (
                  <article
                    key={item.id}
                    className={`p-3.5 rounded-lg border flex flex-col gap-2.5 transition-colors ${
                      st.done
                        ? 'bg-light-secondary-container/35 dark:bg-dark-secondary-container/25 border-accent-teal/50'
                        : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant/60 dark:border-dark-outline-variant'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        aria-pressed={st.done}
                        onClick={() => updateItem(item.id, item.defaultHours, item.defaultResource, { done: !st.done })}
                        className="flex items-start gap-2 text-left cursor-pointer min-w-0"
                      >
                        {st.done ? (
                          <CheckSquare className="w-4 h-4 mt-0.5 shrink-0 text-accent-teal dark:text-dark-secondary" aria-hidden="true" />
                        ) : (
                          <Square className="w-4 h-4 mt-0.5 shrink-0 text-light-on-surface-variant" aria-hidden="true" />
                        )}
                        <div className="min-w-0">
                          <h3 className={`text-sm font-semibold leading-snug ${st.done ? 'line-through opacity-75' : ''}`}>
                            {item.title}
                          </h3>
                          <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                            {item.isProject ? item.category : `${item.category} · ${item.pct}% of ${plan.postingCount} postings`}
                          </p>
                        </div>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-2 text-xs">
                      <label className="flex items-center gap-2">
                        <span className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant w-14 shrink-0">
                          Est. hrs
                        </span>
                        <input
                          type="number"
                          min="0"
                          max="500"
                          value={st.hours}
                          onChange={(e) =>
                            updateItem(item.id, item.defaultHours, item.defaultResource, { hours: e.target.value })
                          }
                          className="w-20 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-2 py-1 text-xs tabular-nums focus:outline-none focus:ring-1 focus:ring-light-primary"
                        />
                      </label>

                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Free learning resource link (editable)
                        </span>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="url"
                            placeholder="https://..."
                            value={st.resource}
                            onChange={(e) =>
                              updateItem(item.id, item.defaultHours, item.defaultResource, { resource: e.target.value })
                            }
                            className="flex-1 min-w-0 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-light-primary"
                          />
                          {validLink && (
                            <a
                              href={validLink}
                              target="_blank"
                              rel="noreferrer"
                              aria-label={`Open resource for ${item.title}`}
                              className="p-1.5 rounded-md border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container-lowest text-light-primary dark:text-dark-primary shrink-0"
                            >
                              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                            </a>
                          )}
                        </div>
                      </label>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
