import { motion, useReducedMotion } from 'framer-motion';

export function CategoryFill({ value, color, label }: { value: number; color: string; label: string }) {
  const reducedMotion = useReducedMotion();
  return <div className="budget-fill-track" role="img" aria-label={label}>
    <motion.div className="budget-fill" initial={reducedMotion ? false : { width: 0 }} animate={{ width: `${Math.max(0, Math.min(100, value))}%` }} transition={{ duration: reducedMotion ? 0 : 0.45, ease: 'easeOut' }} style={{ backgroundColor: color }} />
  </div>;
}
