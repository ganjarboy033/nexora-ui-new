import React, { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Compass,
  Eye,
  Hand,
  Menu,
  Plus,
  Sliders,
  Sparkles,
} from 'lucide-react';
import { useNexora } from '../state/NexoraContext';

interface TargetRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const SpotlightOnboarding: React.FC = () => {
  const {
    onboardingOpen,
    onboardingStep,
    setOnboardingStep,
    completeOnboarding,
    plusDropdownOpen,
    setPlusDropdownOpen,
  } = useNexora();

  const [targetRect, setTargetRect] = useState<TargetRect | null>(null);
  const [sampleHeld, setSampleHeld] = useState(false);

  const measureTarget = useCallback(() => {
    if (!onboardingOpen || typeof document === 'undefined') {
      setTargetRect(null);
      return;
    }

    let el: HTMLElement | null = null;
    if (onboardingStep === 1) {
      el = document.querySelector<HTMLElement>('[data-tour-target="topbar-plus"]');
    } else if (onboardingStep === 2) {
      el = document.querySelector<HTMLElement>('[data-tour-target="first-gallery-item"]');
    } else if (onboardingStep === 3) {
      const mobileBtn = document.querySelector<HTMLElement>('[data-tour-target="drawer-toggle"]');
      if (mobileBtn && mobileBtn.offsetParent !== null) {
        el = mobileBtn;
      } else {
        const desktopSidebar = document.querySelector<HTMLElement>('[data-tour-target="drawer-desktop"]');
        if (desktopSidebar && desktopSidebar.offsetParent !== null) {
          const rect = desktopSidebar.getBoundingClientRect();
          setTargetRect({
            x: Math.max(4, rect.left + 8),
            y: Math.max(4, rect.top + 8),
            w: Math.min(248, rect.width - 16),
            h: 120,
          });
          return;
        }
      }
    }

    if (el && el.offsetParent !== null) {
      const r = el.getBoundingClientRect();
      const pad = 6;
      setTargetRect({
        x: Math.max(4, r.left - pad),
        y: Math.max(4, r.top - pad),
        w: Math.max(36, r.width + pad * 2),
        h: Math.max(36, r.height + pad * 2),
      });
    } else {
      setTargetRect(null);
    }
  }, [onboardingOpen, onboardingStep]);

  useLayoutEffect(() => {
    if (!onboardingOpen) return;
    measureTarget();
    const raf = window.requestAnimationFrame(measureTarget);
    window.addEventListener('resize', measureTarget);
    window.addEventListener('scroll', measureTarget, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', measureTarget);
      window.removeEventListener('scroll', measureTarget, true);
    };
  }, [onboardingOpen, onboardingStep, measureTarget]);

  useEffect(() => {
    if (onboardingStep !== 2) {
      setSampleHeld(false);
    }
  }, [onboardingStep]);

  if (!onboardingOpen || typeof document === 'undefined') return null;

  // When user clicks 'Coba Sekarang' in Step 1, let them interact cleanly with the '+' dropdown
  if (onboardingStep === 1 && plusDropdownOpen) {
    return createPortal(
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[95] w-[calc(100vw-2rem)] max-w-sm rounded-2xl bg-[var(--nx-surface)] border border-[var(--nx-primary)] shadow-2xl p-3 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-extrabold text-[var(--nx-text)]">
            Pusat Kontrol '+' Terbuka
          </div>
          <div className="text-[11px] text-[var(--nx-muted)] truncate">
            Coba fitur di atas atau lanjut ke langkah berikutnya.
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={completeOnboarding}
            className="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold text-[var(--nx-muted)] hover:bg-[var(--nx-surface-variant)]"
          >
            Lewati
          </button>
          <button
            type="button"
            onClick={() => {
              setPlusDropdownOpen(false);
              setOnboardingStep(2);
            }}
            className="px-3 py-1.5 rounded-xl bg-[var(--nx-primary)] text-white text-xs font-bold hover:opacity-95"
          >
            Lanjut
          </button>
        </div>
      </div>,
      document.body
    );
  }

  const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const cardWidth = Math.min(340, vw - 24);

