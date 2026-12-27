import { useEffect, useRef, type ReactNode } from "react";
export function AccountDialog({
  label,
  children,
  onClose,
}: {
  label: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const controls = () =>
    Array.from(
      container.current?.querySelectorAll<HTMLElement>(
        'button:not(:disabled),input:not(:disabled),textarea:not(:disabled),summary,a[href],[tabindex="0"]',
      ) ?? [],
    );
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    controls()[0]?.focus();
    return () => previous?.focus();
  }, []);
  return (
    <div
      ref={container}
      className="account-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={label}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          onClose();
        }
        if (event.key === "Tab") {
          const focusable = controls(),
            first = focusable[0],
            last = focusable.at(-1);
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last?.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first?.focus();
          }
        }
      }}
    >
      {children}
    </div>
  );
}
