// The website's checks against the Will It Fit app's own test cases, so the site never answers
// "it fits" where the app says no. vectors/door.json and vectors/stairs.json are will-it-fit
// testdata/ (#169 and #182), read by the app's SharedVectorsTest on Android and iOS; vectors/SOURCE.json
// records the commit and SHA-256 of each copy, and vectors/check-upstream.mjs compares them with the
// app's main branch. The other cases are copied from the app's HallCheckTest, LiftCheckTest,
// StairsCheckTest, BootCheckTest and CarBootCheckTest (main, 10/12).
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const core = require('../fit-core.js');
const { checkDoor, checkHall, checkLift, liftFloor, checkStairs, turn, checkBoot, checkCarBoot, BOOT_PRESETS, PRESETS, TYPICAL_STAIRS } = core;
const f = Math.fround;
const obj = (widthCm, depthCm, heightCm) => ({ widthCm, depthCm, heightCm });
const near = (actual, expected, tol, msg) => assert.ok(Math.abs(actual - expected) <= tol, `${msg}: ${actual}, expected ${expected}`);
let count = 0;
const pass = name => { count++; };

// ---- The shared vectors are the app's files, unedited ----
const vectorSource = JSON.parse(readFileSync(new URL('./vectors/SOURCE.json', import.meta.url), 'utf8'));
for (const [file, record] of Object.entries(vectorSource.files)) {
  const sha256 = createHash('sha256').update(readFileSync(new URL(`./vectors/${file}`, import.meta.url))).digest('hex');
  assert.equal(sha256, record.sha256, `vectors/${file} differs from the app's copy at ${record.commit}: copy it again from will-it-fit testdata/ and update SOURCE.json`);
  pass(`${file} source`);
}

// ---- Door: the shared vectors ----
const doorVectors = JSON.parse(readFileSync(new URL('./vectors/door.json', import.meta.url), 'utf8'));
for (const [i, c] of doorVectors.cases.entries()) {
  const v = checkDoor(c.object, c.door);
  const name = `door vector ${i}`;
  assert.equal(v.fits, c.expected.fits, `${name}: fits`);
  assert.equal(v.carry, c.expected.carry, `${name}: carry`);
  near(v.marginCm, c.expected.marginCm, doorVectors.toleranceCm, `${name}: margin`);
  assert.equal(v.isTight, c.expected.isTight, `${name}: tight`);
  pass(name);
}

// ---- Hallway: HallCheckTest ----
{
  const dims = id => obj(...PRESETS[id]);
  const hall = (widthCm, turnWidthCm, ceilingCm) => ({ widthCm, turnWidthCm, ceilingCm });
  const sq2 = f(Math.sqrt(2));
  near(turn(100, 100, 0).longestCm, 200 * sq2, 0.01, 'thin pole, square corner'); near(turn(100, 100, 0).angleDeg, 45, 0.1, 'thin pole angle'); pass('pole');
  near(turn(80, 120, 0).longestCm, f((80 ** (2 / 3) + 120 ** (2 / 3)) ** 1.5), 0.01, 'thin pole, uneven corner'); pass('uneven');
  near(turn(90, 90, 80).longestCm, 2 * (90 * sq2 - 80), 0.01, 'wider object, shorter length'); pass('wider');
  assert.ok(turn(90, 70, 80).longestCm < 0, 'too wide for one hallway'); pass('too wide turn');
  let v = checkHall(dims('washer'), hall(78, 78, 240));
  assert.deepEqual([v.fits, v.carry, v.limit, v.isTight], [true, 'UPRIGHT', 'WIDTH', false]); near(v.marginCm, 18, 0.01, 'washer turn'); pass('washer');
  v = checkHall(dims('sofa2'), hall(100, 100, 240));
  assert.deepEqual([v.fits, v.carry], [true, 'ON_ITS_SIDE']); near(v.marginCm, 15, 0.01, 'sofa2 turn'); pass('sofa2');
  v = checkHall(dims('sofa3'), hall(90, 90, 240));
  assert.deepEqual([v.fits, v.carry, v.limit], [false, 'ON_ITS_SIDE', 'TURN']); near(v.marginCm, 2 * (90 * sq2 - 85) - 95, 0.01, 'sofa3 turn'); pass('sofa3');
  v = checkHall(dims('wardrobe'), hall(90, 90, 200));
  assert.deepEqual([v.fits, v.carry, v.limit], [false, 'UPRIGHT_SIDEWAYS', 'CEILING']); near(v.marginCm, -1, 0.01, 'wardrobe ceiling'); pass('wardrobe');
  v = checkHall(obj(100, 100, 100), hall(90, 90, 240));
  assert.deepEqual([v.fits, v.limit], [false, 'WIDTH']); near(v.marginCm, -10, 0.01, 'too wide hallway'); pass('too wide hall');
}

