import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DashboardShell } from './components/DashboardShell';
import { SkillComparisonDrawer } from './components/SkillComparisonDrawer';
import { Tooltip } from './components/Tooltip';
import { ColumnMapping, FilterState, ProcessedDataset, RouteId, TooltipState } from './types';
import { applyGlobalFilters, runCleaningAndExtraction } from './utils/etlPipeline';
import { DataMethodView } from './views/DataMethodView';
import { LearningRoadmapView } from './views/LearningRoadmapView';
import { LocationView } from './views/LocationView';
import { OverviewView } from './views/OverviewView';
import { RoleExperienceView } from './views/RoleExperienceView';
import { SalaryView } from './views/SalaryView';
import { SkillBundlesView } from './views/SkillBundlesView';
import { SkillGapView } from './views/SkillGapView';
import { SkillRankingView } from './views/SkillRankingView';
import { SkillTrendsView } from './views/SkillTrendsView';

const VALID_ROUTES: RouteId[] = [
  'overview',
  'skill-ranking',
  'role-experience',
  'location',
  'salary',
  'skill-gap',
  'skill-trends',
  'skill-bundles',
  'learning-roadmap',
  'data-method',
];

function getInitialRoute(): RouteId {
  const hash = window.location.hash.replace('#', '') as RouteId;
  if (VALID_ROUTES.includes(hash)) return hash;
  return 'overview';
}

function getInitialTheme(): boolean {
  try {
    return localStorage.getItem('skillscope-theme') === 'dark';
  } catch {
    return false;
  }
}

