import { useEffect, useRef, type ReactNode } from 'react';
import { MaterialIcon } from './MaterialIcon';

export function EditorSheet({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog?.open) dialog?.showModal();
    if (!open && dialog?.open) dialog.close();
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, [open]);
  return <dialog ref={ref} className="editor-sheet" aria-label={title} onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <header className="flex items-center justify-between border-b border-outline-variant px-4 py-2"><h2 className="text-lg font-semibold">{title}</h2><button type="button" onClick={onClose} className="ledger-icon-button" aria-label={`Close ${title}`}><MaterialIcon name="close" /></button></header>
    <div className="editor-sheet-content">{children}</div>
  </dialog>;
}