  // Position tooltip neatly below or above target hole without clipping
  let tooltipTop = Math.round(vh * 0.24);
  let tooltipLeft = Math.round((vw - cardWidth) / 2);

  if (targetRect) {
    const spaceBelow = vh - (targetRect.y + targetRect.h);
    if (spaceBelow >= 240) {
      tooltipTop = Math.min(vh - 230, targetRect.y + targetRect.h + 14);
    } else {
      tooltipTop = Math.max(16, targetRect.y - 230);
    }
    const idealLeft = targetRect.x + targetRect.w / 2 - cardWidth / 2;
    tooltipLeft = Math.max(12, Math.min(vw - cardWidth - 12, Math.round(idealLeft)));
  } else if (onboardingStep === 2) {
    // Empty gallery fallback: center miniature example card + tooltip cleanly
    tooltipTop = Math.max(16, Math.round(vh / 2 - 170));
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Panduan Navigasi Nexora Cloud"
      className="fixed inset-0 z-[95]"
    >
      {/* Lightweight dark backdrop (rgba(0,0,0,0.65), no heavy blur) with SVG spotlight cutout */}
      <svg
        className="fixed inset-0 w-full h-full pointer-events-auto"
        onClick={completeOnboarding}
      >
        <defs>
          <mask id="nx-onboarding-cutout">
            <rect width="100%" height="100%" fill="white" />
            {targetRect && (
              <rect
                x={targetRect.x}
                y={targetRect.y}
                width={targetRect.w}
                height={targetRect.h}
                rx={14}
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect
          width="100%"
          height="100%"
          fill="rgba(0,0,0,0.65)"
          mask="url(#nx-onboarding-cutout)"
        />
      </svg>

      {/* Lightweight pulse ring over highlighted element */}
      {targetRect && (
        <div
          aria-hidden="true"
          style={{
            left: `${targetRect.x}px`,
            top: `${targetRect.y}px`,
            width: `${targetRect.w}px`,
            height: `${targetRect.h}px`,
          }}
          className="fixed pointer-events-none rounded-[14px] ring-2 ring-[var(--nx-primary)] shadow-[0_0_0_4px_rgba(124,77,255,0.28)] animate-pulse"
        />
      )}

      {/* Tonal Tooltip Card */}
      <div
        style={{
          top: `${tooltipTop}px`,
          left: `${tooltipLeft}px`,
          width: `${cardWidth}px`,
        }}
        onClick={(e) => e.stopPropagation()}
        className="fixed rounded-2xl bg-[var(--nx-surface)] border border-[var(--nx-border)] shadow-2xl p-4 space-y-3 text-[var(--nx-text)]"
      >
        {/* Step indicator + Skip corner button */}
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--nx-primary)] tabular-nums">
            <Compass className="w-3.5 h-3.5" />
            Langkah {onboardingStep} dari 3
          </span>
          <button
            type="button"
            onClick={completeOnboarding}
            className="px-2 py-1 rounded-lg text-[11px] font-semibold text-[var(--nx-muted)] hover:text-[var(--nx-text)] hover:bg-[var(--nx-surface-variant)]"
          >
            Lewati
          </button>
        </div>

        {/* Step 1: Top-Right '+' Unified Control Center */}
        {onboardingStep === 1 && (
          <>
            <div className="space-y-1">
              <div className="text-sm font-extrabold flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-[var(--nx-primary)] shrink-0" />
                Pusat Kontrol Terpadu
              </div>
              <p className="text-xs text-[var(--nx-muted)] leading-relaxed">
                Ketuk tombol <strong className="text-[var(--nx-text)]">+</strong> di kanan atas
                untuk upload media, buat album baru, berpindah tab, filter sumber & status, serta
                aktifkan Pilih Batch atau ubah Grid 2x/3x/4x.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPlusDropdownOpen(true)}
                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[var(--nx-primary-container)] text-[var(--nx-on-primary-container)] text-xs font-bold hover:opacity-90"
              >
                Coba Sekarang
              </button>
              <button
                type="button"
                onClick={() => setOnboardingStep(2)}
                className="min-h-[40px] px-4 py-1.5 rounded-xl bg-[var(--nx-primary)] text-white text-xs font-bold hover:opacity-95"
              >
                Lanjut
              </button>
            </div>
          </>
        )}