export default function App() {
  const [route, setRoute] = useState<RouteId>(getInitialRoute);
  const [isDark, setIsDark] = useState<boolean>(getInitialTheme);
  const [dataset, setDataset] = useState<ProcessedDataset | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const rawPostingsRef = useRef<string>('');
  const rawSkillsRef = useRef<string>('');
  const postingsNameRef = useRef<string>('job_postings_raw.csv');
  const skillsNameRef = useRef<string>('skills_dictionary.csv');
  const groundTruthRef = useRef<string>('');
  const columnMappingRef = useRef<ColumnMapping | undefined>(undefined);
  const licenceRef = useRef<string>('Synthetic sample (testing only — no external licence)');

  const [filters, setFilters] = useState<FilterState>({
    location: 'all',
    role: 'all',
    experience: ['Entry', 'Mid', 'Senior'],
    dateStart: '',
    dateEnd: '',
  });
  const [selectedSkillName, setSelectedSkillName] = useState<string>('SQL');
  const [isCompareOpen, setIsCompareOpen] = useState<boolean>(false);
  const [compareSkillA, setCompareSkillA] = useState<string>('SQL');
  const [compareSkillB, setCompareSkillB] = useState<string>('Python');
  const [tooltip, setTooltip] = useState<TooltipState>({
    visible: false,
    text: '',
    x: 0,
    y: 0,
  });
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const loadBundledData = useCallback(async () => {
    try {
      setLoadError(null);
      const [postingsRes, skillsRes] = await Promise.all([
        fetch('/data/job_postings_raw.csv'),
        fetch('/data/skills_dictionary.csv'),
      ]);
      if (!postingsRes.ok || !skillsRes.ok) {
        throw new Error('Could not fetch bundled CSV datasets.');
      }
      const [postingsText, skillsText] = await Promise.all([
        postingsRes.text(),
        skillsRes.text(),
      ]);
      rawPostingsRef.current = postingsText;
      rawSkillsRef.current = skillsText;
      postingsNameRef.current = 'job_postings_raw.csv';
      skillsNameRef.current = 'skills_dictionary.csv';
      groundTruthRef.current = '';
      columnMappingRef.current = undefined;
      licenceRef.current = 'Synthetic sample (testing only — no external licence)';

      const processed = runCleaningAndExtraction(
        postingsText,
        skillsText,
        'job_postings_raw.csv + skills_dictionary.csv (Sample synthetic data)',
        true
      );
      setDataset(processed);
      setFilters({
        location: 'all',
        role: 'all',
        experience: ['Entry', 'Mid', 'Senior'],
        dateStart: processed.audit.dateMin,
        dateEnd: processed.audit.dateMax,
      });
      if (processed.skillsDict.length > 0) {
        setSelectedSkillName(processed.skillsDict[0].skill_name);
        setCompareSkillA(processed.skillsDict[0].skill_name);
        if (processed.skillsDict.length > 1) {
          setCompareSkillB(processed.skillsDict[1].skill_name);
        }
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load CSV data.');
    }
  }, []);

  useEffect(() => {
    loadBundledData();
  }, [loadBundledData]);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('skillscope-theme', isDark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [isDark]);

  useEffect(() => {
    const onHashChange = () => {
      setRoute(getInitialRoute());
      setTooltip({ visible: false, text: '', x: 0, y: 0 });
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 2600);
    return () => clearTimeout(t);
  }, [toastMsg]);

  const navigate = useCallback((nextRoute: RouteId) => {
    setRoute(nextRoute);
    setTooltip({ visible: false, text: '', x: 0, y: 0 });
    window.location.hash = nextRoute;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleUploadCsvs = useCallback(
    (payload: {
      postingsText?: string;
      skillsText?: string;
      groundTruthText?: string;
      postingsFileName?: string;
      skillsFileName?: string;
      columnMapping?: ColumnMapping;
      licence?: string;
    }) => {
      if (payload.postingsText !== undefined) {
        rawPostingsRef.current = payload.postingsText;
        if (payload.postingsFileName) postingsNameRef.current = payload.postingsFileName;
        if (payload.columnMapping) columnMappingRef.current = payload.columnMapping;
      }
      if (payload.skillsText !== undefined) {
        rawSkillsRef.current = payload.skillsText;
        if (payload.skillsFileName) skillsNameRef.current = payload.skillsFileName;
      }
      if (payload.groundTruthText !== undefined) {
        groundTruthRef.current = payload.groundTruthText;
      }
      if (payload.licence !== undefined) {
        licenceRef.current = payload.licence;
      }

      const isCustom =
        Boolean(payload.postingsText) ||
        Boolean(payload.skillsText) ||
        !dataset?.audit.isBundledSample;

      const label = `${postingsNameRef.current} + ${skillsNameRef.current}${
        isCustom ? ' (Uploaded CSV)' : ' (Sample synthetic data)'
      }`;

      const processed = runCleaningAndExtraction(
        rawPostingsRef.current,
        rawSkillsRef.current,
        label,
        !isCustom,
        groundTruthRef.current || undefined,
        columnMappingRef.current,
        isCustom ? licenceRef.current : 'Synthetic sample (testing only — no external licence)'
      );

      setDataset(processed);
      if (processed.skillsDict.length > 0) {
        const names = new Set(processed.skillsDict.map((s) => s.skill_name));
        if (!names.has(selectedSkillName)) setSelectedSkillName(processed.skillsDict[0].skill_name);
        if (!names.has(compareSkillA)) setCompareSkillA(processed.skillsDict[0].skill_name);
        if (!names.has(compareSkillB) && processed.skillsDict.length > 1) {
          setCompareSkillB(processed.skillsDict[1].skill_name);
        }
      }
      setFilters({
        location: 'all',
        role: 'all',
        experience: ['Entry', 'Mid', 'Senior'],
        dateStart: processed.audit.dateMin,
        dateEnd: processed.audit.dateMax,
      });
      setToastMsg(`Pipeline complete: ${processed.audit.cleanCount.toLocaleString()} clean postings`);
    },
    [dataset?.audit.isBundledSample, selectedSkillName, compareSkillA, compareSkillB]
  );

  const openCompareSkills = useCallback(
    (skillA?: string, skillB?: string) => {
      if (!dataset || dataset.skillsDict.length === 0) return;
      const available = dataset.skillsDict.map((s) => s.skill_name);
      const nextA = skillA && available.includes(skillA) ? skillA : compareSkillA;
      let nextB = skillB && available.includes(skillB) ? skillB : compareSkillB;
      if (nextB === nextA) {
        nextB = available.find((name) => name !== nextA) ?? nextA;
      }
      setCompareSkillA(nextA);
      setCompareSkillB(nextB);
      setTooltip({ visible: false, text: '', x: 0, y: 0 });
      setIsCompareOpen(true);
    },
    [dataset, compareSkillA, compareSkillB]
  );

  const resetFilters = useCallback(() => {
    if (!dataset) return;
    setFilters({
      location: 'all',
      role: 'all',
      experience: ['Entry', 'Mid', 'Senior'],
      dateStart: dataset.audit.dateMin,
      dateEnd: dataset.audit.dateMax,
    });
  }, [dataset]);

  const filteredPostings = useMemo(() => {
    if (!dataset) return [];
    return applyGlobalFilters(dataset.postings, filters);
  }, [dataset, filters]);

  if (loadError) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-light-surface text-light-on-surface">
        <div className="max-w-md w-full bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 text-center flex flex-col gap-3">
          <h1 className="text-lg font-semibold">Unable to load dataset</h1>
          <p className="text-sm text-light-on-surface-variant">{loadError}</p>
          <button
            type="button"
            onClick={loadBundledData}
            className="px-4 py-2 rounded-lg bg-light-primary text-light-on-primary text-sm font-medium cursor-pointer"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!dataset) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="w-8 h-8 rounded-full border-2 border-light-primary border-t-transparent animate-spin" />
          <p className="text-sm font-medium">Cleaning CSV postings &amp; extracting skills in browser…</p>
        </div>
      </div>
    );
  }

  return (
    <>
      <DashboardShell
        activeRoute={route}
        onNavigate={navigate}
        dataset={dataset}
        filters={filters}
        filteredCount={filteredPostings.length}
        onChangeFilters={setFilters}
        onResetFilters={resetFilters}
        onSelectSkill={setSelectedSkillName}
        onOpenCompare={() => openCompareSkills(selectedSkillName)}
        isDark={isDark}
        onToggleTheme={() => setIsDark((prev) => !prev)}
      >
        {route === 'overview' && (
          <OverviewView
            dataset={dataset}
            postings={filteredPostings}
            onResetFilters={resetFilters}
            onNavigate={navigate}
            onSelectSkill={setSelectedSkillName}
            onTooltip={setTooltip}
            onNotify={setToastMsg}
          />
        )}
        {route === 'skill-ranking' && (
          <SkillRankingView
            dataset={dataset}
            postings={filteredPostings}
            onResetFilters={resetFilters}
            selectedSkillName={selectedSkillName}
            onSelectSkill={setSelectedSkillName}
            onCompareSkill={openCompareSkills}
            onTooltip={setTooltip}
            onNotify={setToastMsg}
          />
        )}
        {route === 'role-experience' && (
          <RoleExperienceView
            dataset={dataset}
            postings={filteredPostings}
            onResetFilters={resetFilters}
            onTooltip={setTooltip}
            onNotify={setToastMsg}
          />
        )}
        {route === 'location' && (
          <LocationView
            dataset={dataset}
            postings={filteredPostings}
            filters={filters}
            onChangeFilters={setFilters}
            onResetFilters={resetFilters}
            onTooltip={setTooltip}
            onNotify={setToastMsg}
          />
        )}
        {route === 'salary' && (
          <SalaryView
            postings={filteredPostings}
            onResetFilters={resetFilters}
            onTooltip={setTooltip}
            onNotify={setToastMsg}
          />
        )}
        {route === 'skill-gap' && (
          <SkillGapView
            dataset={dataset}
            postings={filteredPostings}
            onResetFilters={resetFilters}
            onTooltip={setTooltip}
            onNotify={setToastMsg}
          />
        )}
        {route === 'skill-trends' && (
          <SkillTrendsView
            dataset={dataset}
            postings={filteredPostings}
            onResetFilters={resetFilters}
            onTooltip={setTooltip}
            onNotify={setToastMsg}
          />
        )}
        {route === 'skill-bundles' && (
          <SkillBundlesView
            dataset={dataset}
            postings={filteredPostings}
            onResetFilters={resetFilters}
            onComparePair={(a, b) => openCompareSkills(a, b)}
            onTooltip={setTooltip}
            onNotify={setToastMsg}
          />
        )}
        {route === 'learning-roadmap' && (
          <LearningRoadmapView
            dataset={dataset}
            postings={filteredPostings}
            onResetFilters={resetFilters}
            onNotify={setToastMsg}
          />
        )}
        {route === 'data-method' && (
          <DataMethodView
            dataset={dataset}
            onUploadCsvs={handleUploadCsvs}
            onResetToSample={() => {
              loadBundledData();
              setToastMsg('Restored bundled synthetic sample CSVs');
            }}
            onNotify={setToastMsg}
          />
        )}
      </DashboardShell>

      <SkillComparisonDrawer
        isOpen={isCompareOpen}
        onClose={() => setIsCompareOpen(false)}
        dataset={dataset}
        postings={filteredPostings}
        skillAName={compareSkillA}
        skillBName={compareSkillB}
        onChangeSkillA={setCompareSkillA}
        onChangeSkillB={setCompareSkillB}
        onResetFilters={resetFilters}
        onTooltip={setTooltip}
        onNotify={setToastMsg}
      />

      <Tooltip tooltip={tooltip} />

      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-6 right-4 lg:right-6 z-50 px-4 py-2.5 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-sm font-medium shadow-md no-print"
        >
          {toastMsg}
        </div>
      )}
    </>
  );
}
