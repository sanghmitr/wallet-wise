import { useEffect, useRef, useState, type FocusEvent, type PointerEvent } from 'react';
import { useInView, useReducedMotion } from 'framer-motion';

export function useRotatingPreview<T extends string>(values: readonly T[], initial: T, interval = 7000) {
  const ref = useRef<HTMLDivElement>(null);
  const visible = useInView(ref, { amount: .25 });
  const reducedMotion = useReducedMotion();
  const [value, setValue] = useState<T>(initial);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pageVisible, setPageVisible] = useState(() => document.visibilityState === 'visible');

  useEffect(() => {
    const update = () => setPageVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);

  useEffect(() => {
    if (!visible || !pageVisible || reducedMotion !== false || paused || hovered || focused || values.length < 2) return;
    const timer = window.setTimeout(() => setValue(values[(values.indexOf(value) + 1) % values.length]), interval);
    return () => window.clearTimeout(timer);
  }, [value, values, interval, visible, pageVisible, reducedMotion, paused, hovered, focused]);

  return {
    ref, value, setValue, paused, togglePaused: () => setPaused((current) => !current),
    showRotationControl: reducedMotion === false,
    interactionProps: {
      onPointerEnter: (event: PointerEvent<HTMLDivElement>) => { if (event.pointerType === 'mouse') setHovered(true); },
      onPointerLeave: () => setHovered(false),
      onFocusCapture: () => setFocused(true),
      onBlurCapture: (event: FocusEvent<HTMLDivElement>) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false); },
    },
  };
}
