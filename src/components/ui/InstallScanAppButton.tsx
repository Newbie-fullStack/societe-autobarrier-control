import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BrowserQRCodeSvgWriter } from '@zxing/browser';
import { Check, Copy, Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall.ts';

interface InstallScanAppButtonProps {
  variant?: 'primary' | 'secondary' | 'rail';
  label?: string;
  className?: string;
}

export function InstallScanAppButton({
  variant = 'primary',
  label = 'Télécharger App Scan',
  className = '',
}: InstallScanAppButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [modalOpen, setModalOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const qrRef = useRef<HTMLDivElement | null>(null);

  const scanUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/scan` : '/scan';

  useEffect(() => {
    if (!modalOpen || !qrRef.current) return;
    try {
      qrRef.current.replaceChildren();
      const writer = new BrowserQRCodeSvgWriter();
      writer.writeToDom(qrRef.current, scanUrl, 168, 168);
    } catch {
      // Ignore QR render errors
    }
  }, [modalOpen, scanUrl]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen]);

  // Hide install button automatically when running inside installed standalone app
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok) return;
    }
    setModalOpen(true);
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(scanUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const buttonClasses =
    variant === 'rail'
      ? `w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold transition-colors whitespace-nowrap ${className}`
      : variant === 'secondary'
        ? `inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${className}`
        : `inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${className}`;

  const modalNode =
    modalOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-[100] bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Télécharger l'application mobile Scan"
            onClick={() => setModalOpen(false)}
          >
            <div
              className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white dark:bg-[#111824] border border-zinc-200 dark:border-zinc-800 rounded-lg shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="bg-[#0B111A] text-white px-5 py-4 flex items-center justify-between gap-3 border-b border-zinc-800">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Smartphone className="w-4 h-4 text-orange-400 shrink-0" />
                  <div className="min-w-0">
                    <h3 className="font-display font-bold text-sm truncate">
                      Télécharger AutoBarrier Scan sur téléphone
                    </h3>
                    <p className="text-[11px] text-zinc-400 truncate">
                      Application mobile hors-ligne · Poste privé FOR-INS-004
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-zinc-800 shrink-0"
                  aria-label="Fermer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-5 text-xs text-zinc-700 dark:text-zinc-300">
                {/* Scannable QR Code for immediate mobile installation */}
                <div className="flex flex-col sm:flex-row items-center gap-4 p-4 rounded-lg bg-zinc-50 dark:bg-[#090D14] border border-zinc-200 dark:border-zinc-800">
                  <div
                    ref={qrRef}
                    className="bg-white p-2 rounded-md border border-zinc-200 shrink-0 flex items-center justify-center"
                  />
                  <div className="space-y-2 text-center sm:text-start">
                    <div className="font-display font-bold text-sm text-zinc-900 dark:text-white">
                      Scannez avec votre téléphone
                    </div>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                      Ouvrez l’appareil photo du téléphone pour lancer directement le poste privé de scan puis ajoutez-le à l’écran d’accueil.
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleCopyLink()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      {copied ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copied ? 'Lien copié' : 'Copier le lien /scan'}</span>
                    </button>
                  </div>
                </div>

                {/* Platform installation steps */}
                <div className="space-y-3">
                  {isIOS ? (
                    <div className="p-3.5 rounded-lg border border-orange-200 dark:border-orange-900/60 bg-orange-50/70 dark:bg-orange-950/20 space-y-1.5">
                      <div className="font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
                        <Share className="w-3.5 h-3.5 text-orange-600" />
                        <span>Installation sur iPhone / iPad (Safari)</span>
                      </div>
                      <ol className="list-decimal list-inside space-y-1 text-[11px] text-zinc-600 dark:text-zinc-300">
                        <li>Appuyez sur le bouton <strong>Partager</strong> dans la barre Safari.</li>
                        <li>Faites défiler et choisissez <strong>Sur l’écran d’accueil</strong>.</li>
                        <li>Validez <strong>Ajouter</strong> : l’icône <strong>AB Scan</strong> s’installe hors-ligne.</li>
                      </ol>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 space-y-1">
                        <div className="font-semibold text-zinc-900 dark:text-white">
                          Android (Chrome / Edge)
                        </div>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                          Ouvrez le menu <strong>⋮</strong> du navigateur puis touchez{' '}
                          <strong>Installer l’application</strong> ou{' '}
                          <strong>Ajouter à l’écran d’accueil</strong>.
                        </p>
                      </div>
                      <div className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 space-y-1">
                        <div className="font-semibold text-zinc-900 dark:text-white">
                          iPhone / iPad (Safari)
                        </div>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                          Touchez <strong>Partager</strong> puis{' '}
                          <strong>Sur l’écran d’accueil</strong> pour lancer{' '}
                          <strong>AB Scan</strong> en plein écran hors-ligne.
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {isInstallable && (
                  <button
                    type="button"
                    onClick={() => void install()}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white font-semibold"
                  >
                    <Download className="w-4 h-4" />
                    <span>Installer maintenant sur cet appareil</span>
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <button type="button" onClick={() => void handleClick()} className={buttonClasses}>
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>{label}</span>
      </button>
      {modalNode}
    </>
  );
}
