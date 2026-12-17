import { useId, useRef, useEffect, type ReactNode } from "react";
import { X, LoaderCircle } from "lucide-react";
export function Tabs<T extends string>({
  items,
  active,
  onSelect,
  label,
}: {
  items: readonly T[];
  active: T;
  onSelect: (tab: T) => void;
  label: string;
}) {
  const id = useId();
  return (
    <div role="tablist" aria-label={label} className="tabs">
      {items.map((name, i) => (
        <button
          role="tab"
          id={id + i}
          type="button"
          aria-selected={active === name}
          tabIndex={active === name ? 0 : -1}
          key={name}
          onClick={() => onSelect(name)}
          onKeyDown={(e) => {
            const target = (
              {
                ArrowLeft: i - 1,
                ArrowRight: i + 1,
                Home: 0,
                End: items.length - 1,
              } as Record<string, number>
            )[e.key];
            if (target === undefined) return;
            e.preventDefault();
            const j = (target + items.length) % items.length;
            document.getElementById(id + j)?.focus();
            onSelect(items[j]);
          }}
        >
          {name}
        </button>
      ))}
    </div>
  );
}
export function Dialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog aria-label={title} ref={ref} onCancel={close}>
      <header className="row">
        <h2>{title}</h2>
        <button className="icon push" title="Close" onClick={close}>
          <X />
        </button>
      </header>
      {children}
    </dialog>
  );
}
export function Loading({ children }: { children: ReactNode }) {
  return (
    <div className="row muted" role="status">
      <LoaderCircle className="spin" />
      {children}
    </div>
  );
}
export function Notice({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="notice error">
      {children}
    </p>
  );
}
export const display = (n: number | null, unit = "") =>
  n == null ? "—" : Number(n.toFixed(1)) + unit;
export const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);
