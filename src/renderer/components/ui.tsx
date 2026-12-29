import { type ButtonHTMLAttributes, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { Icon } from './icons';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'create' | 'demo' | 'danger';

// Color says what a button does: pink is the main action, green adds, yellow is demo data, red removes.
const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-accent on-accent hover:bg-accent/85',
  secondary: 'border border-line bg-surface-2 text-ink hover:border-accent/60',
  ghost: 'text-muted hover:bg-surface-2 hover:text-ink',
  create: 'border border-success/40 text-success hover:bg-success/10',
  demo: 'border border-warning/40 text-warning hover:bg-warning/10',
  danger: 'border border-danger/40 text-danger hover:bg-danger/10',
};

export function Button({
  variant = 'secondary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  return (
    <button
      type="button"
      className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-[10px] px-3.5 py-2 font-medium transition disabled:cursor-default disabled:opacity-45 ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-xs font-medium text-muted">
        {label}
      </label>
      {children(id)}
      {hint && <span className="text-[11px] leading-4 text-muted/80">{hint}</span>}
    </div>
  );
}

export function TextField({
  label,
  hint,
  value,
  onChange,
  type = 'text',
  placeholder,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  type?: 'text' | 'password' | 'time' | 'number' | 'date';
  placeholder?: string;
}) {
  return (
    <Field label={label} hint={hint}>
      {(id) => (
        <input
          id={id}
          className="field"
          type={type}
          value={value}
          placeholder={placeholder}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </Field>
  );
}

export function Select<T extends string | number>({
  value,
  options,
  onChange,
  label,
  id,
  className = '',
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  label: string;
  id?: string;
  className?: string;
}) {
  return (
    <select
      id={id}
      aria-label={label}
      className={`field cursor-pointer ${className}`}
      value={value}
      onChange={(event) => {
        const chosen = options.find((option) => String(option.value) === event.target.value);
        if (chosen) {
          onChange(chosen.value);
        }
      }}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-[11px] border border-line bg-surface p-0.5">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={`cursor-pointer rounded-[9px] px-3 py-1.5 text-xs font-medium transition ${
            option.value === value ? 'bg-accent on-accent' : 'text-muted hover:text-ink'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

const SUCCESS_VISIBLE_MS = 4000;

interface NoticeProps {
  tone: 'success' | 'error' | 'info';
  children: ReactNode;
  /** Adds a close button. A success message also closes by itself; errors stay until closed. */
  onClose?: () => void;
}

export function Notice({ tone, children, onClose }: NoticeProps) {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    if (tone !== 'success') {
      return;
    }
    const timer = setTimeout(() => close.current?.(), SUCCESS_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [tone, children]);

  const styles = {
    success: ['border-success/30 bg-success/10 text-success', 'check'],
    error: ['border-danger/30 bg-danger/10 text-danger', 'alert'],
    info: ['border-accent/30 bg-accent/10 text-ink', 'info'],
  } as const;
  const [classes, icon] = styles[tone];
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`flex gap-2 rounded-xl border px-3 py-2 ${classes}`}>
      <Icon name={icon} className="mt-0.5 shrink-0" />
      <div className="selectable min-w-0 flex-1 break-words">{children}</div>
      {onClose && (
        <button type="button" aria-label="Dismiss message" className="cursor-pointer self-start" onClick={onClose}>
          <Icon name="close" />
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 px-6 py-8 text-center">
      <div className="font-semibold">{title}</div>
      {children && <div className="max-w-sm text-muted">{children}</div>}
    </div>
  );
}

function useEscape(onEscape: () => void) {
  useEffect(() => {
    const listener = (event: KeyboardEvent) => event.key === 'Escape' && onEscape();
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, [onEscape]);
}

/** A question-mark style hint that shows as soon as it is hovered or focused. */
export function InfoTip({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span className="group/tip relative inline-flex shrink-0">
      <button type="button" aria-label={label} className="cursor-help rounded-full text-muted hover:text-ink">
        <Icon name="info" size={14} />
      </button>
      <span
        role="tooltip"
        className="invisible absolute top-full -left-24 z-30 mt-2 w-64 rounded-xl border border-line bg-surface-2 px-3 py-2 text-xs leading-5 font-normal text-ink shadow-xl group-focus-within/tip:visible group-hover/tip:visible"
      >
        {children}
      </span>
    </span>
  );
}

/** A panel that slides in from the right. */
export function Drawer({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEscape(onClose);
  return (
    <div className="covers-window fixed inset-0 z-50 flex justify-end bg-black/55" onClick={onClose}>
      <aside
        role="dialog"
        aria-label={title}
        className="flex h-full w-[560px] max-w-full flex-col border-l border-line bg-surface shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="window-drag flex items-center justify-between gap-4 border-b border-line px-5 py-4">
          <h2 className="text-base font-semibold">{title}</h2>
          <Button variant="ghost" aria-label="Close" className="!px-2" onClick={onClose}>
            <Icon name="close" />
          </Button>
        </header>
        <div className="min-h-0 flex-1 overflow-auto p-5">{children}</div>
      </aside>
    </div>
  );
}

/** A button that asks once more before doing something that cannot be undone. */
export function ConfirmButton({
  label,
  confirmLabel,
  onConfirm,
  disabled,
}: {
  label: string;
  confirmLabel: string;
  onConfirm: () => void;
  disabled?: boolean;
}) {
  const [isArmed, setArmed] = useState(false);

  useEffect(() => {
    if (!isArmed) {
      return;
    }
    const timer = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(timer);
  }, [isArmed]);

  return (
    <Button
      variant="danger"
      disabled={disabled}
      onClick={() => {
        if (isArmed) {
          onConfirm();
        }
        setArmed(!isArmed);
      }}
    >
      <Icon name="trash" />
      {isArmed ? confirmLabel : label}
    </Button>
  );
}
