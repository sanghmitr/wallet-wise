import { useEffect, useRef } from 'react';
import { MaterialIcon } from '@/components/ui/MaterialIcon';
import type { CategorySort } from '@/utils/budget-analytics';

const options: Array<{ value: CategorySort; label: string }> = [
  { value: 'highest', label: 'Highest spend' },
  { value: 'lowest', label: 'Lowest spend' },
  { value: 'name', label: 'Name A–Z' },
];
export function BudgetSort({ value, onChange }: { value: CategorySort; onChange: (value: CategorySort) => void }) {
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const dismiss = (event: PointerEvent) => {
      if (menu.current && !menu.current.contains(event.target as Node)) menu.current.open = false;
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && menu.current?.open) {
        menu.current.open = false;
        menu.current.querySelector('summary')?.focus();
      }
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('keydown', escape);
    };
  }, []);
  return <details ref={menu} className="budget-sort">
    <summary aria-label={`Sort categories: ${options.find((option) => option.value === value)?.label}`}><MaterialIcon name="sort" className="text-[19px]" /><span>{options.find((option) => option.value === value)?.label}</span></summary>
    <div>{options.map((option) => <button key={option.value} type="button" aria-pressed={option.value === value} onClick={(event) => { onChange(option.value); event.currentTarget.closest('details')?.removeAttribute('open'); }}><span>{option.label}</span>{option.value === value && <MaterialIcon name="check" className="text-[18px]" />}</button>)}</div>
  </details>;
}
