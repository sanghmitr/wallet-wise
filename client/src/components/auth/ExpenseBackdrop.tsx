export function ExpenseBackdrop() {
  return <div className="landing-expense-backdrop" aria-hidden="true">
    <svg viewBox="0 0 1600 850" preserveAspectRatio="xMidYMax slice" fill="none">
      <g className="landing-ledger-lines" stroke="currentColor" strokeWidth="1"><path d="M0 580H1600M0 640H1600M0 700H1600M0 760H1600M120 520V850M360 520V850M600 520V850M840 520V850M1080 520V850M1320 520V850M1560 520V850" /></g>
      <g className="landing-receipt-art" transform="translate(45 420) rotate(-12 110 160)"><path d="M0 0H220V310L198 296L176 310L154 296L132 310L110 296L88 310L66 296L44 310L22 296L0 310Z" fill="var(--expense-paper)" stroke="currentColor" strokeWidth="2" /><circle cx="110" cy="58" r="25" stroke="currentColor" strokeWidth="2" /><text x="110" y="68" textAnchor="middle" fill="currentColor" fontSize="31" fontFamily="Sora, sans-serif">₹</text><path d="M32 112H188M32 143H124M158 143H188M32 171H111M158 171H188M32 199H130M158 199H188M32 231H188" stroke="currentColor" strokeWidth="2" /><path d="M32 260H90M132 260H188" stroke="currentColor" strokeWidth="5" /></g>
      <g className="landing-card-art" transform="translate(1310 490) rotate(12 130 80)"><rect width="260" height="165" rx="14" fill="var(--expense-paper)" stroke="currentColor" strokeWidth="2" /><rect y="35" width="260" height="24" fill="currentColor" opacity=".12" /><rect x="24" y="86" width="34" height="27" rx="5" stroke="currentColor" strokeWidth="2" /><path d="M25 136H122" stroke="currentColor" strokeWidth="3" /><circle cx="213" cy="128" r="13" stroke="currentColor" strokeWidth="2" /><circle cx="230" cy="128" r="13" stroke="currentColor" strokeWidth="2" /></g>
      <g className="landing-coin-art" transform="translate(1230 735)"><circle r="47" fill="var(--expense-paper)" stroke="currentColor" strokeWidth="2" /><circle r="38" stroke="currentColor" /><text y="15" textAnchor="middle" fill="currentColor" fontSize="45" fontFamily="Sora, sans-serif">₹</text></g>
    </svg>
  </div>;
}
