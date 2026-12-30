import { useState } from 'react';
import { Download, MoreVertical, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'default' | 'subtle' | 'full';
  label?: string;
}

export function PWAInstallButton({
  variant = 'default',
  label = 'Download App',
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  // Suppress button completely once running as an installed standalone app
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) return;
      return;
    }
    setGuideOpen(true);
  };

  const buttonClass =
    variant === 'full'
      ? 'inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#4F6413]/40 dark:border-[#B8CF5E]/40 bg-[#4F6413]/10 dark:bg-[#B8CF5E]/12 px-3.5 py-2.5 text-xs font-semibold text-[#37460C] dark:text-[#D5E68C] hover:bg-[#4F6413]/15 dark:hover:bg-[#B8CF5E]/18 transition-colors whitespace-nowrap cursor-pointer'
      : variant === 'subtle'
        ? 'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-[#4F6413] dark:text-[#B8CF5E] hover:bg-[#4F6413]/10 dark:hover:bg-[#B8CF5E]/12 transition-colors whitespace-nowrap shrink-0 cursor-pointer'
        : 'inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#FAF9F5] dark:bg-[#181815] text-xs font-medium text-[#191815] dark:text-[#EFECE4] hover:border-[#4F6413] dark:hover:border-[#B8CF5E] transition-colors whitespace-nowrap shrink-0 cursor-pointer';

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className={buttonClass}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>{label}</span>
      </button>

      {guideOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 sm:p-6 bg-black/65 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-pear-title"
          onClick={() => setGuideOpen(false)}
        >
          <div
            className="w-full max-w-[420px] rounded-2xl border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#F6F4EE] dark:bg-[#161613] text-[#191815] dark:text-[#EFECE4] shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-[#DCD7CA] dark:border-[#2C2B25]">
              <div className="flex items-center gap-2.5">
                <Smartphone className="w-4 h-4 text-[#4F6413] dark:text-[#B8CF5E]" />
                <h2 id="install-pear-title" className="font-editorial text-xl font-semibold">
                  Install Pear App
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                aria-label="Close install instructions"
                className="inline-flex items-center justify-center w-9 h-9 rounded-md text-[#5C5950] dark:text-[#9A968A] hover:bg-[#EFECE3] dark:hover:bg-[#23231E] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 py-5 space-y-4 text-sm leading-relaxed text-[#5C5950] dark:text-[#9A968A]">
              <div className="flex items-center gap-3.5">
                <img
                  src="/pwa-192x192.png"
                  alt="Pear app icon"
                  className="w-12 h-12 rounded-xl border border-[#DCD7CA] dark:border-[#2C2B25] shrink-0"
                />
                <div className="min-w-0">
                  <p className="font-editorial text-base font-semibold text-[#191815] dark:text-[#EFECE4]">
                    Pear Studio
                  </p>
                  <p className="text-xs font-mono text-[#7D796F]">
                    Full-screen · Offline ready · No app store
                  </p>
                </div>
              </div>

              {isIOS ? (
                <ol className="space-y-3 pt-1 text-[#191815] dark:text-[#EFECE4]">
                  <li className="flex items-start gap-2.5 text-sm">
                    <span className="font-mono text-xs text-[#4F6413] dark:text-[#B8CF5E] mt-0.5">1.</span>
                    <span>
                      Tap the <strong className="inline-flex items-center gap-1">Share <Share className="w-3.5 h-3.5 inline" /></strong> button at the bottom of Safari.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5 text-sm">
                    <span className="font-mono text-xs text-[#4F6413] dark:text-[#B8CF5E] mt-0.5">2.</span>
                    <span>
                      Scroll down and tap <strong>Add to Home Screen</strong>.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5 text-sm">
                    <span className="font-mono text-xs text-[#4F6413] dark:text-[#B8CF5E] mt-0.5">3.</span>
                    <span>
                      Tap <strong>Add</strong> in the top-right corner to launch Pear like a native app.
                    </span>
                  </li>
                </ol>
              ) : isAndroid ? (
                <ol className="space-y-3 pt-1 text-[#191815] dark:text-[#EFECE4]">
                  <li className="flex items-start gap-2.5 text-sm">
                    <span className="font-mono text-xs text-[#4F6413] dark:text-[#B8CF5E] mt-0.5">1.</span>
                    <span>
                      Open Pear in Chrome and tap the <strong className="inline-flex items-center gap-0.5">menu <MoreVertical className="w-3.5 h-3.5 inline" /></strong> in the top-right corner.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5 text-sm">
                    <span className="font-mono text-xs text-[#4F6413] dark:text-[#B8CF5E] mt-0.5">2.</span>
                    <span>
                      Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                    </span>
                  </li>
                </ol>
              ) : (
                <div className="space-y-2.5 text-sm text-[#191815] dark:text-[#EFECE4]">
                  <p>
                    Open Pear in <strong>Chrome</strong>, <strong>Edge</strong>, or <strong>Safari</strong> and use the install icon in the address bar (or menu → <strong>Add to Home Screen</strong> on phone).
                  </p>
                  <p className="text-xs text-[#5C5950] dark:text-[#9A968A]">
                    Tip: If you are viewing inside an embedded preview, open the Shared App URL in its own browser tab for one-tap install.
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="w-full rounded-lg bg-[#4F6413] text-[#FAF9F5] dark:bg-[#B8CF5E] dark:text-[#11110F] py-2.5 text-sm font-semibold cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
