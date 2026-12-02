import { Box, Check, X } from 'lucide-react';
import type * as THREE from 'three';
import { CAR_PRESETS, PAPER, VASE_VARIANTS, type VariantId } from '../data/products';
import { bootFit, doorFit, FITS_GREEN, turnFit } from '../data/fit';

/** A card laid on the stage, in the dock's material: what the app would show over this very scene. */
const CARD = 'stage-note pointer-events-auto rounded-[16px] p-3.5 sm:p-4';

/**
 * Will It Fit's answer for the sideboard in the scene, with the app's own rules:
 * the first glance is the verdict, not only the dimensions.
 */
export function FitVerdict({ size, units, compact = false }: { size: THREE.Vector3 | null; units: 'cm' | 'in'; compact?: boolean }) {
  const dims = size ? { w: Math.round(size.x * 100), d: Math.round(size.z * 100), h: Math.round(size.y * 100) } : { w: 244, d: 52, h: 68 };
  const car = CAR_PRESETS[0];
  const len = (cm: number) => (units === 'in' ? `${Math.round(cm / 2.54)} in` : `${cm} cm`);
  const rows = [
    { label: `Door, ${len(83)}`, short: 'Door', ...doorFit(dims) },
    { label: `Hallway turn, ${len(100)}`, short: 'Turn', ...turnFit(dims) },
    { label: `${car.name.split(' ').slice(1, 2).join(' ')} boot`, short: 'Boot', ...bootFit(dims, car) },
  ];
  const chip = (fits: boolean) => (fits ? { backgroundColor: FITS_GREEN, color: '#fff' } : { backgroundColor: PAPER.text, color: PAPER.bg });
  if (compact) {
    // Phones: one line of verdicts under the stage, the sideboard stays clear.
    return (
      <div className="stage-note mt-2 flex items-center justify-between gap-2 rounded-[14px] px-3 py-2.5" aria-label="Will it fit? The verdict for the sideboard">
        <span className="font-display shrink-0 text-[15px] italic leading-none" style={{ color: PAPER.text }}>
          Fits?
        </span>
        <ul className="m-0 flex list-none flex-wrap justify-end gap-1.5 p-0">
          {rows.map((r) => (
            <li key={r.short} className="inline-flex h-6 items-center gap-1 rounded-full px-2 text-[11.5px] font-semibold" style={chip(r.fits)}>
              {r.fits ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
              {r.short}
              <span className="font-mono-tech font-normal opacity-85">{r.fits ? `+${len(r.spare)}` : ''}</span>
            </li>
          ))}
        </ul>
      </div>
    );
  }
  return (
    <div className={`${CARD} w-[236px] sm:w-[268px]`} aria-label="Will it fit? The verdict for the sideboard">
      <p className="font-display m-0 text-[15px] italic leading-none sm:text-[17px]" style={{ color: PAPER.text }}>
        Will it fit?
      </p>
      <ul className="m-0 mt-2.5 list-none space-y-1.5 p-0">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center gap-2 text-[12px] leading-tight sm:text-[13px]">
            <span
              className="inline-flex h-5 shrink-0 items-center gap-1 rounded-full px-1.5 text-[11px] font-semibold"
              style={chip(r.fits)}
            >
              {r.fits ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
              {r.fits ? 'Fits' : 'No'}
            </span>
            <span className="min-w-0 flex-1 truncate font-medium" style={{ color: PAPER.text }}>
              {r.label}
            </span>
            <span className="font-mono-tech shrink-0 text-[11px]" style={{ color: PAPER.textMuted }}>
              {r.fits ? `+${len(r.spare)}` : `${len(-r.spare)} over`}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The live demo of the block's AR button (Android WebXR, iOS Quick Look). */
const AR_DEMO = 'https://3d.sceneview.dev/android-ar/demo';

/** Shopify 3D: the pot as it sits on a product page, price and AR button included. */
export function ProductCard({ variant, height, compact = false }: { variant: VariantId; height: number | null; compact?: boolean }) {
  const glaze = VASE_VARIANTS.find((v) => v.id === variant) ?? VASE_VARIANTS[0];
  const cm = height ? Math.round(height * 100) : 27;
  if (compact) {
    return (
      <div className="stage-note mt-2 flex items-center justify-between gap-3 rounded-[14px] py-2.5 pr-2.5 pl-3.5" aria-label="Example product page">
        <span className="min-w-0">
          <span className="block truncate text-[13.5px] font-semibold leading-snug" style={{ color: PAPER.text }}>
            Haworthia pot
          </span>
          <span className="block text-[12px]" style={{ color: PAPER.textMuted }}>
            <span className="font-mono-tech font-medium" style={{ color: PAPER.text }}>€38</span> · {glaze.name} · {cm} cm
          </span>
        </span>
        <a
          href={AR_DEMO}
          target="_blank"
          rel="noopener"
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-semibold"
          style={{ backgroundColor: PAPER.text, color: PAPER.bg }}
        >
          <Box className="h-3.5 w-3.5" />
          View in your space
        </a>
      </div>
    );
  }
  return (
    <div className={`${CARD} w-[224px] sm:w-[260px]`} aria-label="Example product page">
      <p className="font-mono-tech m-0 text-[10.5px] uppercase tracking-[0.06em]" style={{ color: PAPER.textMuted }}>
        Example product page
      </p>
      <p className="m-0 mt-1.5 flex items-baseline justify-between gap-3">
        <span className="text-[14px] font-semibold leading-snug sm:text-[15px]" style={{ color: PAPER.text }}>
          Haworthia, glazed pot
        </span>
        <span className="font-mono-tech text-[14px] font-medium" style={{ color: PAPER.text }}>
          €38
        </span>
      </p>
      <p className="m-0 mt-0.5 text-[12px]" style={{ color: PAPER.textMuted }}>
        {glaze.name} glaze · {cm} cm
      </p>
      <a
        href={AR_DEMO}
        target="_blank"
        rel="noopener"
        className="mt-3 flex h-9 items-center justify-center gap-1.5 rounded-full text-[13px] font-semibold transition-transform hover:-translate-y-0.5"
        style={{ backgroundColor: PAPER.text, color: PAPER.bg }}
      >
        <Box className="h-3.5 w-3.5" />
        View in your space
      </a>
    </div>
  );
}
