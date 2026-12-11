import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { CheckIcon, XIcon } from './icons.js';

export interface ToastItem {
  id: number;
  message: string;
  tone?: 'success' | 'info' | 'warning';
}

export function useToasts() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const pushToast = useCallback((message: string, tone: ToastItem['tone'] = 'success') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-1), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3000);
  }, []);
  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);
  return { toasts, pushToast, dismissToast };
}

export function ToastStack({ toasts, onDismiss }: { toasts: ToastItem[]; onDismiss: (id: number) => void }) {
  if (toasts.length === 0) return null;
  return (
    <div className="gf-toast-stack" aria-live="polite" aria-label="Notifications">
      {toasts.map((toast) => (
        <div key={toast.id} className={`gf-toast gf-toast--${toast.tone ?? 'success'}`} role="status">
          <span className="gf-toast-icon" aria-hidden="true"><CheckIcon size={14} /></span>
          <span>{toast.message}</span>
          <button type="button" className="gf-toast-close" aria-label="Dismiss notification" onClick={() => onDismiss(toast.id)}>
            <XIcon size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}

export function ModalDialog({
  open,
  title,
  subtitle,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pressedOutsideRef = useRef(false);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') dialog.showModal();
        else dialog.setAttribute('open', '');
      }
    } else if (dialog.open) {
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className="gf-modal-dialog"
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClose={onClose}
      onPointerDown={(event) => {
        if (typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype) return;
        const rect = event.currentTarget.getBoundingClientRect();
        pressedOutsideRef.current = event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
      }}
      onPointerUp={(event) => {
        if (typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype) return;
        const rect = event.currentTarget.getBoundingClientRect();
        const outside = event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
        if (pressedOutsideRef.current && outside) onClose();
        pressedOutsideRef.current = false;
      }}
    >
      {open && (
        <div className="gf-modal-content">
          <div className="gf-modal-head">
            <div>
              <h1 id={titleId}>{title}</h1>
              {subtitle && <p className="gf-card-sub">{subtitle}</p>}
            </div>
            <button type="button" className="gf-circle-icon-btn gf-circle-icon-btn--sm" aria-label="Close popup" onClick={onClose}>
              <XIcon size={16} />
            </button>
          </div>
          <div className="gf-modal-body">{children}</div>
        </div>
      )}
    </dialog>
  );
}
