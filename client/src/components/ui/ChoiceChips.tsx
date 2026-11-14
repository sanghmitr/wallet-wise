import { MaterialIcon } from './MaterialIcon';

interface ChoiceChipsProps {
  label: string;
  value: string;
  options: Array<{ value: string; label: string; icon?: string }>;
  onChange: (value: string) => void;
  wrap?: boolean;
  disabled?: boolean;
  hideLabel?: boolean;
}

export function ChoiceChips({ label, value, options, onChange, wrap = false, disabled, hideLabel = false }: ChoiceChipsProps) {
  return (
    <fieldset className="min-w-0">
      <legend className={hideLabel ? 'sr-only' : 'mb-2 text-xs font-medium text-on-surface-variant'}>{label}</legend>
      <div className={wrap ? 'flex flex-wrap gap-2' : 'choice-scroll flex gap-2 overflow-x-auto pb-2'}>
        {options.map((option) => (
          <button key={option.value} type="button" aria-pressed={value === option.value}
            disabled={disabled} onClick={() => onChange(option.value)}
            className={`choice-chip ${value === option.value ? 'is-selected' : ''}`}>
            {option.icon && <MaterialIcon name={option.icon} className="text-[18px]" />}
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
