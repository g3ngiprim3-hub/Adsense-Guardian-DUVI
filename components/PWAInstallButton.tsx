import React, { useState } from 'react';
import { CheckCircle2, Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { getUiCopy } from '../data/uiTranslations';
import { Language } from '../types';

interface PWAInstallButtonProps {
  compact?: boolean;
  showWhenInstalled?: boolean;
  language?: Language;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  showWhenInstalled = false,
  language = 'es',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const ui = getUiCopy(language).topbar;

  if (isInstalled) {
    if (!showWhenInstalled) return null;
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs font-medium text-emerald-700 dark:text-emerald-300 whitespace-nowrap shrink-0">
        <CheckCircle2 size={14} />
        <span>{ui.appInstalled}</span>
      </span>
    );
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className={
          compact
            ? 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-guardian-600 hover:bg-guardian-700 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer'
            : 'inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-guardian-600 hover:bg-guardian-700 text-white text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer'
        }
      >
        <Download size={compact ? 14 : 15} />
        <span>{ui.installApp}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label={ui.pwaTitle}
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-guardian-600 text-white flex items-center justify-center shrink-0">
                  <Smartphone size={18} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {ui.pwaTitle}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {ui.pwaSubtitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label={ui.pwaClose}
              >
                <X size={16} />
              </button>
            </div>

            {isIOS ? (
              <div className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
                <p>{ui.pwaIosIntro}</p>
                <ol className="list-decimal list-inside space-y-1.5 text-xs sm:text-sm">
                  <li className="flex items-center gap-1.5">
                    <span>{ui.pwaIosStep1a}</span>
                    <Share size={14} className="text-guardian-600 dark:text-guardian-400 inline shrink-0" />
                    <strong>{ui.pwaIosStep1b}</strong>
                    <span>{ui.pwaIosStep1c}</span>
                  </li>
                  <li>
                    {ui.pwaIosStep2a} <strong>{ui.pwaIosStep2b}</strong>.
                  </li>
                  <li>
                    {ui.pwaIosStep3a} <strong>{ui.pwaIosStep3b}</strong> {ui.pwaIosStep3c}
                  </li>
                </ol>
              </div>
            ) : (
              <div className="space-y-2.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                <p>{ui.pwaDesktopIntro}</p>
                <ul className="list-disc list-inside space-y-1.5">
                  <li>{ui.pwaDesktopTip1}</li>
                  <li>{ui.pwaDesktopTip2}</li>
                </ul>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-sm font-medium text-slate-800 dark:text-slate-200 transition-colors cursor-pointer"
            >
              {ui.pwaUnderstood}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
