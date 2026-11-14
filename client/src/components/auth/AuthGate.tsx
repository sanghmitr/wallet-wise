import { useEffect, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Github, Linkedin, Mail } from 'lucide-react';
import { MaterialIcon } from '@/components/ui/MaterialIcon';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useAppData } from '@/store/AppDataContext';
import { LandingChatDemo } from './LandingChatDemo';
import { ExpenseBackdrop } from './ExpenseBackdrop';
import { useRotatingPreview } from './useRotatingPreview';
import { PreviewRotationControl } from './PreviewRotationControl';
import { LandingMotionGraphic, LandingScrollLift } from './LandingMotionGraphic';
import '@/styles/landing.css';

interface AuthGateProps {
  bootstrapError: string | null;
  onGoogleSignIn: () => Promise<void>;
  onContinueAsGuest: () => Promise<void>;
  onOpenWallet?: () => void;
}

function Reveal({ children, className = '', delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const reducedMotion = useReducedMotion();
  return <motion.div className={className} initial={reducedMotion ? false : { opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: .12 }} transition={{ duration: reducedMotion ? 0 : .75, delay: reducedMotion ? 0 : delay, ease: [.22, 1, .36, 1] }}>{children}</motion.div>;
}

function Brand() {
  return <span className="landing-brand"><span><MaterialIcon name="account_balance_wallet" filled className="text-[19px]" /></span>Wallet Wise</span>;
}

const exampleExpenses = [
  { icon: 'shopping_bag', title: 'Weekly groceries', meta: 'Groceries · Everyday card', amount: '₹2,480.00' },
  { icon: 'restaurant', title: 'Dinner with friends', meta: 'Food & Dining · UPI', amount: '₹1,500.00' },
  { icon: 'directions_transit', title: 'Metro recharge', meta: 'Travel · UPI', amount: '₹500.00' },
];
const productViews = ['transactions', 'budgets', 'payments'] as const;

function ProductPreview() {
  const rotation = useRotatingPreview(productViews, 'transactions', 8000);
  const { value: view, setValue: setView } = rotation;
  const reducedMotion = useReducedMotion();
  return <div ref={rotation.ref} {...rotation.interactionProps} className="landing-product-preview" id="product">
    <div className="landing-preview-top"><Brand />{rotation.showRotationControl && <PreviewRotationControl paused={rotation.paused} onToggle={rotation.togglePaused} />}</div>
    <div className="landing-preview-layout">
      <aside className="landing-preview-nav" aria-hidden="true"><span className="selected"><MaterialIcon name="dashboard" />Home</span><span><MaterialIcon name="query_stats" />Budgets</span><span><MaterialIcon name="account_balance_wallet" />Payments</span><span><MaterialIcon name="person" />Profile</span><span className="landing-preview-add"><MaterialIcon name="add" />Add expense</span></aside>
      <div className="landing-preview-content">
        <div className="landing-preview-title"><h2>Your month, at a glance.</h2><span>November</span></div>
        <div className="landing-preview-summary"><div><span>Total spent</span><strong>₹16,480<span>.00</span></strong></div><div><span>Monthly budget left</span><strong>₹7,520<span>.00</span></strong><span className="landing-demo-track"><i /></span></div></div>
        <SegmentedControl label="Explore Wallet Wise" value={view} onChange={(value) => setView(value as typeof productViews[number])} options={[{ value: 'transactions', label: 'Transactions' }, { value: 'budgets', label: 'Budgets' }, { value: 'payments', label: 'Payments' }]} panelId="landing-demo" />
        <div id="landing-demo" role="tabpanel" aria-labelledby={`landing-demo-tab-${view}`} className="landing-demo-stage"><AnimatePresence mode="wait" initial={false}><motion.div className="landing-demo-body" key={view} initial={reducedMotion ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: reducedMotion ? 0 : -4 }} transition={{ duration: reducedMotion ? 0 : .25, ease: [.22, 1, .36, 1] }}>
          {view === 'transactions' ? <><p className="landing-demo-date">Recent expenses</p>{exampleExpenses.map((expense) => <div className="landing-demo-expense" key={expense.title}><span><MaterialIcon name={expense.icon} className="text-[18px]" /></span><div><strong>{expense.title}</strong><span>{expense.meta}</span></div><strong>{expense.amount}</strong></div>)}</> : view === 'budgets' ? <><p className="landing-demo-date">Category limits</p>{[{ name: 'Rent & Utilities', spent: '₹12,000', limit: '₹12,000', width: '100%' }, { name: 'Groceries', spent: '₹2,480', limit: '₹5,000', width: '50%' }, { name: 'Food & Dining', spent: '₹1,500', limit: '₹4,000', width: '38%' }].map((item) => <div className="landing-demo-budget" key={item.name}><span>{item.name}<strong>{item.spent}</strong></span><i><i style={{ width: item.width }} /></i><span>of {item.limit}</span></div>)}</> : <><p className="landing-demo-date">Payment methods</p>{[{ icon: 'credit_card', name: 'Everyday card', amount: '₹14,480', detail: 'Credit card · Closes 20th' }, { icon: 'qr_code_2', name: 'Personal UPI', amount: '₹2,000', detail: 'UPI' }, { icon: 'payments', name: 'Cash wallet', amount: '₹0', detail: 'Cash' }].map((item) => <div className="landing-demo-expense" key={item.name}><span><MaterialIcon name={item.icon} className="text-[18px]" /></span><div><strong>{item.name}</strong><span>{item.detail}</span></div><strong>{item.amount}</strong></div>)}</>}
        </motion.div></AnimatePresence></div>
      </div>
    </div>
    <div className="landing-preview-bottom"><span><i />A calmer view of everyday spending</span></div>
  </div>;
}

