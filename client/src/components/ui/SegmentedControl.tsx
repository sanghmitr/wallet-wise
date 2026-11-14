import { useId, useRef } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

interface SegmentedControlProps {
  label: string;
  value: string;
  options: ReadonlyArray<{ value: string; label: string }>;
  onChange: (value: string) => void;
  panelId?: string;
}

export function SegmentedControl({ label, value, options, onChange, panelId }: SegmentedControlProps) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();
  return <div ref={ref} className="budget-tabs" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }} role={panelId ? 'tablist' : 'group'} aria-label={label}>
    {options.map((option, index) => <button key={option.value} type="button"
      id={panelId ? `${panelId}-tab-${option.value}` : undefined}
      role={panelId ? 'tab' : undefined} aria-selected={panelId ? value === option.value : undefined}
      aria-pressed={panelId ? undefined : value === option.value} aria-controls={panelId}
      tabIndex={panelId && value !== option.value ? -1 : 0}
      onClick={() => onChange(option.value)} onKeyDown={(event) => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : options.length - 1)) % options.length;
        onChange(options[next].value);
        ref.current?.querySelectorAll('button')[next]?.focus();
      }}>
      {value === option.value && <motion.span className="budget-tab-active" layoutId={`segment-${id}`} transition={reducedMotion ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 36 }} />}
      <span className="relative">{option.label}</span>
    </button>)}
  </div>;
}