// ---- Lift: LiftCheckTest ----
const lift = (doorWidthCm, doorHeightCm, cabinWidthCm, cabinDepthCm, cabinHeightCm) =>
  ({ doorWidthCm, doorHeightCm, cabinWidthCm, cabinDepthCm, cabinHeightCm });
const LIFT = lift(80, 200, 100, 125, 210);
{
  const v = checkLift(obj(60, 60, 85), LIFT);
  assert.ok(v.fits && ['UPRIGHT', 'UPRIGHT_SIDEWAYS'].includes(v.carry) && !v.diagonal);
  near(v.marginCm, 20, 0.001, 'washer fits small lift upright'); pass();
}
{
  const sofa = obj(220, 95, 85);
  const low = lift(100, 230, 100, 125, 210);
  assert.equal(checkLift(sofa, low).fits, false);
  const high = checkLift(sofa, { ...low, cabinHeightCm: 230 });
  assert.ok(high.fits);
  assert.equal(core.CARRIES.find(c => c.id === high.carry).up, 'widthCm');
  assert.equal(checkLift(sofa, { ...low, doorHeightCm: 210, cabinHeightCm: 230 }).fits, false); pass();
}
{
  const o = obj(140, 10, 200);
  const l = lift(110, 210, 110, 110, 210);
  assert.equal(checkLift(o, { ...l, doorWidthCm: 20 }).fits, false);
  const v = checkLift(o, l);
  assert.ok(v.fits && v.diagonal && v.carry.startsWith('UPRIGHT'));
  near(v.angleDeg, 45, 0.01, 'long thin object angle');
  near(v.marginCm, 110 - 150 / Math.sqrt(2), 0.01, 'long thin object margin'); pass();
}
{
  const { marginCm, angleDeg } = liftFloor(12, 145, 100, 125);
  const a = angleDeg * Math.PI / 180;
  assert.ok(marginCm >= 0 && 12 * Math.cos(a) + 145 * Math.sin(a) <= 100.001 && 12 * Math.sin(a) + 145 * Math.cos(a) <= 125.001);
  assert.ok(liftFloor(30, 160, 100, 125).marginCm < 0); pass();
}
{
  // Cabin placement alone does not prove entry.
  const l = lift(82, 200, 205, 90, 210);
  const v = checkLift(obj(200, 78, 190), l);
  assert.equal(v.fits, false);
  assert.equal(v.limit, 'ENTRY');
  assert.equal(checkLift(obj(200, 78, 190), { ...l, cabinWidthCm: 420 }).fits, false);
  assert.equal(checkLift(obj(90, 120, 180), lift(100, 200, 125, 100, 210)).fits, false); pass();
}
{
  const v = checkLift(obj(120, 50, 180), lift(85, 190, 220, 85, 200));
  assert.ok(v.fits); assert.equal(v.angleDeg, 90); assert.equal(v.diagonal, false); pass();
}
{
  const sofa = obj(200, 45, 105);
  const l = lift(100, 195, 170, 198, 210);
  const diagonal = checkLift(sofa, l);
  assert.ok(diagonal.fits && diagonal.diagonal);
  const straight = checkLift(sofa, { ...l, cabinDepthCm: 210 });
  assert.ok(straight.fits && !straight.diagonal); pass();
}
assert.equal(checkLift(obj(150, 100, 250), LIFT).fits, false); pass();
for (const bad of [0, -1, NaN, Infinity, 1001]) {
  assert.equal(checkLift(obj(60, 60, 85), { ...LIFT, doorWidthCm: bad }).fits, false);
  assert.equal(checkLift(obj(60, 60, 85), { ...LIFT, cabinDepthCm: bad }).fits, false);
}
checkLift(obj(0, 1, 1), LIFT); pass();
{
  const tall = obj(60, 60, 220);
  assert.equal(checkLift(tall, lift(80, 240, 100, 125, 210)).limit, 'CABIN_HEIGHT');
  assert.equal(checkLift(tall, lift(80, 210, 100, 125, 240)).limit, 'DOOR_HEIGHT');
  assert.equal(checkLift(obj(60, 60, 85), { ...LIFT, doorWidthCm: 50 }).limit, 'DOOR_WIDTH');
  assert.equal(checkLift(obj(90, 150, 200), { ...LIFT, doorWidthCm: 160, doorHeightCm: 210 }).limit, 'CABIN_FLOOR'); pass();
}
{
  const o = obj(60, 80, 100);
  assert.equal(checkLift(o, lift(60, 100, 80, 60, 100)).fits, false);
  const v = checkLift(o, lift(60, 100, 60, 80, 100));
  assert.ok(v.fits && v.isTight); assert.equal(v.angleDeg, 0); pass();
}

