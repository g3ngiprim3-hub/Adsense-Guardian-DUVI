import React from 'react';
import { CheckCircle2, Loader2, AlertCircle, X, ArrowRight } from 'lucide-react';
import { getUiCopy } from '../data/uiTranslations';
import { Language } from '../types';

interface MarketUpdateDialogProps {
  visible: boolean;
  status: 'loading' | 'success' | 'error';
  message: string;
  updatedCount?: number;
  onClose: () => void;
  onViewUpdates: () => void;
  language?: Language;
}

export const MarketUpdateDialog: React.FC<MarketUpdateDialogProps> = ({
  visible,
  status,
  message,
  updatedCount,
  onClose,
  onViewUpdates,
  language = 'es',
}) => {
  if (!visible) return null;
  const ui = getUiCopy(language).marketDialog;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-24 right-4 z-50 w-[min(360px,calc(100vw-2rem))] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg p-4 animate-view-in"
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 shrink-0">
          {status === 'loading' && <Loader2 size={18} className="text-guardian-600 dark:text-guardian-400 animate-spin" />}
          {status === 'success' && <CheckCircle2 size={18} className="text-emerald-600 dark:text-emerald-400" />}
          {status === 'error' && <AlertCircle size={18} className="text-amber-600 dark:text-amber-400" />}
        </div>

        <div className="flex-1 min-w-0">
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
            obteniendo updates de optimizacion empresarial sobre adsense
          </h4>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
            {message}
            {status === 'success' && typeof updatedCount === 'number' && updatedCount > 0
              ? ` (${updatedCount} ${ui.savedCount})`
              : ''}
          </p>

          {status === 'success' && (
            <button
              type="button"
              onClick={onViewUpdates}
              className="mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-guardian-600 dark:text-guardian-400 hover:underline cursor-pointer"
            >
              <span>{ui.viewUpdates}</span>
              <ArrowRight size={13} />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label={ui.closeAria}
          className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
        >
          <X size={15} />
        </button>
      </div>
    </div>
  );
};
