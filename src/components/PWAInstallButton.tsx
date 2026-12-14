import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall.ts';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const { settings } = useApp();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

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
            ? 'inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium bg-stone-900 text-white hover:bg-stone-800 dark:bg-stone-100 dark:text-stone-900 dark:hover:bg-stone-200 transition-colors whitespace-nowrap shrink-0'
            : 'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-stone-900 text-white hover:bg-stone-800 dark:bg-stone-100 dark:text-stone-900 dark:hover:bg-stone-200 transition-colors whitespace-nowrap shrink-0'
        }
      >
        <Download className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
        <span>অ্যাপ ইনস্টল</span>
      </button>

      {showGuide &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-[120] flex items-center justify-center bg-black/55 p-4 no-print"
          >
            <div className="w-full max-w-sm bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-5 shadow-xl">
              <div className="flex items-center justify-between mb-3 pb-2 border-b border-stone-200 dark:border-stone-800">
                <div className="flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-red-700 shrink-0" />
                  <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                    {settings.site_title} অ্যাপ ইনস্টল
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="p-1 text-stone-500 hover:text-stone-900 dark:hover:text-stone-100"
                  aria-label="বন্ধ করুন"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {isIOS ? (
                <div className="text-xs sm:text-sm text-stone-600 dark:text-stone-300 space-y-2 leading-relaxed">
                  <p>১. Safari ব্রাউজারের নিচে বা উপরে <strong>Share (শেয়ার)</strong> আইকনে ট্যাপ করুন।</p>
                  <p>২. তালিকা থেকে <strong>Add to Home Screen</strong> নির্বাচন করে <strong>Add</strong> চাপুন।</p>
                </div>
              ) : (
                <div className="text-xs sm:text-sm text-stone-600 dark:text-stone-300 space-y-2 leading-relaxed">
                  <p>
                    ১. আপনার ব্রাউজারের (Chrome / Edge) ডানপাশের <strong>মেনু (⋮)</strong> আইকনে ট্যাপ করুন।
                  </p>
                  <p>
                    ২. <strong>Install app</strong> অথবা <strong>Add to Home screen</strong> অপশনে ক্লিক করে ইনস্টল করুন।
                  </p>
                </div>
              )}

              <div className="mt-4 pt-3 border-t border-stone-200 dark:border-stone-800 flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="px-4 py-1.5 text-xs font-medium bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900"
                >
                  ঠিক আছে
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-[95] flex items-center gap-2 bg-amber-600 text-white px-3.5 py-2 text-xs font-medium shadow-md">
      <WifiOff className="w-3.5 h-3.5" />
      <span>অফলাইন মোড — সংরক্ষিত সংবাদ প্রদর্শিত হচ্ছে</span>
    </div>
  );
};
