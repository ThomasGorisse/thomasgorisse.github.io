import { CAR_PRESETS } from './products';

/** Object sizes in cm. Same rules as the app and the live checker. */
export type Dims = { w: number; d: number; h: number };
export type Fit = { fits: boolean; spare: number };

/** Lying flat through the tailgate: longest side along the boot, the other two through the opening. */
export function bootFit(o: Dims, car: (typeof CAR_PRESETS)[number]): Fit {
  const [a, b, c] = [o.w, o.d, o.h].sort((x, y) => y - x);
  const margins = [car.lDown - a, Math.min(car.ow, car.w) - b, Math.min(car.oh, car.h) - c];
  const spare = Math.min(...margins);
  return { fits: spare >= 0, spare: Math.round(spare) };
}

/** Standard 83 × 204 cm interior door: the two smallest sides must pass the frame. */
export function doorFit(o: Dims): Fit {
  const [a, b] = [o.w, o.d, o.h].sort((x, y) => x - y);
  const spare = Math.min(83 - a, 204 - b);
  return { fits: spare >= 0, spare: Math.round(spare) };
}

/** 100 cm hallway with a 90° turn, carried flat: swept width (a + b) / √2. */
export function turnFit(o: Dims): Fit {
  const [a, b] = [o.w, o.d, o.h].sort((x, y) => x - y);
  const spare = 100 - (a + b) / Math.SQRT2;
  return { fits: spare >= 0, spare: Math.round(spare) };
}

/** Dark enough for white text on paper (7:1) and on ink. */
export const FITS_GREEN = '#146C43';
