import { FormEvent, useState } from 'react';
import { AlertTriangle, HelpCircle, Search } from 'lucide-react';
import { CleanPosting, ProcessedDataset } from '../types';
import { answerDataQuestion, AskDataAnswer } from '../utils/advancedAnalytics';

interface AskTheDataCardProps {
  dataset: ProcessedDataset;
  postings: CleanPosting[];
}

const SAMPLE_QUESTIONS = [
  'What skills does a Data Analyst in Pune need?',
  'Top skills for a Senior Data Scientist in Bengaluru',
  'Entry level BI Analyst salary and skills',
  'Data Engineer in Remote',
];

export function AskTheDataCard({ dataset, postings }: AskTheDataCardProps) {
  const [query, setQuery] = useState('');
  const [answer, setAnswer] = useState<AskDataAnswer | null>(null);

  const runQuery = (text: string) => {
    setQuery(text);
    setAnswer(
      answerDataQuestion(text, postings, dataset.skillsDict, dataset.allRoles, dataset.allLocations)
    );
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    runQuery(query);
  };

  return (
    <section
      aria-label="Ask the data"
      className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-4"
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <HelpCircle className="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true" />
          <div>
            <h2 className="text-base font-semibold">Ask the Data</h2>
            <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Deterministic lookup using only the loaded dataset — parses role, city, and experience level directly from your question.
            </p>
          </div>
        </div>
      </header>

      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search
            className="w-4 h-4 text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder='Try: "What skills does a Data Analyst in Pune need?"'
            aria-label="Ask a question about the loaded dataset"
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-sm focus:outline-none focus:ring-2 focus:ring-light-primary"
          />
        </div>
        <button
          type="submit"
          className="px-4 py-2 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-xs font-semibold hover:opacity-95 transition-opacity whitespace-nowrap cursor-pointer"
        >
          Answer from data
        </button>
      </form>

      <div className="flex flex-wrap gap-1.5 no-print">
        {SAMPLE_QUESTIONS.map((sq) => (
          <button
            key={sq}
            type="button"
            onClick={() => runQuery(sq)}
            className="px-2.5 py-1 rounded-md border border-light-outline-variant/70 dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-primary hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors cursor-pointer"
          >
            {sq}
          </button>
        ))}
      </div>

      {answer && (
        <div className="p-4 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant flex flex-col gap-3">
          {!answer.canAnswer ? (
            <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <strong className="text-light-on-surface dark:text-dark-on-surface">Cannot answer from this dataset:</strong>{' '}
              {answer.reason}
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span>
                  Matched filters:{' '}
                  <strong>{answer.parsed.role ?? 'Any role'}</strong> ·{' '}
                  <strong>{answer.parsed.location ?? 'Any location'}</strong> ·{' '}
                  <strong>{answer.parsed.level ?? 'Any level'}</strong>
                </span>
                <span className="font-semibold tabular-nums">
                  {answer.matchingPostings} posting{answer.matchingPostings === 1 ? '' : 's'} behind this answer
                </span>
              </div>

              {answer.topSkills.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {answer.topSkills.map((sk) => (
                    <div
                      key={sk.skillName}
                      className="p-3 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/60 dark:border-dark-outline-variant flex flex-col gap-1"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold">{sk.skillName}</span>
                        <span className="tabular-nums font-bold text-light-primary dark:text-dark-primary">
                          {sk.pct}%
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-highest overflow-hidden">
                        <div
                          className="h-full bg-brand-blue dark:bg-dark-primary rounded-sm"
                          style={{ width: `${Math.min(100, sk.pct)}%` }}
                        />
                      </div>
                      <span className="text-[11px] tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {sk.count} of {answer.matchingPostings} postings
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  No dictionary skills were detected inside those {answer.matchingPostings} matching postings.
                </p>
              )}

              {answer.salary && (answer.parsed.asksSalary || answer.salary.count > 0) && (
                <div className="pt-2 border-t border-light-outline-variant/60 dark:border-dark-outline-variant text-xs flex flex-wrap items-center justify-between gap-2 tabular-nums">
                  <span>
                    Disclosed salary midpoint:{' '}
                    <strong>
                      {answer.salary.avgMidpointLpa !== null
                        ? `₹${answer.salary.avgMidpointLpa.toFixed(1)} LPA`
                        : 'No disclosed salaries'}
                    </strong>{' '}
                    (n = {answer.salary.count})
                  </span>
                  {answer.salary.count > 0 && answer.salary.isLowSample && (
                    <span className="inline-flex items-center gap-1 text-accent-amber dark:text-dark-tertiary font-semibold">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      Low sample size: indicative only
                    </span>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
