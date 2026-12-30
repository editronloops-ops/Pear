import { useEffect, useState } from 'react';
import { Check, Lock, X } from 'lucide-react';
import type { LanguageMode, PearModeId } from '../types';
import { LANGUAGE_OPTIONS, PEAR_MODES } from '../data/presets';

interface NewChatModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (opts: { mode: PearModeId; language: LanguageMode; title: string }) => void;
}

export function NewChatModal({ open, onClose, onCreate }: NewChatModalProps) {
  const [selectedMode, setSelectedMode] = useState<PearModeId>('unfiltered_friend');
  const [language, setLanguage] = useState<LanguageMode>('auto');
  const [title, setTitle] = useState('');

  useEffect(() => {
    if (!open) return;
    setTitle('');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const activeDef = PEAR_MODES.find((m) => m.id === selectedMode) || PEAR_MODES[0];

  const handleSubmit = () => {
    onCreate({
      mode: selectedMode,
      language,
      title: title.trim() || `${activeDef.shortLabel} Chat`,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/65 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-chat-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[760px] max-h-[88dvh] flex flex-col overflow-hidden rounded-xl border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#F6F4EE] dark:bg-[#161613] text-[#191815] dark:text-[#EFECE4] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 sm:px-6 py-4 border-b border-[#DCD7CA] dark:border-[#2C2B25] shrink-0">
          <div className="space-y-1">
            <h2
              id="new-chat-modal-title"
              className="font-editorial text-2xl font-semibold tracking-tight"
            >
              Start a new chat
            </h2>
            <p className="inline-flex items-center gap-1.5 text-xs text-[#5C5950] dark:text-[#9A968A]">
              <Lock className="w-3 h-3 shrink-0" />
              <span>Pick one mode. This chat stays locked to it.</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[#5C5950] dark:text-[#9A968A] hover:bg-[#EFECE3] dark:hover:bg-[#23231E] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Mode Grid */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-6 py-5 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {PEAR_MODES.map((mode) => {
              const selected = selectedMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => {
                    setSelectedMode(mode.id);
                    if (mode.id === 'hinglish_dost') {
                      setLanguage('hinglish');
                    }
                  }}
                  className={`flex flex-col items-start gap-1 rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                    selected
                      ? 'border-[#4F6413] dark:border-[#B8CF5E] bg-[#4F6413]/10 dark:bg-[#B8CF5E]/12 text-[#191815] dark:text-[#EFECE4]'
                      : 'border-[#DCD7CA] dark:border-[#2C2B25] bg-[#FAF9F5] dark:bg-[#1C1C18] text-[#5C5950] dark:text-[#9A968A] hover:border-[#ABA595] dark:hover:border-[#46443B]'
                  }`}
                >
                  <span className="flex w-full items-center justify-between gap-2 text-xs font-semibold text-[#191815] dark:text-[#EFECE4]">
                    <span className="truncate">{mode.label}</span>
                    {selected ? (
                      <Check className="w-3.5 h-3.5 text-[#4F6413] dark:text-[#B8CF5E] shrink-0" />
                    ) : null}
                  </span>
                  <span className="text-[11px] leading-snug text-[#5C5950] dark:text-[#9A968A]">
                    {mode.description}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Optional Title + Language */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#DCD7CA] dark:border-[#2C2B25]">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#5C5950] dark:text-[#9A968A]">
                Chat title (optional)
              </span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSubmit();
                }}
                placeholder={`${activeDef.shortLabel} Chat`}
                className="w-full rounded-md border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#FAF9F5] dark:bg-[#11110F] px-3 py-2 text-sm text-[#191815] dark:text-[#EFECE4] placeholder:text-[#7D796F] focus:outline-none focus:border-[#4F6413] dark:focus:border-[#B8CF5E]"
              />
            </label>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[#5C5950] dark:text-[#9A968A]">
                Language
              </span>
              <div className="grid grid-cols-4 gap-1 p-1 rounded-md bg-[#E4E0D5] dark:bg-[#11110F]">
                {LANGUAGE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setLanguage(opt.value)}
                    className={`py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      language === opt.value
                        ? 'bg-[#FAF9F5] dark:bg-[#2A2A24] text-[#191815] dark:text-[#EFECE4] shadow-sm'
                        : 'text-[#5C5950] dark:text-[#9A968A]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 sm:px-6 py-3.5 border-t border-[#DCD7CA] dark:border-[#2C2B25] bg-[#EFECE3]/60 dark:bg-[#121210] shrink-0">
          <span className="text-xs text-[#5C5950] dark:text-[#9A968A] truncate">
            Locked mode: <strong className="font-semibold text-[#191815] dark:text-[#EFECE4]">{activeDef.label}</strong>
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-md text-xs font-medium text-[#5C5950] dark:text-[#9A968A] hover:bg-[#E4E0D5] dark:hover:bg-[#23231E] whitespace-nowrap cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              className="px-4 py-2 rounded-md text-xs font-semibold bg-[#4F6413] text-[#FAF9F5] hover:bg-[#41530F] dark:bg-[#B8CF5E] dark:text-[#11110F] dark:hover:bg-[#A6BD4F] whitespace-nowrap cursor-pointer"
            >
              Start {activeDef.shortLabel} Chat
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