// ---- Stairs: the shared vectors (one carry clears the flight and the landing) ----
const stairsVectors = JSON.parse(readFileSync(new URL('./vectors/stairs.json', import.meta.url), 'utf8'));
for (const c of stairsVectors.cases) {
  const v = checkStairs(c.object, c.stairs);
  const name = `stairs vector "${c.name}"`;
  assert.equal(v.fits, c.expected.fits, `${name}: fits`);
  assert.equal(v.carry, c.expected.carry, `${name}: carry`);
  near(v.marginCm, c.expected.marginCm, stairsVectors.toleranceCm, `${name}: margin`);
  assert.equal(v.limit, c.expected.limit, `${name}: limit`);
  assert.equal(v.isTight, c.expected.isTight, `${name}: tight`);
  pass(name);
}

// ---- Stairs: StairsCheckTest ----
const sofa = obj(220, 95, 85);
const straightStairs = { ...TYPICAL_STAIRS, widthCm: 90 };
near(core.stairsPitchDeg(straightStairs), 35.7539, 0.001, 'pitch');
{
  const narrow = checkStairs(sofa, TYPICAL_STAIRS);
  assert.equal(narrow.fits, false); assert.equal(narrow.limit, 'WIDTH'); near(narrow.marginCm, -5, 0.001, 'narrow');
  const wide = checkStairs(sofa, straightStairs);
  assert.ok(wide.fits); assert.equal(wide.carry, 'ON_ITS_BACK_SIDEWAYS'); near(wide.marginCm, 5, 0.001, 'wide'); pass();
}
{
  const landing = turn(90, 90, 85);
  near(landing.longestCm, 84.5584, 0.001, 'landing');
  const v = checkStairs(sofa, { ...straightStairs, turn: true });
  assert.equal(v.fits, false); assert.equal(v.limit, 'HEADROOM');
  near(v.marginCm, -57.6931, 0.001, 'headroom miss'); near(v.turnAngleDeg, 45, 0.001, 'turn angle');
  const turnOnly = checkStairs(sofa, { ...straightStairs, headroomCm: 300, turn: true });
  assert.equal(turnOnly.fits, false); assert.equal(turnOnly.limit, 'TURN');
  near(turnOnly.marginCm, -10.4416, 0.001, 'turn miss'); pass();
}
{
  const inch = { widthCm: f(36 * 2.54), headroomCm: f(80 * 2.54), riseCm: f(8 * 2.54), goingCm: f(10 * 2.54), turn: false };
  for (const stairs of [TYPICAL_STAIRS, inch]) for (const t of [false, true]) {
    const v = checkStairs(obj(60, 60, 85), { ...stairs, turn: t });
    assert.ok(v.fits && v.carry.startsWith('UPRIGHT'));
  }
  pass();
}
{
  const v = checkStairs(obj(100, 60, 201), TYPICAL_STAIRS);
  assert.ok(v.fits && !v.carry.startsWith('UPRIGHT'));
  assert.ok(checkStairs(obj(60, 60, 85), { ...TYPICAL_STAIRS, widthCm: 61 }).isTight); pass();
}
for (const bad of [{ widthCm: NaN }, { headroomCm: Infinity }, { widthCm: 0 }, { headroomCm: 1001 },
  { riseCm: 9.9 }, { riseCm: 30.1 }, { goingCm: 14.9 }, { goingCm: 40.1 }]) {
  assert.equal(checkStairs(sofa, { ...TYPICAL_STAIRS, ...bad }).fits, false);
}
assert.equal(checkStairs(obj(NaN, 60, 85), straightStairs).fits, false); pass();

