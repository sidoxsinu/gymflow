import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { CheckIcon } from './icons.js';

export interface ToastItem {
  id: number;
  message: string;
  tone?: 'success' | 'info' | 'warning';
}

export function useToasts() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const pushToast = useCallback((message: string, tone: ToastItem['tone'] = 'success') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3200);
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
            ×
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
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="gf-modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="gf-modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="gf-modal-head">
          <div>
            <h2>{title}</h2>
            {subtitle && <p className="gf-card-sub">{subtitle}</p>}
          </div>
          <button type="button" className="gf-btn gf-btn--secondary gf-btn--sm" aria-label="Close popup" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="gf-modal-body">{children}</div>
      </div>
    </div>
  );
}
