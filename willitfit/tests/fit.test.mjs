import assert from 'node:assert/strict';
import { checkDoor, checkHall, checkLift, checkStairs, checkStairsWithLanding, TYPICAL_STAIRS, liftFloor, turn, CARRIES, TIGHT_CM, PRESETS, WEB_EXAMPLES, presetDimensions, CM_PER_INCH } from '../fit.js';

const obj = ([widthCm, depthCm, heightCm]) => ({ widthCm, depthCm, heightCm });
const door = ([widthCm, heightCm]) => ({ widthCm, heightCm });
const hall = ([widthCm, turnWidthCm, ceilingCm]) => ({ widthCm, turnWidthCm, ceilingCm });
// Same inputs and expectations as DoorCheckTest.kt / HallCheckTest.kt in Will It Fit 3.1.0.
const cases = [
  ['door: washing machine upright', checkDoor, [60, 60, 85], door([78, 200]), true, 'UPRIGHT', 18, false],
  ['door: wardrobe sideways', checkDoor, [100, 60, 201], door([78, 204]), true, 'UPRIGHT_SIDEWAYS', 3, false],
  ['door: wardrobe lying down', checkDoor, [100, 60, 201], door([78, 200]), true, 'ON_ITS_SIDE_SIDEWAYS', 18, false],
  ['door: upright wins over a larger lying margin', checkDoor, [77, 40, 199], door([78, 200]), true, 'UPRIGHT', 1, true],
  ['door: exact fit is tight', checkDoor, [78, 50, 200], door([78, 200]), true, null, 0, true],
  ['door: one millimetre too wide on every side', checkDoor, [78.1, 78.1, 200.1], door([78, 200]), false, null, -0.1, false],
  ['door: three-seat sofa misses', checkDoor, [220, 95, 85], door([78, 200]), false, 'ON_ITS_BACK_SIDEWAYS', -7, false],
  ['door: wider door passes sofa on its back', checkDoor, [220, 95, 85], door([90, 204]), true, 'ON_ITS_BACK_SIDEWAYS', 5, false],
  ['hall: washing machine upright', checkHall, [60, 60, 85], hall([78, 78, 240]), true, 'UPRIGHT', 18, false, 'WIDTH'],
  ['hall: two-seat sofa on its end', checkHall, [170, 90, 85], hall([100, 100, 240]), true, 'ON_ITS_SIDE', 15, false],
  ['hall: three-seat sofa misses the turn', checkHall, [220, 95, 85], hall([90, 90, 240]), false, 'ON_ITS_SIDE', 2 * (90 * Math.sqrt(2) - 85) - 95, false, 'TURN'],
  ['hall: wardrobe misses ceiling by 1 cm', checkHall, [100, 60, 201], hall([90, 90, 200]), false, 'UPRIGHT_SIDEWAYS', -1, false, 'CEILING'],
  ['hall: too wide, not too long', checkHall, [100, 100, 100], hall([90, 90, 240]), false, null, -10, false, 'WIDTH'],
];
for (const [name, check, dims, space, fits, carry, margin, tight, limit] of cases) {
  const v = check(obj(dims), space);
  assert.equal(v.fits, fits, `${name}: fits`);
  if (carry) assert.equal(v.carry, carry, `${name}: carry`);
  const tolerance = check === checkDoor && margin !== -0.1 ? 0.001 : 0.01;
  assert.ok(Math.abs(v.marginCm - margin) < tolerance, `${name}: margin ${v.marginCm}, expected ${margin}`);
  assert.equal(v.isTight, tight, `${name}: tight`);
  if (limit) assert.equal(v.limit, limit, `${name}: limiting side`);
  console.log(`PASS ${name}`);
}
// Analytical checks from HallCheckTest.kt also cover the 0.1° turn search.
for (const [a, b, w, expected] of [
  [100, 100, 0, 200 * Math.sqrt(2)],
  [80, 120, 0, (80 ** (2 / 3) + 120 ** (2 / 3)) ** 1.5],
  [90, 90, 80, 2 * (90 * Math.sqrt(2) - 80)],
]) assert.ok(Math.abs(turn(a, b, w).longestCm - expected) < 0.01);
assert.equal(turn(100, 100, 0).angleDeg, 45);
assert.ok(turn(90, 70, 80).longestCm < 0);
assert.equal(new Set(CARRIES.map(c => `${c.across}/${c.up}/${c.along}`)).size, 6);
assert.equal(TIGHT_CM, 2);
// The threshold is strict: 2 cm is not tight (also the app screenshot's verdict).
assert.equal(checkDoor(obj([76, 76, 198]), door([78, 200])).isTight, false);
console.log(`${cases.length} Kotlin verdict cases + turn geometry, six orientations and tight threshold passed.`);

