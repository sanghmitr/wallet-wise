import { useId } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { MaterialIcon } from '@/components/ui/MaterialIcon';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useRotatingPreview } from './useRotatingPreview';
import { PreviewRotationControl } from './PreviewRotationControl';

const examples = {
  add: {
    prompt: 'I spent 240 on coffee using Personal UPI.',
    reply: 'Added a Food & Dining expense for ₹240.00.',
    heading: 'Expense added',
    title: 'Coffee', amount: '₹240.00', detail: 'Food & Dining · Personal UPI', icon: 'check_circle',
  },
  summary: {
    prompt: 'How much did I spend on food this month?',
    reply: 'Your Food & Dining expenses total ₹1,500.00 this month, across 3 transactions.',
    heading: 'Food & Dining · This month',
    title: '3 matching expenses', amount: '₹1,500.00', detail: 'Based on your logged expenses', icon: 'receipt_long',
  },
  budget: {
    prompt: 'Which budgets are close to the limit?',
    reply: 'Rent & Utilities has reached its ₹12,000 monthly limit.',
    heading: 'Budget check',
    title: 'Rent & Utilities', amount: '100% used', detail: '₹12,000 spent of ₹12,000', icon: 'query_stats',
  },
} as const;
const chatModes = ['add', 'summary', 'budget'] as const;

export function LandingChatDemo() {
  const rotation = useRotatingPreview(chatModes, 'add');
  const { value: mode, setValue: setMode } = rotation;
  const reducedMotion = useReducedMotion();
  const id = useId().replace(/:/g, '');
  const example = examples[mode];
  const entrance = reducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 9 };
  return <div ref={rotation.ref} {...rotation.interactionProps} className="landing-chat-demo" id="ai-demo">
    <div className="landing-chat-header"><span className="landing-chat-avatar"><MaterialIcon name="forum" filled className="text-[21px]" /></span><div><strong>Wallet Wise AI</strong><span>Add expenses. Ask questions.</span></div>{rotation.showRotationControl && <PreviewRotationControl paused={rotation.paused} onToggle={rotation.togglePaused} />}</div>
    <div className="landing-chat-modes"><SegmentedControl label="AI features" value={mode} onChange={(value) => setMode(value as keyof typeof examples)} options={[{ value: 'add', label: 'Add expense' }, { value: 'summary', label: 'Ask AI' }, { value: 'budget', label: 'Budget check' }]} panelId={`ai-example-${id}`} /></div>
    <div className="landing-chat-stage" id={`ai-example-${id}`} role="tabpanel" aria-labelledby={`ai-example-${id}-tab-${mode}`}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={mode} className="landing-chat-conversation" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reducedMotion ? 0 : .16 }}>
          <motion.div className="landing-chat-user" initial={entrance} animate={{ opacity: 1, y: 0 }} transition={{ duration: reducedMotion ? 0 : .45, ease: [.22, 1, .36, 1] }}>{example.prompt}</motion.div>
          <motion.div className="landing-chat-answer" initial={entrance} animate={{ opacity: 1, y: 0 }} transition={{ duration: reducedMotion ? 0 : .5, delay: reducedMotion ? 0 : .24, ease: [.22, 1, .36, 1] }}>
            <span className="landing-chat-reply-label"><MaterialIcon name="forum" className="text-[16px]" />Wallet Wise</span><p>{example.reply}</p>
          </motion.div>
          <motion.div className={`landing-chat-result is-${mode}`} initial={entrance} animate={{ opacity: 1, y: 0 }} transition={{ duration: reducedMotion ? 0 : .5, delay: reducedMotion ? 0 : .42, ease: [.22, 1, .36, 1] }}>
            <span className="landing-chat-result-label"><MaterialIcon name={example.icon} className="text-[16px]" />{example.heading}</span><div><strong>{example.title}</strong><strong>{example.amount}</strong></div><span>{example.detail}</span>
          </motion.div>
        </motion.div>
      </AnimatePresence>
    </div>
  </div>;
}
