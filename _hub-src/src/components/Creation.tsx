import { Sun } from 'lucide-react';
import type * as THREE from 'three';
import type { LightMood } from './AtelierStage';
import { PRODUCTS, asset } from '../data/products';

const CODE = { backgroundColor: 'var(--code)', boxShadow: 'inset 0 0 0 1px var(--code-edge)' };
const TILE = 'var(--code-tile)';
const INK_MUTED = '#a8a296';
const INK_TEXT = '#f2efe8';

/** The sentence typed in the app's Create field (3.6, 02/12/2026); the owl of the scene came out of it. */
const PROMPT = 'A carved walnut owl sculpture with smooth stylised feathers and large round eyes, sitting upright on a sideboard, about 25 cm tall';

/**
 * A real 3D AR Viewer creation, and the very object of the scene: the sentence, the picture the app
 * draws first, then the model on the stage with its real size read from the file, the studio light
 * (the tile drives the stage), AR at 1:1 and the export formats.
 */
export function Creation({ size, light, onLight }: { size: THREE.Vector3 | null; light: LightMood; onLight: () => void }) {
  const accent = PRODUCTS.armv.theme.accent;
  const mm = size ? [size.x, size.z, size.y].map((m) => Math.round(m * 1000)) : null;
  const tiles = [
    { label: 'Real size', value: mm ? `${mm[0]} × ${mm[1]} × ${mm[2]} mm` : '…', wide: true },
    { label: 'Studio light', value: light, action: onLight },
    { label: 'In your room', value: '1:1 in AR' },
  ];
  return (
    <figure className="m-0 mt-5 overflow-hidden rounded-[16px] lg:mt-8" style={CODE}>
      <figcaption className="flex items-center justify-between gap-3 px-4 pt-3 pb-1 text-[12px]" style={{ color: INK_MUTED }}>
        <span className="font-mono-tech flex items-center gap-2">
          <span aria-hidden="true" className="inline-block h-1.5 w-1.5 rounded-full" style={{ backgroundColor: accent }} />
          carved-owl.glb
        </span>
        <span className="font-display italic">
          the owl <span className="lg:hidden">above</span>
          <span className="hidden lg:inline">on the right</span>, made in the app
        </span>
      </figcaption>
      <div className="mx-3 mt-2 flex items-center gap-3 rounded-[10px] p-2 pr-3" style={{ backgroundColor: TILE }}>
        <img
          src={asset('creation/owl-concept.webp')}
          width={56}
          height={56}
          alt="The picture the app drew from the sentence, before the 3D"
          className="h-14 w-14 shrink-0 rounded-[8px] object-cover"
        />
        <p className="m-0 min-w-0 text-[12.5px] leading-snug sm:text-[13px]" style={{ color: INK_TEXT }}>
          <span className="font-mono-tech mb-0.5 block text-[10.5px] sm:text-[11px]" style={{ color: INK_MUTED }}>
            Typed in the app
          </span>
          “{PROMPT}”
        </p>
      </div>
      <ul className="m-0 grid list-none grid-cols-2 gap-1.5 p-3 pt-2 sm:grid-cols-3 sm:gap-2">
        {tiles.map((t) => {
          const body = (
            <>
              <span className="font-mono-tech block text-[10.5px] sm:text-[11px]" style={{ color: INK_MUTED }}>
                {t.label}
              </span>
              <span className={`mt-1 flex items-center gap-1.5 text-[13px] font-medium leading-tight sm:text-[14px] ${t.action ? 'capitalize' : ''}`} style={{ color: INK_TEXT }}>
                {t.action && <Sun className="h-3.5 w-3.5 shrink-0" style={{ color: accent }} />}
                {t.value}
              </span>
            </>
          );
          return (
            <li key={t.label} className={`min-w-0 ${t.wide ? 'col-span-2 sm:col-span-1' : ''}`}>
              {t.action ? (
                <button
                  type="button"
                  onClick={t.action}
                  className="scene-code-line block h-full w-full cursor-pointer rounded-[10px] px-2.5 py-2.5 text-left sm:px-3"
                  style={{ backgroundColor: TILE }}
                  aria-label={`Studio light: ${t.value}. Change it on the owl`}
                >
                  {body}
                </button>
              ) : (
                <span className="block h-full rounded-[10px] px-2.5 py-2.5 sm:px-3" style={{ backgroundColor: TILE }}>
                  {body}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <p className="font-mono-tech m-0 px-4 pb-3 text-[11px]" style={{ color: INK_MUTED }}>
        Sentence → picture → 3D, in 3D AR Viewer · exports GLB · OBJ · STL
      </p>
    </figure>
  );
}