// The stair flight is the app's check (StairsCheck.kt), tested case by case in app-parity.test.mjs.
const flight = { ...TYPICAL_STAIRS, widthCm: 90 };
assert.equal(checkStairs(obj([220, 95, 85]), flight).fits, true);
assert.equal(checkHall(obj([220, 95, 85]), hall([90, 90, 240])).fits, false);
assert.equal(checkStairs(obj([220, 95, 85]), { ...flight, widthCm: 84 }).limit, 'WIDTH');
// The pages' overall verdict needs one carry for the whole climb, as the app's checkStairs(turn = true).
// With a landing as wide as the stairs and a ceiling at the stair headroom it is that check exactly.
const pick = v => [v.fits, v.carry, v.marginCm, v.limit, v.isTight, v.turnAngleDeg];
let compared = 0;
for (const width of [70, 80, 90, 100]) for (const rise of [16, 18, 21]) for (const going of [22, 25, 30]) {
  const stairs = { widthCm: width, headroomCm: 200, riseCm: rise, goingCm: going };
  for (const dims of [[60, 66, 186], [160, 200, 25], [220, 95, 85], [100, 60, 201], [60, 60, 85], [180, 90, 75], [55, 45, 110]]) {
    const app = checkStairs(obj(dims), { ...stairs, turn: true });
    const site = checkStairsWithLanding(obj(dims), stairs, hall([width, width, 200]));
    assert.deepEqual(pick(site), pick(app), `${dims} on ${JSON.stringify(stairs)}`);
    compared++;
  }
}
// Review cases: the flight and the landing each clear a different way, which is not a yes.
const couch = { ...TYPICAL_STAIRS, widthCm: 90, headroomCm: 200, riseCm: 18, goingCm: 25 };
assert.equal(checkStairs(obj([60, 66, 186]), couch).fits, true);
assert.equal(checkHall(obj([60, 66, 186]), hall([90, 90, 240])).fits, true);
const fridge = checkStairsWithLanding(obj([60, 66, 186]), couch, hall([90, 90, 240]));
assert.deepEqual([fridge.fits, fridge.limit, Math.round(fridge.marginCm * 10) / 10], [false, 'HEADROOM', -23.7]);
const mattress = checkStairsWithLanding(obj([160, 200, 25]), { ...couch, widthCm: 80 }, hall([80, 80, 240]));
assert.deepEqual([mattress.fits, mattress.limit, Math.round(mattress.marginCm * 10) / 10], [false, 'TURN', -23.7]);
// A landing wider than the stairs is no more generous than the app, which turns at the stair width.
const wide = checkStairsWithLanding(obj([160, 200, 25]), { ...couch, widthCm: 80 }, hall([90, 90, 240]));
assert.deepEqual([wide.fits, wide.limit, Math.round(wide.marginCm * 10) / 10], [false, 'TURN', -23.7]);
// A narrower landing or a lower landing ceiling is what stops it, named as such.
assert.equal(checkStairsWithLanding(obj([60, 60, 85]), couch, hall([55, 90, 240])).limit, 'LANDING_WIDTH');
assert.equal(checkStairsWithLanding(obj([85, 85, 120]), couch, hall([90, 90, 100])).limit, 'CEILING');
console.log(`PASS stairs: one carry for the whole climb, equal to the app's turn check on ${compared} cases.`);

// New app presets match origin/main:fit/Presets.kt; website-only examples stay distinct.
assert.deepEqual(PRESETS.bed140, [150, 205, 95]);
assert.deepEqual(PRESETS.washer, [60, 60, 85]);
for (const id of ['bed180', 'mattress140', 'mattress160', 'mattress180', 'dryer']) {
  assert.equal(Object.hasOwn(PRESETS, id), false);
  assert.deepEqual(presetDimensions(id), WEB_EXAMPLES[id]);
}
assert.deepEqual(presetDimensions('washer', 'in'), [24, 24, 33].map(n => Math.fround(n * CM_PER_INCH)));
assert.deepEqual(presetDimensions('bed140', 'in'), [59, 81, 37].map(n => Math.fround(n * CM_PER_INCH)));
console.log('App presets, separate website examples and whole-inch conversion passed.');

// Lift checks: door clearance + cabin ceiling + diagonal floor placement.
const lift = (dw, dh, cw, cd, ch) => ({
  doorWidthCm: dw, doorHeightCm: dh, cabinWidthCm: cw, cabinDepthCm: cd, cabinHeightCm: ch,
});
assert.equal(checkLift(obj([60, 60, 85]), lift(80, 200, 100, 125, 210)).fits, true);
assert.equal(checkLift(obj([170, 90, 85]), lift(86, 200, 100, 125, 210)).fits, true); // stands on its end (85×170×90)
assert.equal(checkLift(obj([220, 95, 85]), lift(80, 200, 100, 125, 205)).fits, false); // 220 > 205 ceiling & floor diag
assert.equal(checkLift(obj([60, 66, 186]), lift(70, 190, 100, 125, 210)).fits, true); // clears 190 cm door upright
assert.equal(checkLift(obj([60, 66, 186]), lift(70, 180, 100, 125, 210)).fits, false); // 186 misses 180 door & 100×125 floor diag
assert.equal(checkLift(obj([100, 100, 100]), lift(80, 200, 120, 140, 210)).limit, 'DOOR_WIDTH');
assert.ok(liftFloor(20, 132, 100, 125).marginCm > 0);
assert.equal(presetDimensions('dishwasher').join('x'), '60x60x82');
console.log('Lift diagonal floor checks and extended web examples passed.');
