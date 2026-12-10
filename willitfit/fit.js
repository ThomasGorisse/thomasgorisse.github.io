// The calculators' module: the app's checks come from fit-core.js, shared by every Will It Fit page.
import './fit-core.js';

const core = globalThis.WillItFitCore;
const f = Math.fround;

export const {
  TIGHT_CM, CM_PER_INCH, CARRIES, PRESETS, BOOT_PRESETS, TYPICAL_STAIRS,
  checkDoor, turn, checkHall, liftFloor, checkLift, checkStairs, checkStairsWithLanding, stairsValid,
  checkBoot, checkCarBoot,
} = core;

// Website examples only: these are not presets in the Android app.
// Mattress thickness and assembled frame dimensions must be replaced with actual sizes.
export const WEB_EXAMPLES = Object.freeze({
  bed180: Object.freeze([190, 215, 95]),
  mattress140: Object.freeze([140, 190, 25]),
  mattress160: Object.freeze([160, 200, 25]),
  mattress180: Object.freeze([180, 200, 25]),
  dryer: Object.freeze([60, 65, 85]),
  dishwasher: Object.freeze([60, 60, 82]),
  dishwasherSlim: Object.freeze([45, 60, 82]),
  wardrobe236: Object.freeze([100, 60, 236]),
  sectionalChaise: Object.freeze([175, 95, 85]),
  sectionalMain: Object.freeze([215, 95, 85]),
  diningtable: Object.freeze([180, 90, 75]),
  diningtableTop: Object.freeze([180, 90, 6]),
  chestfreezer: Object.freeze([112, 65, 85]),
});

// Preset.dimensionsIn(INCH): whole inches, converted back to Float centimetres.
export function presetDimensions(id, unit = 'cm') {
  return (PRESETS[id] ?? WEB_EXAMPLES[id]).map(cm => unit === 'in'
    ? f(Math.round(f(cm / CM_PER_INCH)) * CM_PER_INCH) : cm);
}