export function AuthGate({ bootstrapError, onGoogleSignIn, onContinueAsGuest, onOpenWallet }: AuthGateProps) {
  const { settings, setThemePreference } = useAppData();
  const [scrolled, setScrolled] = useState(false);
  const [pending, setPending] = useState<'google' | 'guest' | null>(null);
  const [signInError, setSignInError] = useState<string | null>(null);
  const isDark = settings.theme === 'dark';
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 40);
    update(); window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);
  async function enter(mode: 'google' | 'guest') {
    if (pending) return;
    setPending(mode); setSignInError(null);
    try { await (mode === 'google' ? onGoogleSignIn() : onContinueAsGuest()); }
    catch { setSignInError('Couldn’t sign in. Please try again.'); }
    finally { setPending(null); }
  }
  return <div className="landing" id="top">
    <a className="landing-skip" href="#main">Skip to content</a>
    <header className={`landing-header ${scrolled ? 'is-scrolled' : ''}`}>
      <div className="landing-nav"><a href="#top" aria-label="Wallet Wise home"><Brand /></a><nav aria-label="Website navigation"><a href="#assistant">AI assistant</a><a href="#features">Expense tracking</a><a href="#questions">Questions</a></nav><div className="landing-nav-actions"><button type="button" className="landing-theme" aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'} onClick={() => setThemePreference(isDark ? 'light' : 'dark')}><MaterialIcon name={isDark ? 'light_mode' : 'dark_mode'} className="text-[20px]" /></button><a className="landing-button landing-button-small" href="#cta">Get started<MaterialIcon name="arrow_outward" className="text-[16px]" /></a></div></div>
    </header>
    <main id="main">
      <section className="landing-hero" aria-labelledby="landing-title">
        <ExpenseBackdrop />
        <div className="landing-hero-layout">
          <Reveal className="landing-hero-copy"><p className="landing-kicker landing-ai-kicker"><MaterialIcon name="forum" className="text-[17px]" />AI-powered expense tracking</p><h1 id="landing-title">Track expenses.<br /><span>Add them with AI.</span></h1><p>Tell the assistant what you spent, or add it yourself. Ask questions about your spending and keep budgets, cards, UPI, and cash in one place.</p><div className="landing-hero-actions"><a className="landing-button" href="#cta">Try Wallet Wise<MaterialIcon name="arrow_forward" className="text-[18px]" /></a><a className="landing-text-link" href="#ai-demo">See AI in action<MaterialIcon name="south" className="text-[17px]" /></a></div><ul className="landing-hero-capabilities"><li><MaterialIcon name="edit_note" className="text-[17px]" />Log expenses</li><li><MaterialIcon name="forum" className="text-[17px]" />Ask AI</li><li><MaterialIcon name="query_stats" className="text-[17px]" />Track budgets</li></ul></Reveal>
          <Reveal className="landing-hero-chat" delay={.12}><LandingChatDemo /></Reveal>
        </div>
        <div className="landing-hero-caption"><span>Your expenses, connected to a conversation.</span><a href="#features">Explore expense tracking<MaterialIcon name="south" className="text-[15px]" /></a></div>
      </section>
      <section className="landing-section" id="features">
        <LandingMotionGraphic />
        <Reveal className="landing-section-heading"><h2>From “I spent”<br />to an organized expense.</h2><p>Add expenses with a message or the manual form. Your categories, payment methods, and budgets stay connected to the same ledger.</p></Reveal>
        <div className="landing-features">
          <Reveal delay={0}><article><span className="landing-feature-number">01 / Add an expense</span><h3>A message, or a simple form.</h3><p>Let AI record a purchase from your message, or enter the amount, category, and payment method yourself.</p><div className="landing-feature-visual is-ledger" aria-label="Manual expense entry"><span className="landing-mini-label">Manual entry is always available</span><div className="landing-manual-entry"><span>Amount</span><strong>₹240.00</strong><dl><div><dt>Category</dt><dd><MaterialIcon name="restaurant" className="text-[14px]" />Food & Dining</dd></div><div><dt>Payment method</dt><dd><MaterialIcon name="qr_code_2" className="text-[14px]" />Personal UPI</dd></div></dl><span className="landing-manual-save"><MaterialIcon name="add" className="text-[16px]" />Add expense</span></div><span className="landing-mini-label">Your choice. One expense ledger.</span></div></article></Reveal>
          <Reveal delay={.08}><article><span className="landing-feature-number">02 / Make a plan</span><h3>A little structure. More freedom.</h3><p>Set category limits and see what’s left, without the spreadsheet ritual.</p><div className="landing-feature-visual is-budget" aria-label="Monthly budget"><span className="landing-mini-label">Room for what matters</span><div className="landing-mini-budget"><MaterialIcon name="spa" className="text-[25px]" /><span>Monthly budget left</span><strong>₹7,520</strong><div className="landing-mini-budget-bars" aria-hidden="true">{Array.from({ length: 28 }, (_, index) => <i key={index} className={index < 19 ? 'used' : ''} />)}</div><div><span>₹16,480 spent</span><span>₹24,000 limit</span></div></div><span className="landing-mini-label">A plan you can actually see.</span></div></article></Reveal>
          <Reveal delay={.16}><article><span className="landing-feature-number">03 / See the whole</span><h3>Every way you pay. Together.</h3><p>Follow each card, UPI account, and cash wallet, including card closing dates.</p><div className="landing-feature-visual is-payments" aria-label="Payment methods"><span className="landing-mini-label">Your methods. Your names.</span><div className="landing-mini-card"><MaterialIcon name="credit_card" className="text-[25px]" /><span>Everyday card</span><strong>₹14,480</strong><span>Logged spending this month</span><div><span>Statement closes</span><strong>20th</strong></div></div><span className="landing-mini-label">No card numbers needed.</span></div></article></Reveal>
        </div>
      </section>
      <section className="landing-everyday" id="assistant">
        <LandingMotionGraphic variant="conversation" />
        <div className="landing-everyday-inner"><Reveal className="landing-everyday-copy"><p className="landing-kicker landing-ai-kicker"><MaterialIcon name="forum" className="text-[17px]" />Meet your expense assistant</p><h2>Ask your expenses.<br />Get a straight answer.</h2><p>Find a spending total without hunting through transactions. Ask about a category, a payment method, or a card’s billing cycle.</p><ul className="landing-ai-questions"><li><MaterialIcon name="edit_note" className="text-[18px]" /><span>“I spent 240 on coffee using Personal UPI.”</span></li><li><MaterialIcon name="search" className="text-[18px]" /><span>“Show Everyday card expenses for this billing cycle.”</span></li><li><MaterialIcon name="query_stats" className="text-[18px]" /><span>“Which budgets are close to the limit?”</span></li></ul><a className="landing-text-link" href="#cta">Start with your first expense<MaterialIcon name="arrow_forward" className="text-[18px]" /></a></Reveal><LandingScrollLift className="landing-phone-wrap"><Reveal delay={.1}><div className="landing-phone landing-ai-phone"><div className="landing-phone-camera" /><div className="landing-phone-brand"><Brand /></div><span className="landing-phone-label"><MaterialIcon name="forum" className="text-[17px]" />AI assistant</span><div className="landing-phone-query">How much did I spend on food this month?</div><div className="landing-phone-response"><MaterialIcon name="forum" className="text-[19px]" /><p>Your Food & Dining expenses total <strong>₹1,500.00</strong> this month, across 3 transactions.</p></div><div className="landing-phone-total"><span>Food & Dining · This month</span><strong>₹1,500.00</strong><span>3 matching expenses</span></div><div className="landing-phone-composer"><span>Ask about your spending…</span><MaterialIcon name="arrow_upward" className="text-[17px]" /></div></div></Reveal></LandingScrollLift></div>
      </section>
      <section className="landing-section landing-product-section"><LandingMotionGraphic /><Reveal className="landing-section-heading"><h2>AI chat, with your<br />whole expense picture.</h2><p>Your conversations connect to the expenses, category budgets, and payment methods you manage in Wallet Wise.</p></Reveal><Reveal className="landing-preview-wrap"><ProductPreview /></Reveal></section>
      <section className="landing-section landing-methods"><LandingMotionGraphic variant="payments" /><Reveal><p className="landing-kicker">Made for the way you already pay.</p><h2>Different pockets.<br />One clear picture.</h2><div className="landing-method-types">{[{ icon: 'credit_card', label: 'Credit cards' }, { icon: 'credit_card', label: 'Debit cards' }, { icon: 'qr_code_2', label: 'UPI' }, { icon: 'payments', label: 'Cash' }].map((item) => <span key={item.label}><MaterialIcon name={item.icon} className="text-[23px]" />{item.label}</span>)}</div><p>Give each method a nickname. Log your expenses.<br className="landing-desktop-break" /> No bank connection or sensitive card details required.</p></Reveal></section>
      <section className="landing-section landing-questions" id="questions"><Reveal><h2>A few things to know.</h2><div>{[{ q: 'Can I add an expense through AI chat?', a: 'Yes. Describe the amount, what you bought, and the payment method in a message. The assistant adds it to your expense ledger. You can also use the manual expense form.' }, { q: 'Does Wallet Wise connect to my bank?', a: 'No. You record expenses yourself and identify payment methods by nickname. Wallet Wise does not need your card number or bank login.' }, { q: 'Can I try it without a Google account?', a: 'Yes. Choose guest access below to explore the app without signing in with Google.' }, { q: 'Can I use it on my phone?', a: 'Yes. Wallet Wise is designed for iPhone and Android, and can be added to your home screen as a progressive web app.' }].map((item) => <details key={item.q}><summary>{item.q}<MaterialIcon name="add" className="text-[20px]" /></summary><p>{item.a}</p></details>)}</div></Reveal></section>
      <section className="landing-cta" id="cta"><LandingMotionGraphic variant="conversation" /><Reveal><p className="landing-kicker">An expense tracker you can talk to.</p><h2>Start tracking expenses.<br /><span>Let AI help with the details.</span></h2><p>Add your first expense with a message, or use the manual form.</p>{(bootstrapError || signInError) && <div className="landing-auth-error" role="alert">{bootstrapError || signInError}</div>}<div className="landing-sign-in">{onOpenWallet ? <button type="button" className="landing-button" onClick={onOpenWallet}>Open my wallet<MaterialIcon name="arrow_forward" className="text-[18px]" /></button> : <><button type="button" className="landing-button" onClick={() => void enter('google')} disabled={Boolean(pending)}><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M21.8 12.2c0-.7-.1-1.4-.2-2.1H12v4h5.5a4.7 4.7 0 0 1-2 3.1v2.6h3.3c2-1.8 3-4.5 3-7.6ZM12 22c2.8 0 5.1-.9 6.8-2.5l-3.3-2.6a6.2 6.2 0 0 1-9.2-3.2H2.9v2.6A10 10 0 0 0 12 22ZM6.3 13.7a6 6 0 0 1 0-3.4V7.7H2.9a10 10 0 0 0 0 8.6l3.4-2.6ZM12 6c1.5 0 2.8.5 3.8 1.5l2.9-2.9A9.6 9.6 0 0 0 12 2a10 10 0 0 0-9.1 5.7l3.4 2.6A6 6 0 0 1 12 6Z" /></svg>{pending === 'google' ? 'Opening Google…' : 'Continue with Google'}</button><button type="button" className="landing-button landing-button-outline" onClick={() => void enter('guest')} disabled={Boolean(pending)}>{pending === 'guest' ? 'Opening Wallet Wise…' : 'Try guest access'}<MaterialIcon name="arrow_forward" className="text-[18px]" /></button></>}</div></Reveal></section>
    </main>
    <footer className="landing-footer" id="footer">
      <div className="landing-footer-inner">
        <div className="landing-footer-grid">
          <div className="landing-footer-about">
            <a href="#top" aria-label="Wallet Wise home"><Brand /></a>
            <p>AI-powered expense tracking. Add purchases, ask about your spending, and manage budgets and payment methods in one place.</p>
            <div className="landing-footer-socials">
              <a href="https://github.com/sanghmitr" target="_blank" rel="noopener noreferrer"><Github size={16} aria-hidden="true" />GitHub<span className="sr-only"> (opens in a new tab)</span></a>
              <a href="https://www.linkedin.com/in/sanghmitr/" target="_blank" rel="noopener noreferrer"><Linkedin size={16} aria-hidden="true" />LinkedIn<span className="sr-only"> (opens in a new tab)</span></a>
            </div>
          </div>
          <nav className="landing-footer-column" aria-label="Footer navigation">
            <h2>Explore Wallet Wise</h2>
            <a href="#features">The product</a>
            <a href="#product">Product preview</a>
            <a href="#questions">Questions</a>
            <a href="#cta">Get started</a>
          </nav>
          <div className="landing-footer-column landing-footer-contact">
            <h2>Get in touch</h2>
            <p className="landing-footer-author">Sanghmitra Tamrakar</p>
            <a href="mailto:sanghmitra.tamrakar@gmail.com"><Mail size={16} aria-hidden="true" /><span>sanghmitra.tamrakar@gmail.com</span></a>
          </div>
        </div>
        <div className="landing-footer-bottom">
          <p>© {new Date().getFullYear()} Sanghmitra Tamrakar. All rights reserved.</p>
          <a href="#top">Back to top<MaterialIcon name="north" className="text-[16px]" /></a>
        </div>
      </div>
    </footer>
  </div>;
}
