import { useRef, type ReactNode } from 'react';
import { motion, useReducedMotion, useScroll, useSpring, useTransform } from 'framer-motion';

export function LandingMotionGraphic({ variant = 'ledger' }: { variant?: 'ledger' | 'conversation' | 'payments' }) {
  const ref = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const lift = useSpring(useTransform(scrollYProgress, [0, 1], [26, -26]), { stiffness: 80, damping: 30 });
  const draw = useSpring(useTransform(scrollYProgress, [.05, .72], [.1, 1]), { stiffness: 65, damping: 26 });
  return <div ref={ref} className={`landing-motion-graphic is-${variant}`} aria-hidden="true">
    <motion.svg viewBox="0 0 1440 720" fill="none" preserveAspectRatio="xMidYMid slice" style={{ y: reducedMotion ? 0 : lift }}>
      {variant === 'ledger' ? <>
        <g className="landing-graphic-grid"><path d="M0 120H1440M0 240H1440M0 360H1440M0 480H1440M0 600H1440M120 0V720M360 0V720M600 0V720M840 0V720M1080 0V720M1320 0V720" /></g>
        <motion.path className="landing-graphic-flow" d="M-30 590H180Q240 590 240 530V450Q240 400 300 400H520Q580 400 580 340V290Q580 240 640 240H970Q1030 240 1030 180V160Q1030 110 1090 110H1470" style={{ pathLength: reducedMotion ? 1 : draw }} />
        <g className="landing-graphic-nodes"><circle cx="240" cy="450" r="8" /><circle cx="580" cy="290" r="8" /><circle cx="1030" cy="160" r="8" /></g>
      </> : variant === 'conversation' ? <>
        <g className="landing-graphic-grid"><circle cx="1120" cy="360" r="190" /><circle cx="1120" cy="360" r="275" /><circle cx="1120" cy="360" r="360" /></g>
        <motion.path className="landing-graphic-flow" d="M-40 610H310Q370 610 370 550V520Q370 460 430 460H700Q760 460 760 400V320Q760 260 820 260H1470" style={{ pathLength: reducedMotion ? 1 : draw }} />
        <g className="landing-graphic-nodes"><circle cx="370" cy="520" r="8" /><circle cx="760" cy="320" r="8" /></g>
      </> : <>
        <g className="landing-graphic-grid"><path d="M0 180H1440M0 360H1440M0 540H1440" /><circle cx="720" cy="360" r="260" /><circle cx="720" cy="360" r="350" /></g>
        <motion.path className="landing-graphic-flow" d="M-40 540C240 540 280 180 530 180S890 540 1140 540S1340 180 1480 180" style={{ pathLength: reducedMotion ? 1 : draw }} />
        <g className="landing-graphic-nodes"><circle cx="300" cy="360" r="8" /><circle cx="720" cy="360" r="8" /><circle cx="1140" cy="540" r="8" /></g>
      </>}
    </motion.svg>
  </div>;
}

export function LandingScrollLift({ children, className = '' }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const lift = useSpring(useTransform(scrollYProgress, [0, 1], [18, -18]), { stiffness: 80, damping: 30 });
  const angle = useTransform(scrollYProgress, [0, 1], [-1.5, 1.5]);
  return <div ref={ref} className={className}><motion.div style={reducedMotion ? undefined : { y: lift, rotate: angle }}>{children}</motion.div></div>;
}
