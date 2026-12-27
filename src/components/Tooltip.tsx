import { TooltipState } from '../types';

interface TooltipProps {
  tooltip: TooltipState;
}

export function Tooltip({ tooltip }: TooltipProps) {
  if (!tooltip.visible || !tooltip.text) return null;

  return (
    <div
      role="tooltip"
      className="pointer-events-none fixed z-[60] max-w-xs px-3 py-1.5 rounded-lg bg-light-on-surface text-light-surface dark:bg-dark-surface-container-highest dark:text-dark-on-surface text-xs font-medium shadow-md leading-snug transition-opacity duration-100"
      style={{
        left: Math.min(window.innerWidth - 332, Math.max(12, tooltip.x + 14)),
        top: Math.max(12, tooltip.y - 42),
      }}
    >
      {tooltip.text}
    </div>
  );
}
