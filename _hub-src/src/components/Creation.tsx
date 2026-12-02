import { asset, PRODUCTS } from '../data/products';

const CODE = { backgroundColor: 'var(--code)', boxShadow: 'inset 0 0 0 1px var(--code-edge)' };
const INK_SURFACE = 'var(--code-tile)';
const INK_MUTED = '#a8a296';

/**
 * What 3D AR Viewer does, shown on one real creation instead of the still life's camera:
 * the sentence typed in the app, the picture it generated, the 3D model it built.
 * Source: armv/store/listing-v8 (3.5.20, Pixel 4a, 19 Nov 2026), cropped, never retouched.
 */
const STEPS = [
  { label: 'Words', img: null },
  { label: 'Picture', img: 'creation/pouf-picture.webp' },
  { label: '3D model', img: 'creation/pouf-textured.webp' },
] as const;

export function Creation() {
  const accent = PRODUCTS.armv.theme.accent;
  return (
    <figure className="m-0 mt-5 overflow-hidden rounded-[16px] lg:mt-8" style={CODE}>
      <figcaption className="flex items-center justify-between gap-3 px-4 pt-3 pb-1 text-[12px]" style={{ color: INK_MUTED }}>
        <span className="font-mono-tech flex items-center gap-2">
          <span aria-hidden="true" className="inline-block h-1.5 w-1.5 rounded-full" style={{ backgroundColor: accent }} />
          pouf.glb
        </span>
        <span className="font-display italic">one creation, unretouched</span>
      </figcaption>
      <ol
        className="m-0 grid list-none grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-x-1.5 p-3 pt-2 sm:gap-x-2"
        aria-label="From a sentence to a 3D model"
      >
        {STEPS.map((s, i) => [
          i > 0 && (
            <li key={`arrow-${i}`} aria-hidden="true" className="font-mono-tech flex items-center self-stretch pb-[22px] text-[12px]" style={{ color: INK_MUTED }}>
              →
            </li>
          ),
          <li key={s.label} className="min-w-0">
            <span className="block aspect-[5/4] overflow-hidden rounded-[10px]" style={{ backgroundColor: INK_SURFACE }}>
              {s.img ? (
                <img src={asset(s.img)} alt={i === 1 ? 'The picture the app generated' : 'The 3D model the app built'} width={640} height={512} loading="lazy" className="block h-full w-full object-cover" />
              ) : (
                <span className="font-mono-tech flex h-full items-center px-2.5 text-[11px] leading-snug sm:text-[13px]" style={{ color: '#f2efe8' }}>
                  <span>
                    a chunky knit pouf
                    <span aria-hidden="true" className="ml-0.5 inline-block h-[1.1em] w-[2px] translate-y-[0.2em]" style={{ backgroundColor: accent }} />
                  </span>
                </span>
              )}
            </span>
            <span className="font-mono-tech mt-1.5 block px-0.5 text-[11px]" style={{ color: INK_MUTED }}>
              {s.label}
            </span>
          </li>,
        ])}
      </ol>
      <p className="font-mono-tech m-0 px-4 pb-3 text-[11px]" style={{ color: INK_MUTED }}>
        3D AR Viewer 3.5.20 · Pixel 4a · 19 Nov 2026
      </p>
    </figure>
  );
}
