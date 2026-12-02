import { Sun } from 'lucide-react';
import type * as THREE from 'three';
import type { LightMood } from './AtelierStage';
import { PRODUCTS } from '../data/products';

const CODE = { backgroundColor: 'var(--code)', boxShadow: 'inset 0 0 0 1px var(--code-edge)' };
const TILE = 'var(--code-tile)';
const INK_MUTED = '#a8a296';
const INK_TEXT = '#f2efe8';

/**
 * What 3D AR Viewer does with a model, shown on the very camera of the scene: its real size read
 * from the file, the studio light (the tile drives the stage), AR at 1:1 and the export formats.
 * It replaces the 3.5.20 pouf thumbnails (mesh holes, old navy background) until a clean 3.6
 * creation can stand in for the camera in the scene itself.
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
          camera.glb
        </span>
        <span className="font-display italic">
          the camera <span className="lg:hidden">above</span>
          <span className="hidden lg:inline">on the right</span>, as the app shows it
        </span>
      </figcaption>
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
                  aria-label={`Studio light: ${t.value}. Change it on the camera`}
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
        Opens and exports GLB · OBJ · STL · model: Poly Haven, CC0
      </p>
    </figure>
  );
}