        {/* Step 2: Long-Press Preview in Batch Mode (Real first tile OR interactive miniature sample card if empty) */}
        {onboardingStep === 2 && (
          <>
            <div className="space-y-1.5">
              <div className="text-sm font-extrabold flex items-center gap-1.5">
                <Hand className="w-4 h-4 text-[var(--nx-primary)] shrink-0" />
                Tahan Tekan untuk Pratinjau
              </div>
              <p className="text-xs text-[var(--nx-muted)] leading-relaxed">
                Saat mode <strong className="text-[var(--nx-text)]">Pilih Batch</strong> aktif,
                tekan lama item galeri selama ~0.5 detik untuk pratinjau penuh tanpa membatalkan
                item yang sudah dicentang.
              </p>
            </div>

            {/* Minimalist Touch-Hold Illustration (and Interactive Miniature Card when Gallery is Empty) */}
            <div
              onPointerDown={() => setSampleHeld(true)}
              onPointerUp={() => setSampleHeld(false)}
              onPointerLeave={() => setSampleHeld(false)}
              className="p-2.5 rounded-xl bg-[var(--nx-surface-variant)]/65 border border-[var(--nx-border)] flex items-center gap-3 select-none cursor-pointer"
            >
              <div className="relative w-14 h-14 rounded-xl bg-gradient-to-br from-[#7c4dff] to-[#4c1d95] shrink-0 flex items-center justify-center text-white overflow-hidden">
                {sampleHeld ? (
                  <Eye className="w-5 h-5 scale-110 transition-transform" />
                ) : (
                  <Sparkles className="w-4 h-4 opacity-85" />
                )}
                <span
                  aria-hidden="true"
                  className="absolute top-1 left-1 w-4 h-4 rounded-md bg-[var(--nx-primary)] border border-white flex items-center justify-center"
                >
                  <Check className="w-2.5 h-2.5 text-white" strokeWidth={3} />
                </span>
                <span
                  aria-hidden="true"
                  className={`absolute inset-1 rounded-lg border-2 border-white/75 transition-transform duration-300 ${
                    sampleHeld ? 'scale-95 opacity-100' : 'scale-75 opacity-60 animate-ping'
                  }`}
                />
              </div>
              <div className="min-w-0 text-[11px] leading-snug">
                <div className="font-bold text-[var(--nx-text)]">
                  {sampleHeld
                    ? 'Pratinjau Penuh Terbuka'
                    : targetRect
                      ? 'Item Pertama Galeri Disorot'
                      : 'Kartu Contoh (Tahan di sini)'}
                </div>
                <div className="text-[var(--nx-muted)] mt-0.5">
                  Centang batch tetap terjaga selama pratinjau dibuka.
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setOnboardingStep(3)}
                className="min-h-[40px] px-4 py-1.5 rounded-xl bg-[var(--nx-primary)] text-white text-xs font-bold hover:opacity-95"
              >
                Oke
              </button>
            </div>
          </>
        )}

        {/* Step 3: Left Drawer & Customization Toggles */}
        {onboardingStep === 3 && (
          <>
            <div className="space-y-1">
              <div className="text-sm font-extrabold flex items-center gap-1.5">
                <Menu className="w-4 h-4 text-[var(--nx-primary)] shrink-0" />
                Drawer Kiri & Kustomisasi Bar
              </div>
              <p className="text-xs text-[var(--nx-muted)] leading-relaxed">
                Buka <strong className="text-[var(--nx-text)]">Drawer Kiri (≡)</strong> lalu pilih{' '}
                <span className="inline-flex items-center gap-0.5 font-semibold text-[var(--nx-text)]">
                  <Sliders className="w-3 h-3 inline" /> Kustomisasi
                </span>{' '}
                untuk mengatur On/Off Bar Navigasi Bawah dan perilaku Auto-Hide Bar Filter Atas.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={completeOnboarding}
                className="min-h-[40px] px-4 py-1.5 rounded-xl bg-[var(--nx-primary)] text-white text-xs font-bold hover:opacity-95"
              >
                Selesai
              </button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body
  );
};
