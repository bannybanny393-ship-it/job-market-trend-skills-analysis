import { FilterX } from 'lucide-react';

interface EmptyStateProps {
  onReset: () => void;
  title?: string;
  description?: string;
}

export function EmptyState({
  onReset,
  title = 'No job postings match these filters',
  description = 'Try broadening your location, role, or experience level selection to view market trends.',
}: EmptyStateProps) {
  return (
    <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-12 text-center flex flex-col items-center justify-center gap-4">
      <div className="w-12 h-12 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant">
        <FilterX className="w-6 h-6" aria-hidden="true" />
      </div>
      <h2 className="text-xl font-semibold text-light-on-surface dark:text-dark-on-surface">
        {title}
      </h2>
      <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-md">
        {description}
      </p>
      <button
        type="button"
        onClick={onReset}
        className="px-4 py-2 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-sm font-medium hover:opacity-90 transition-opacity cursor-pointer"
      >
        Reset filters
      </button>
    </div>
  );
}