// ---- Boot: BootCheckTest and CarBootCheckTest ----
const boot = (openingWidthCm, openingHeightCm, lengthCm, widthCm, heightCm, seatsDownLengthCm = null) =>
  ({ openingWidthCm, openingHeightCm, lengthCm, widthCm, heightCm, seatsDownLengthCm });
const ESTATE = BOOT_PRESETS.estate;
{
  const v = checkBoot(obj(50, 40, 30), boot(108, 80, 103, 104, 68));
  assert.ok(v.fits && !v.isTight); assert.equal(v.carry, 'UPRIGHT'); assert.equal(v.limit, 'HEIGHT');
  near(v.marginCm, 38, 0.001, 'small box'); pass();
}
{
  const roomy = boot(100, 100, 100, 100, 100);
  for (const [key, limit] of [['openingWidthCm', 'OPENING_WIDTH'], ['openingHeightCm', 'OPENING_HEIGHT'], ['lengthCm', 'LENGTH'], ['widthCm', 'WIDTH'], ['heightCm', 'HEIGHT']]) {
    const v = checkBoot(obj(60, 60, 60), { ...roomy, [key]: 56 });
    assert.equal(v.fits, false); assert.equal(v.limit, limit); near(v.marginCm, -4, 0.001, limit);
  }
  pass();
}
{
  const v = checkBoot(obj(70, 40, 60), boot(100, 100, 100, 100, 80));
  assert.ok(v.fits); assert.equal(v.carry, 'ON_ITS_BACK'); near(v.marginCm, 30, 0.001, 'largest margin wins');
  assert.equal(checkBoot(obj(60, 60, 60), boot(100, 100, 100, 100, 100)).carry, 'UPRIGHT');
  const narrow = checkBoot(obj(60, 60, 60), boot(58, 80, 103, 104, 68));
  assert.equal(narrow.fits, false); assert.equal(narrow.limit, 'OPENING_WIDTH'); near(narrow.marginCm, -2, 0.001, 'narrow opening'); pass();
}
for (const gap of [0, 1.9, 2]) {
  const v = checkBoot(obj(60, 60, 60), boot(80, 80, f(60 + gap), 80, 80));
  assert.ok(v.fits); assert.equal(v.isTight, gap < 2);
}
pass();
{
  const dims = obj(70, 40, 100);
  for (const carry of core.CARRIES) {
    const v = checkBoot(dims, boot(dims[carry.across], dims[carry.up], dims[carry.along], dims[carry.across], dims[carry.up]));
    assert.ok(v.fits); assert.equal(v.carry, carry.id);
  }
  pass();
}
const corridor = boot(110, 70, 120, 110, 70);
const longBox = obj(140, 10, 60);
function assertInside(o, b, v) {
  const carry = core.CARRIES.find(c => c.id === v.carry);
  const angle = v.angleDeg * Math.PI / 180;
  const xs = [], zs = [];
  for (const x of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) {
    const across = o[carry.across] * x, along = o[carry.along] * z;
    xs.push(across * Math.cos(angle) + along * Math.sin(angle));
    zs.push(-across * Math.sin(angle) + along * Math.cos(angle));
  }
  const width = Math.max(...xs) - Math.min(...xs), length = Math.max(...zs) - Math.min(...zs);
  const lengthCm = v.rearSeatsDown ? b.seatsDownLengthCm : b.lengthCm;
  assert.ok(width <= b.openingWidthCm + 0.0001 && width <= b.widthCm + 0.0001 && length <= lengthCm + 0.0001, `inside ${JSON.stringify(v)}`);
  assert.ok(o[carry.up] <= b.openingHeightCm && o[carry.up] <= b.heightCm && v.marginCm >= 0);
}
{
  const v = checkCarBoot(longBox, corridor);
  assert.ok(v.fits && v.diagonal && !v.rearSeatsDown); assertInside(longBox, corridor, v);
  assert.equal(checkCarBoot(longBox, { ...corridor, openingWidthCm: 40 }).fits, false);
  const cube = obj(60, 60, 60);
  assert.equal(checkCarBoot(cube, { ...corridor, openingHeightCm: 59 }).fits, false);
  assert.equal(checkCarBoot(cube, { ...corridor, heightCm: 59 }).fits, false); pass();
}
{
  const v = checkCarBoot(obj(50, 40, 30), { ...corridor, seatsDownLengthCm: 180 });
  assert.ok(v.fits && !v.diagonal && !v.rearSeatsDown);
  assert.deepEqual(v, checkBoot(obj(50, 40, 30), corridor));
  const d = checkCarBoot(longBox, { ...corridor, seatsDownLengthCm: 180 });
  assert.ok(d.fits && d.diagonal && !d.rearSeatsDown); pass();
}
{
  const o = obj(160, 40, 50);
  assert.equal(checkBoot(o, ESTATE).fits, false);
  const v = checkCarBoot(o, ESTATE);
  assert.ok(v.fits && v.rearSeatsDown && !v.diagonal); assertInside(o, ESTATE, v);
  assert.equal(checkCarBoot(obj(250, 150, 120), ESTATE).fits, false); pass();
}
{
  const o = obj(205, 10, 60);
  const b = { ...corridor, lengthCm: 100, seatsDownLengthCm: 190 };
  const v = checkCarBoot(o, b);
  assert.ok(v.fits && v.rearSeatsDown && v.diagonal); assertInside(o, b, v); pass();
}
assert.equal(checkCarBoot(obj(160, 40, 50), { ...ESTATE, seatsDownLengthCm: null }).fits, false);
assert.equal(checkCarBoot(longBox, { ...corridor, seatsDownLengthCm: 100 }).rearSeatsDown, false); pass();
for (const bad of [0, -1, 0.9, 1001, NaN, Infinity, -Infinity]) {
  for (const key of ['openingWidthCm', 'openingHeightCm', 'lengthCm', 'widthCm', 'heightCm', 'seatsDownLengthCm']) {
    const v = checkCarBoot(longBox, { ...corridor, [key]: bad });
    assert.equal(v.fits, false); assert.ok(Number.isFinite(v.marginCm));
  }
  for (const key of ['widthCm', 'depthCm', 'heightCm']) assert.equal(checkCarBoot({ ...longBox, [key]: bad }, corridor).fits, false);
}
pass();
assert.equal(Object.keys(BOOT_PRESETS).length, 25);
for (const [id, b] of Object.entries(BOOT_PRESETS)) {
  assert.ok(core.bootValid(b), id);
  if (b.seatsDownLengthCm !== null) assert.ok(b.seatsDownLengthCm > b.lengthCm, id);
  for (const w of [10, 60, 105, 140, 190, 250]) for (const d of [10, 50, 90]) for (const h of [30, 60, 100, 150]) {
    const o = obj(w, d, h);
    const v = checkCarBoot(o, b);
    if (v.fits) assertInside(o, b, v);
  }
}
assert.equal(BOOT_PRESETS.van.seatsDownLengthCm, null);
pass();

// ---- Presets: Presets.kt ----
assert.deepEqual(PRESETS.fridge, [60, 66, 186]);
assert.deepEqual(PRESETS.sofa3, [220, 95, 85]);
pass();

console.log(`${count} app parity checks passed (vector sources, door and stairs vectors, hallway, lift, stairs, boot, presets).`);
