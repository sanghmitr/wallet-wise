import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

export function ViewTransition({ children, viewKey, id, labelledBy, className = '' }: { children: ReactNode; viewKey: string; id?: string; labelledBy?: string; className?: string }) {
  const reducedMotion = useReducedMotion();
  return <motion.div key={viewKey} id={id} role={labelledBy ? 'tabpanel' : undefined} aria-labelledby={labelledBy} className={className}
    initial={reducedMotion ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reducedMotion ? 0 : 0.2, ease: 'easeOut' }}>{children}</motion.div>;
}
