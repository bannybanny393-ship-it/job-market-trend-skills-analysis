import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Briefcase,
  FlaskConical,
  GitBranch,
  GraduationCap,
  Layers,
  LayoutDashboard,
  MapPin,
  Moon,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sun,
  Target,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { ExperienceLevel, FilterState, ProcessedDataset, RouteId } from '../types';
import { formatPeriodLabel } from '../utils/etlPipeline';

interface DashboardShellProps {
  activeRoute: RouteId;
  onNavigate: (route: RouteId) => void;
  dataset: ProcessedDataset;
  filters: FilterState;
  filteredCount: number;
  onChangeFilters: (next: FilterState) => void;
  onResetFilters: () => void;
  onSelectSkill: (skillName: string) => void;
  onOpenCompare: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: {
  id: RouteId;
  label: string;
  mobileLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'overview', label: 'Overview', mobileLabel: 'Overview', icon: LayoutDashboard },
  { id: 'skill-ranking', label: 'Skill Ranking', mobileLabel: 'Skills', icon: BarChart3 },
  { id: 'role-experience', label: 'Role & Experience', mobileLabel: 'Roles', icon: Briefcase },
  { id: 'location', label: 'Location', mobileLabel: 'Cities', icon: MapPin },
  { id: 'salary', label: 'Salary', mobileLabel: 'Salary', icon: Wallet },
  { id: 'skill-gap', label: 'My Skill Gap', mobileLabel: 'Skill Gap', icon: Target },
  { id: 'skill-trends', label: 'Skill Trends', mobileLabel: 'Trends', icon: TrendingUp },
  { id: 'skill-bundles', label: 'Skill Bundles', mobileLabel: 'Bundles', icon: Layers },
  { id: 'learning-roadmap', label: 'Learning Roadmap', mobileLabel: 'Roadmap', icon: GraduationCap },
  { id: 'data-method', label: 'Method & Limits', mobileLabel: 'Method', icon: GitBranch },
];

const EXP_LEVELS: { id: ExperienceLevel; label: string; short: string }[] = [
  { id: 'Entry', label: 'Entry (0–2 yrs)', short: 'Entry 0–2y' },
  { id: 'Mid', label: 'Mid (3–5 yrs)', short: 'Mid 3–5y' },
  { id: 'Senior', label: 'Senior (6+ yrs)', short: 'Senior 6+y' },
];

