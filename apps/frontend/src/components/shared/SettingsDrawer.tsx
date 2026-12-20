import { useEffect } from 'react';
import { X, Settings as SettingsIcon } from 'lucide-react';
import { SettingsPanel } from '../../pages/Settings';

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  initialTab?: 'profile' | 'gameplay' | 'audio' | 'data';
}

export function SettingsDrawer({
  open,
  onClose,
  initialTab = 'profile',
}: SettingsDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/70 backdrop-blur-[2px]"
      onClick={onClose}
      role="presentation"
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
        className="gs-surface gs-fade-in relative h-full w-full max-w-md bg-[#0a1019]/98 border-l border-white/15 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-amber-400/15 border border-amber-300/35 flex items-center justify-center text-amber-300">
              <SettingsIcon className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-['Lilita_One',sans-serif] text-xl tracking-wide text-amber-300 leading-none">
                SETTINGS
              </h2>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Auto-saves immediately
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-slate-200 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          <SettingsPanel compact initialTab={initialTab} />
        </div>
      </aside>
    </div>
  );
}