export function DashboardShell({
  activeRoute,
  onNavigate,
  dataset,
  filters,
  filteredCount,
  onChangeFilters,
  onResetFilters,
  onSelectSkill,
  onOpenCompare,
  isDark,
  onToggleTheme,
  children,
}: DashboardShellProps) {
  const [searchText, setSearchText] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const periodLabel = useMemo(
    () => formatPeriodLabel(dataset.audit.dateMin, dataset.audit.dateMax),
    [dataset.audit.dateMin, dataset.audit.dateMax]
  );

  const searchResults = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return [];
    const results: { type: 'Skill' | 'Role' | 'Location'; label: string; meta: string; action: () => void }[] = [];

    dataset.skillsDict
      .filter((s) => s.skill_name.toLowerCase().includes(q) || s.category.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((s) => {
        const count = dataset.postings.filter((p) => p.skills.includes(s.skill_name)).length;
        results.push({
          type: 'Skill',
          label: s.skill_name,
          meta: `${s.category} · ${count}`,
          action: () => {
            onSelectSkill(s.skill_name);
            onNavigate('skill-ranking');
            setSearchText('');
            setSearchOpen(false);
          },
        });
      });

    dataset.allRoles
      .filter((r) => r.toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((r) => {
        const count = dataset.postings.filter((p) => p.standard_role === r).length;
        results.push({
          type: 'Role',
          label: r,
          meta: `${count} postings`,
          action: () => {
            onChangeFilters({ ...filters, role: r });
            onNavigate('role-experience');
            setSearchText('');
            setSearchOpen(false);
          },
        });
      });

    dataset.allLocations
      .filter((loc) => loc.toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((loc) => {
        const count = dataset.postings.filter((p) => p.location === loc).length;
        results.push({
          type: 'Location',
          label: loc,
          meta: `${count} postings`,
          action: () => {
            onChangeFilters({ ...filters, location: loc });
            onNavigate('location');
            setSearchText('');
            setSearchOpen(false);
          },
        });
      });

    return results;
  }, [searchText, dataset, filters, onChangeFilters, onNavigate, onSelectSkill]);

  const toggleExperience = (lvl: ExperienceLevel) => {
    const exists = filters.experience.includes(lvl);
    const nextExp = exists
      ? filters.experience.filter((item) => item !== lvl)
      : [...filters.experience, lvl];
    onChangeFilters({ ...filters, experience: nextExp });
  };

  return (
    <div className="min-h-screen flex bg-light-surface text-light-on-surface dark:bg-dark-surface dark:text-dark-on-surface">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-r border-light-outline-variant dark:border-dark-outline-variant flex-col justify-between p-4 sticky top-0 h-screen">
        <div className="flex flex-col gap-6">
          <button
            type="button"
            onClick={() => onNavigate('overview')}
            className="flex items-center gap-3 px-2 py-1 text-left cursor-pointer"
          >
            <div className="w-9 h-9 rounded-lg bg-light-primary dark:bg-dark-primary flex items-center justify-center text-light-on-primary dark:text-dark-on-primary shrink-0">
              <BarChart3 className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex flex-col leading-tight min-w-0">
              <span className="text-base font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface">
                SkillScope
              </span>
              <span className="text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                Job Market Analytics
              </span>
            </div>
          </button>

          <nav aria-label="Primary" className="flex flex-col gap-0.5 overflow-y-auto">
            {NAV_ITEMS.map((item, idx) => {
              const Icon = item.icon;
              const active = activeRoute === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container hover:text-light-on-surface dark:hover:text-dark-on-surface'
                  }`}
                >
                  <Icon className="w-[17px] h-[17px] shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {idx + 1}. {item.label}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-3.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant flex flex-col gap-1.5">
          <p className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
            Live Browser Pipeline
          </p>
          <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed tabular-nums">
            {dataset.audit.rawCount.toLocaleString()} raw rows cleaned to{' '}
            <strong className="text-light-on-surface dark:text-dark-on-surface">
              {dataset.audit.cleanCount.toLocaleString()}
            </strong>{' '}
            unique postings · {dataset.audit.postingSkillPairs.toLocaleString()} skill tags.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('data-method')}
            className="text-left text-xs font-semibold text-light-primary dark:text-dark-primary hover:underline mt-0.5 cursor-pointer"
          >
            Inspect cleaning or upload CSV →
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 pb-16 lg:pb-0">
        {/* Mobile Top Bar */}
        <header className="lg:hidden sticky top-0 z-30 h-14 px-3 sm:px-4 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-2 no-print">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-light-primary dark:bg-dark-primary flex items-center justify-center text-light-on-primary dark:text-dark-on-primary shrink-0">
              <BarChart3 className="w-4 h-4" aria-hidden="true" />
            </div>
            <span className="text-base font-bold tracking-tight truncate">SkillScope</span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onOpenCompare}
              aria-label="Compare skills"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-xs font-medium whitespace-nowrap cursor-pointer"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Compare</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileFiltersOpen((prev) => !prev)}
              aria-expanded={mobileFiltersOpen}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-xs font-medium whitespace-nowrap cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Filters</span>
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle dark mode"
              className="w-8 h-8 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" aria-hidden="true" /> : <Moon className="w-4 h-4" aria-hidden="true" />}
            </button>
          </div>
        </header>

        {/* Mobile Sample Badge Strip */}
        {dataset.audit.isBundledSample && (
          <div className="lg:hidden px-4 py-1.5 bg-light-tertiary-container text-light-on-tertiary-container dark:bg-dark-tertiary-container dark:text-dark-on-tertiary-container border-b border-accent-amber/40 flex items-center justify-between text-[11px] font-medium no-print">
            <span className="inline-flex items-center gap-1.5">
              <FlaskConical className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Sample (synthetic) data
            </span>
            <span className="tabular-nums">{filteredCount.toLocaleString()} postings</span>
          </div>
        )}

        {/* Mobile Collapsible Filter Drawer */}
        {mobileFiltersOpen && (
          <section className="lg:hidden bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-b border-light-outline-variant dark:border-dark-outline-variant px-4 py-4 flex flex-col gap-3 no-print">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">Global Filters</span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="text-xs font-medium text-light-primary dark:text-dark-primary cursor-pointer"
                >
                  Reset
                </button>
                <button
                  type="button"
                  aria-label="Close filters"
                  onClick={() => setMobileFiltersOpen(false)}
                  className="text-light-on-surface-variant dark:text-dark-on-surface-variant cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <select
                aria-label="Location filter"
                value={filters.location}
                onChange={(e) => onChangeFilters({ ...filters, location: e.target.value })}
                className="w-full rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-xs py-2 px-3"
              >
                <option value="all">All Locations ({dataset.allLocations.length})</option>
                {dataset.allLocations.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
              <select
                aria-label="Role filter"
                value={filters.role}
                onChange={(e) => onChangeFilters({ ...filters, role: e.target.value })}
                className="w-full rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-xs py-2 px-3"
              >
                <option value="all">All Roles ({dataset.allRoles.length})</option>
                {dataset.allRoles.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              {EXP_LEVELS.map((lvl) => {
                const active = filters.experience.includes(lvl.id);
                return (
                  <button
                    key={lvl.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleExperience(lvl.id)}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary'
                        : 'bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant border border-light-outline-variant dark:border-dark-outline-variant'
                    }`}
                  >
                    {lvl.short}
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  From
                </span>
                <input
                  type="date"
                  value={filters.dateStart}
                  min={dataset.audit.dateMin}
                  max={dataset.audit.dateMax}
                  onChange={(e) => onChangeFilters({ ...filters, dateStart: e.target.value })}
                  className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-xs py-1.5 px-2.5"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  To
                </span>
                <input
                  type="date"
                  value={filters.dateEnd}
                  min={dataset.audit.dateMin}
                  max={dataset.audit.dateMax}
                  onChange={(e) => onChangeFilters({ ...filters, dateEnd: e.target.value })}
                  className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-xs py-1.5 px-2.5"
                />
              </label>
            </div>
          </section>
        )}

        {/* Desktop Top Utility Bar */}
        <header className="hidden lg:flex h-16 px-6 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-b border-light-outline-variant dark:border-dark-outline-variant items-center justify-between gap-6 no-print">
          <div className="relative w-80 max-w-full">
            <Search
              className="w-4 h-4 text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchText}
              onFocus={() => setSearchOpen(true)}
              onBlur={() => setTimeout(() => setSearchOpen(false), 160)}
              onChange={(e) => {
                setSearchText(e.target.value);
                setSearchOpen(true);
              }}
              aria-label="Search skills, roles, or locations"
              placeholder="Search skills, roles, or locations..."
              className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary"
            />
            {searchOpen && searchResults.length > 0 && (
              <div className="absolute left-0 right-0 mt-1.5 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant shadow-lg py-1.5 z-50">
                {searchResults.map((res, idx) => (
                  <button
                    key={`${res.type}-${res.label}-${idx}`}
                    type="button"
                    onMouseDown={res.action}
                    className="w-full px-3.5 py-2 flex items-center justify-between text-left hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition-colors cursor-pointer"
                  >
                    <span className="text-sm font-medium text-light-on-surface dark:text-dark-on-surface">
                      {res.label}
                    </span>
                    <span className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      {res.type} · {res.meta}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onOpenCompare}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-xs font-semibold hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Compare Skills</span>
            </button>

            <span
              role="status"
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 border ${
                dataset.audit.isBundledSample
                  ? 'bg-light-tertiary-container text-light-on-tertiary-container border-accent-amber/40 dark:bg-dark-tertiary-container dark:text-dark-on-tertiary-container'
                  : 'bg-light-secondary-container text-light-on-secondary-container border-accent-teal/40 dark:bg-dark-secondary-container dark:text-dark-on-secondary-container'
              }`}
            >
              <FlaskConical className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {dataset.audit.isBundledSample ? 'Sample (synthetic) data' : 'Custom CSV uploaded'}
              </span>
            </span>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle dark mode"
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-light-surface-container-lowest text-light-on-surface-variant border border-light-outline-variant dark:bg-dark-surface-container dark:text-dark-on-surface-variant dark:border-dark-outline-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high transition-colors shrink-0 cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" aria-hidden="true" /> : <Moon className="w-4 h-4" aria-hidden="true" />}
            </button>
          </div>
        </header>

        {/* Desktop Global Filter Slicer Bar */}
        <section
          aria-label="Global Filters"
          className="hidden lg:flex bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-b border-light-outline-variant dark:border-dark-outline-variant px-6 py-3 flex-wrap items-center justify-between gap-3 no-print"
        >
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Location
              </span>
              <select
                value={filters.location}
                onChange={(e) => onChangeFilters({ ...filters, location: e.target.value })}
                className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-xs font-medium text-light-on-surface dark:text-dark-on-surface py-1.5 pl-2.5 pr-7 focus:outline-none focus:ring-2 focus:ring-light-primary cursor-pointer"
              >
                <option value="all">All Locations ({dataset.allLocations.length})</option>
                {dataset.allLocations.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Role
              </span>
              <select
                value={filters.role}
                onChange={(e) => onChangeFilters({ ...filters, role: e.target.value })}
                className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-xs font-medium text-light-on-surface dark:text-dark-on-surface py-1.5 pl-2.5 pr-7 focus:outline-none focus:ring-2 focus:ring-light-primary cursor-pointer"
              >
                <option value="all">All Roles ({dataset.allRoles.length})</option>
                {dataset.allRoles.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex items-center gap-1.5" role="group" aria-label="Experience Level">
              <span className="text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Level
              </span>
              <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant">
                {EXP_LEVELS.map((lvl) => {
                  const active = filters.experience.includes(lvl.id);
                  return (
                    <button
                      key={lvl.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleExperience(lvl.id)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                      }`}
                    >
                      {lvl.short}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Dates
              </span>
              <input
                type="date"
                aria-label="Start date"
                value={filters.dateStart}
                min={dataset.audit.dateMin}
                max={dataset.audit.dateMax}
                onChange={(e) => onChangeFilters({ ...filters, dateStart: e.target.value })}
                className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-xs py-1.5 px-2 focus:outline-none focus:ring-2 focus:ring-light-primary"
              />
              <span className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">–</span>
              <input
                type="date"
                aria-label="End date"
                value={filters.dateEnd}
                min={dataset.audit.dateMin}
                max={dataset.audit.dateMax}
                onChange={(e) => onChangeFilters({ ...filters, dateEnd: e.target.value })}
                className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-xs py-1.5 px-2 focus:outline-none focus:ring-2 focus:ring-light-primary"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-container dark:text-dark-on-surface dark:border-dark-outline-variant text-xs font-medium hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset filters</span>
          </button>
        </section>

        {/* Active Page Content */}
        <main className="flex-1 p-4 md:p-6 flex flex-col gap-6 max-w-[1440px] w-full mx-auto">
          {children}
        </main>

        {/* Persistent Footer showing data source, period, and number of postings */}
        <footer className="w-full border-t border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-4 md:px-6 py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
          <div className="flex flex-wrap items-center gap-2">
            <span>
              <strong className="text-light-on-surface dark:text-dark-on-surface">Data source:</strong>{' '}
              {dataset.audit.sourceLabel}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="text-light-on-surface dark:text-dark-on-surface">Period:</strong> {periodLabel}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              <strong className="text-light-on-surface dark:text-dark-on-surface">Postings shown:</strong>{' '}
              {filteredCount.toLocaleString()} of {dataset.audit.cleanCount.toLocaleString()} clean ({dataset.audit.rawCount.toLocaleString()} raw)
            </span>
          </div>
          <span className="font-semibold text-light-tertiary dark:text-dark-tertiary">
            {dataset.audit.isBundledSample
              ? 'Sample (synthetic) data — not a real study finding'
              : 'User-provided CSV dataset'}
          </span>
        </footer>
      </div>

      {/* Mobile Fixed Bottom Nav Bar (horizontally scrollable for all 10 pages) */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-16 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center overflow-x-auto px-1 no-print"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeRoute === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-1 h-full min-w-[64px] px-2 shrink-0 cursor-pointer transition-colors ${
                active
                  ? 'text-light-primary dark:text-dark-primary'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
            >
              <Icon className="w-[17px] h-[17px]" aria-hidden="true" />
              <span className="text-[10px] font-medium whitespace-nowrap">{item.mobileLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
