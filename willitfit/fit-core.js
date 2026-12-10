/* Will It Fit, the app's fit logic for the website: one copy for every page.
   Ported from the Android app (fit/DoorCheck.kt, HallCheck.kt, LiftCheck.kt, StairsCheck.kt,
   BootCheck.kt, Presets.kt, BootPresets.kt). Math.fround keeps Kotlin's Float arithmetic; angles
   use doubles, as Kotlin does. Plain script: pages load it with <script src>, fit.js imports it,
   and Node can require it. It defines globalThis.WillItFitCore and has no other side effect. */
(function (root) {
  'use strict';

  var f = Math.fround;
  var MIN_CM = 1;
  var MAX_CM = 1000;
  var TIGHT_CM = 2;
  var CM_PER_INCH = f(2.54);

  // Float.nextUp() / nextDown() for 32-bit floats.
  var fbuf = new Float32Array(1);
  var ibuf = new Int32Array(fbuf.buffer);
  var MIN_FLOAT = 1.401298464324817e-45;
  function nextUp(x) {
    x = f(x);
    if (x !== x || x === Infinity) return x;
    if (x === 0) return f(MIN_FLOAT);
    fbuf[0] = x; ibuf[0] += x > 0 ? 1 : -1; return fbuf[0];
  }
  function nextDown(x) {
    x = f(x);
    if (x !== x || x === -Infinity) return x;
    if (x === 0) return -f(MIN_FLOAT);
    fbuf[0] = x; ibuf[0] += x > 0 ? -1 : 1; return fbuf[0];
  }

  function validLength(cm) { return typeof cm === 'number' && isFinite(cm) && cm >= MIN_CM && cm <= MAX_CM; }
  function allValid(list) { return list.every(validLength); }

  // Kotlin enum order: it is the final tie-breaker in every check.
  var CARRIES = [
    { id: 'UPRIGHT', across: 'widthCm', up: 'heightCm', along: 'depthCm', isUpright: true },
    { id: 'UPRIGHT_SIDEWAYS', across: 'depthCm', up: 'heightCm', along: 'widthCm', isUpright: true },
    { id: 'ON_ITS_SIDE', across: 'heightCm', up: 'widthCm', along: 'depthCm', isUpright: false },
    { id: 'ON_ITS_SIDE_SIDEWAYS', across: 'depthCm', up: 'widthCm', along: 'heightCm', isUpright: false },
    { id: 'ON_ITS_BACK', across: 'widthCm', up: 'depthCm', along: 'heightCm', isUpright: false },
    { id: 'ON_ITS_BACK_SIDEWAYS', across: 'heightCm', up: 'depthCm', along: 'widthCm', isUpright: false }
  ].map(function (carry, ordinal) { carry.ordinal = ordinal; return Object.freeze(carry); });

  function side(obj, key) { return f(obj[key]); }
  function objValid(obj) { return allValid([obj.widthCm, obj.depthCm, obj.heightCm]); }
  function tight(fits, marginCm) { return fits && marginCm < TIGHT_CM; }

  // Kotlin minBy: the first of equal minima wins.
  function minGap(gaps) {
    return gaps.reduce(function (a, b) { return b.gap < a.gap ? b : a; });
  }
  function negativeSum(values) {
    return values.reduce(function (sum, v) { return sum + Math.min(v, 0); }, 0);
  }
  // Fitting verdicts: upright first, then the larger margin, then the declared order.
  function fittingOrder(a, b) {
    return Number(b.carry.isUpright) - Number(a.carry.isUpright) || b.marginCm - a.marginCm || a.carry.ordinal - b.carry.ordinal;
  }
  // Misses: what they miss by in total, then the declared order.
  function missOrder(a, b) { return b.missing - a.missing || a.carry.ordinal - b.carry.ordinal; }
  function pick(all) {
    var fitting = all.filter(function (v) { return v.fits; });
    var best = fitting.length ? fitting.sort(fittingOrder)[0] : all.slice().sort(missOrder)[0];
    var out = {};
    for (var k in best) if (k !== 'missing') out[k] = best[k];
    out.carry = best.carry.id;
    out.isTight = tight(out.fits, out.marginCm);
    return out;
  }

  // Typical objects, width × depth × height in cm, from fit/Presets.kt.
  var PRESETS = {
    sofa2: [170, 90, 85],
    sofa3: [220, 95, 85],
    bed140: [150, 205, 95],
    bed160: [170, 215, 95],
    wardrobe: [100, 60, 201],
    fridge: [60, 66, 186],
    washer: [60, 60, 85],
    tv55: [123, 25, 77],
    tv65: [145, 29, 90],
    bike: [178, 60, 105],
    stroller: [60, 90, 105]
  };

  // ---- Door (DoorCheck.kt) ----
  function checkDoor(obj, door) {
    var all = CARRIES.map(function (carry) {
      var width = f(f(door.widthCm) - side(obj, carry.across));
      var height = f(f(door.heightCm) - side(obj, carry.up));
      return { carry: carry, marginCm: Math.min(width, height), limit: width <= height ? 'WIDTH' : 'HEIGHT' };
    });
    var fitting = all.filter(function (v) { return v.marginCm >= 0; });
    var best = fitting.length ? fitting.sort(fittingOrder)[0]
      : all.sort(function (a, b) { return b.marginCm - a.marginCm || a.carry.ordinal - b.carry.ordinal; })[0];
    var fits = fitting.length > 0;
    return { fits: fits, carry: best.carry.id, marginCm: best.marginCm, limit: best.limit, isTight: tight(fits, best.marginCm) };
  }

  // ---- Hallway turn (HallCheck.kt) ----
  function turn(widthCm, turnWidthCm, acrossCm) {
    var a = f(widthCm), b = f(turnWidthCm), w = f(acrossCm);
    if (w > a || w > b) return { longestCm: f(Math.min(a, b) - w), angleDeg: 45 };
    var best = Number.MAX_VALUE, bestDeg = 45;
    for (var i = 1; i < 900; i++) {
      var deg = i / 10;
      var t = deg * Math.PI / 180;
      var s = Math.sin(t), c = Math.cos(t);
      var length = (a * s + b * c - w) / (s * c);
      if (length < best) { best = length; bestDeg = deg; }
    }
    return { longestCm: f(best), angleDeg: f(bestDeg) };
  }

  function checkHall(obj, hall) {
    var narrowest = Math.min(f(hall.widthCm), f(hall.turnWidthCm));
    return pick(CARRIES.map(function (carry) {
      var across = side(obj, carry.across), along = side(obj, carry.along);
      var widthGap = f(narrowest - across);
      var ceilingGap = f(f(hall.ceilingCm) - side(obj, carry.up));
      var corner = turn(hall.widthCm, hall.turnWidthCm, Math.min(across, narrowest));
      var turnGap = f(corner.longestCm - along);
      var gaps = [{ limit: 'CEILING', gap: ceilingGap }, { limit: 'WIDTH', gap: widthGap }];
      // Too wide for a hallway, it never gets to the turn: the width is what stops it.
      if (widthGap >= 0) gaps.push({ limit: 'TURN', gap: turnGap });
      var t = minGap(gaps);
      return {
        fits: t.gap >= 0, carry: carry, marginCm: t.gap, limit: t.limit, angleDeg: corner.angleDeg,
        missing: f(negativeSum([widthGap, ceilingGap, turnGap]))
      };
    }));
  }

  // ---- Lift (LiftCheck.kt) ----
  // Best floor clearance and angle, from the object's across side to the cabin width.
  function liftFloor(across, along, width, depth, opening) {
    across = f(across); along = f(along); width = f(width); depth = f(depth);
    opening = opening === undefined ? Infinity : f(opening);
    function gap(deg) {
      var t = deg * Math.PI / 180;
      var c = Math.cos(t), s = Math.sin(t);
      var floor = Math.min(width - across * c - along * s, depth - across * s - along * c);
      if (opening === Infinity) return f(floor);
      // Slide along the long axis until the near corner crosses the sill, then push straight in.
      return f(Math.min(floor, opening - Math.min(across / c, across * c + along * s)));
    }
    var straight = Math.min(f(width - across), f(depth - along), f(opening - across));
    var turned = Math.min(f(width - along), f(depth - across), f(opening - along));
    // A straight placement is easier to carry and explain, even if a diagonal has more clearance.
    if (Math.max(straight, turned) >= 0) return straight >= turned ? { marginCm: straight, angleDeg: 0 } : { marginCm: turned, angleDeg: 90 };
    var bestAngle = 0, best = straight, i, angle, margin;
    for (i = 1; i <= 900; i++) {
      angle = i / 10;
      margin = gap(angle);
      if (margin > best) { best = margin; bestAngle = angle; }
    }
    // Refine around the sweep's maximum to resolve near-touching corners.
    var start = Math.max(0, bestAngle - 0.1), end = Math.min(90, bestAngle + 0.1);
    for (i = 0; i <= 200; i++) {
      angle = start + (end - start) * i / 200;
      margin = gap(angle);
      if (margin > best) { best = margin; bestAngle = angle; }
    }
    return { marginCm: best, angleDeg: f(bestAngle) };
  }

  // A level entry path, valid for any position of the opening on the front wall.
  function liftEntry(across, along, lift) {
    var door = Math.min(f(lift.doorWidthCm), f(lift.cabinWidthCm));
    var depth = f(lift.cabinDepthCm);
    var straight = Math.min(f(door - across), f(depth - along));
    if (straight >= 0) return { marginCm: straight, angleDeg: 0 };
    // From the nearer jamb towards the far wall, at least this much width is available.
    var run = (f(lift.cabinWidthCm) + door) / 2;
    var sweepGap = f(run - Math.hypot(across, along));
    if (sweepGap >= 0 && across < Math.min(door, depth)) {
      // Between 0.1° samples, linear interpolation errs by at most max|F''| * step² / 8.
      var step = Math.PI / 1800;
      var padded = nextUp(f(across + f(f(door + depth) + f(2 * along)) * step * step / 8));
      var turnGap = f(nextDown(turn(door, depth, padded).longestCm) - along);
      var pivot = Math.min(sweepGap, f(door - padded), f(depth - padded), turnGap);
      if (pivot >= 0) return { marginCm: pivot, angleDeg: 90 };
    }
    var width = f(run);
    return liftFloor(across, along, width > run ? nextDown(width) : width, depth, door);
  }

  function liftValid(lift) {
    return allValid([lift.doorWidthCm, lift.doorHeightCm, lift.cabinWidthCm, lift.cabinDepthCm, lift.cabinHeightCm]);
  }

  function checkLift(obj, lift) {
    // A half-typed size never fits: a NaN would otherwise lose every comparison and pass.
    if (!objValid(obj) || !liftValid(lift)) {
      return { fits: false, carry: CARRIES[0].id, marginCm: 0, limit: 'DOOR_WIDTH', angleDeg: 0, diagonal: false, isTight: false };
    }
    return pick(CARRIES.map(function (carry) {
      var across = side(obj, carry.across), up = side(obj, carry.up), along = side(obj, carry.along);
      var floor = liftFloor(across, along, lift.cabinWidthCm, lift.cabinDepthCm);
      var gaps = [
        { limit: 'DOOR_WIDTH', gap: f(f(lift.doorWidthCm) - across) },
        { limit: 'DOOR_HEIGHT', gap: f(f(lift.doorHeightCm) - up) },
        { limit: 'CABIN_HEIGHT', gap: f(f(lift.cabinHeightCm) - up) },
        { limit: 'CABIN_FLOOR', gap: floor.marginCm }
      ];
      var t = minGap(gaps);
      var entry = t.gap >= 0 ? liftEntry(across, along, lift) : { marginCm: t.gap, angleDeg: floor.angleDeg };
      var limit = entry.marginCm < t.gap ? 'ENTRY' : t.limit;
      var margin = limit === 'ENTRY' && entry.marginCm < 0 ? 0 : Math.min(entry.marginCm, t.gap);
      var angle = entry.marginCm < 0 ? floor.angleDeg : entry.angleDeg;
      return {
        fits: entry.marginCm >= 0, carry: carry, marginCm: margin, limit: limit,
        diagonal: angle > 0 && angle < 90, angleDeg: angle,
        missing: negativeSum(gaps.map(function (g) { return g.gap; }))
      };
    }));
  }

  // ---- Stairs (StairsCheck.kt) ----
  var STAIRS_RISE_CM = [10, 30];
  var STAIRS_GOING_CM = [15, 40];
  var TYPICAL_STAIRS = { widthCm: 80, headroomCm: 200, riseCm: 18, goingCm: 25, turn: false };

  function stairsValid(stairs) {
    return allValid([stairs.widthCm, stairs.headroomCm, stairs.riseCm, stairs.goingCm]) &&
      stairs.riseCm >= STAIRS_RISE_CM[0] && stairs.riseCm <= STAIRS_RISE_CM[1] &&
      stairs.goingCm >= STAIRS_GOING_CM[0] && stairs.goingCm <= STAIRS_GOING_CM[1];
  }
  function stairsPitchDeg(stairs) {
    return f(Math.atan(f(f(stairs.riseCm) / f(stairs.goingCm))) * (180 / Math.PI));
  }

  // Resting on the step noses, tilted along the flight; carried level around a landing.
  function checkStairs(obj, stairs) {
    if (!objValid(obj) || !stairsValid(stairs)) {
      return { fits: false, carry: CARRIES[0].id, marginCm: 0, limit: 'WIDTH', pitchDeg: 0, turnAngleDeg: 0, isTight: false };
    }
    var width = f(stairs.widthCm), headroom = f(stairs.headroomCm);
    var pitch = stairsPitchDeg(stairs);
    var clearance = f(headroom * f(Math.cos(pitch * (Math.PI / 180))));
    return pick(CARRIES.map(function (carry) {
      var across = side(obj, carry.across);
      var widthGap = f(width - across);
      var headGap = f(Math.min(clearance, stairs.turn ? headroom : clearance) - side(obj, carry.up));
      var landing = stairs.turn ? turn(width, width, Math.min(across, width)) : null;
      var turnGap = landing ? f(landing.longestCm - side(obj, carry.along)) : null;
      var gaps = [{ limit: 'HEADROOM', gap: headGap }, { limit: 'WIDTH', gap: widthGap }];
      if (widthGap >= 0 && turnGap !== null) gaps.push({ limit: 'TURN', gap: turnGap });
      var t = minGap(gaps);
      return {
        fits: t.gap >= 0, carry: carry, marginCm: t.gap, limit: t.limit, pitchDeg: pitch,
        turnAngleDeg: landing ? landing.angleDeg : 0,
        missing: negativeSum(turnGap === null ? [widthGap, headGap] : [widthGap, headGap, turnGap])
      };
    }));
  }

  // The stairs pages ask for the landing apart from the flight. As in the app's checkStairs with a turn,
  // one carry has to clear the whole climb: the narrowest of the stairs and the landing, the lower of the
  // tilted headroom and the landing ceiling, and the turn. The app turns at the stair width, so a landing
  // wider than the stairs counts as the stair width: the landing fields can only make the answer stricter.
  // With a landing as wide as the stairs and a ceiling at the stair headroom, this is
  // checkStairs({...stairs, turn: true}) exactly.
  function checkStairsWithLanding(obj, stairs, landing) {
    if (!objValid(obj) || !stairsValid(stairs) || !landing ||
        !allValid([landing.widthCm, landing.turnWidthCm, landing.ceilingCm])) {
      return { fits: false, carry: CARRIES[0].id, marginCm: 0, limit: 'WIDTH', pitchDeg: 0, turnAngleDeg: 0, isTight: false };
    }
    var width = f(stairs.widthCm), headroom = f(stairs.headroomCm);
    var pitch = stairsPitchDeg(stairs);
    var clearance = f(headroom * f(Math.cos(pitch * (Math.PI / 180))));
    var ceiling = f(landing.ceilingCm);
    var landingNarrowest = Math.min(f(landing.widthCm), f(landing.turnWidthCm));
    var narrowest = Math.min(width, landingNarrowest);
    var widthLimit = landingNarrowest < width ? 'LANDING_WIDTH' : 'WIDTH';
    var headLimit = ceiling < clearance ? 'CEILING' : 'HEADROOM';
    return pick(CARRIES.map(function (carry) {
      var across = side(obj, carry.across);
      var widthGap = f(narrowest - across);
      var headGap = f(Math.min(clearance, ceiling) - side(obj, carry.up));
      var corner = turn(Math.min(f(landing.widthCm), width), Math.min(f(landing.turnWidthCm), width), Math.min(across, narrowest));
      var turnGap = f(corner.longestCm - side(obj, carry.along));
      var gaps = [{ limit: headLimit, gap: headGap }, { limit: widthLimit, gap: widthGap }];
      if (widthGap >= 0) gaps.push({ limit: 'TURN', gap: turnGap });
      var t = minGap(gaps);
      return {
        fits: t.gap >= 0, carry: carry, marginCm: t.gap, limit: t.limit, pitchDeg: pitch,
        turnAngleDeg: corner.angleDeg, missing: negativeSum([widthGap, headGap, turnGap])
      };
    }));
  }

  // ---- Car boot (BootCheck.kt) ----
  // openingWidthCm, openingHeightCm, lengthCm (seats up), widthCm (between wheel arches),
  // heightCm (usable height, to the shelf), seatsDownLengthCm (optional).
  function bootValid(boot) {
    var list = [boot.openingWidthCm, boot.openingHeightCm, boot.lengthCm, boot.widthCm, boot.heightCm];
    if (boot.seatsDownLengthCm !== undefined && boot.seatsDownLengthCm !== null) list.push(boot.seatsDownLengthCm);
    return allValid(list);
  }

  // Width × length of the oriented box on the floor, including its diagonal yaw.
  function bootFootprint(obj, carry, angleDeg) {
    var across = side(obj, carry.across), along = side(obj, carry.along);
    if (!angleDeg) return { acrossCm: across, alongCm: along };
    var angle = angleDeg * (Math.PI / 180);
    var c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle));
    return { acrossCm: f(across * c + along * s), alongCm: f(across * s + along * c) };
  }

  // One carry at one floor angle: every clearance, and the one that decides.
  function bootPlacement(obj, boot, carry, angleDeg) {
    angleDeg = angleDeg || 0;
    var foot = bootFootprint(obj, carry, angleDeg);
    var up = side(obj, carry.up);
    var gaps = [
      { limit: 'OPENING_WIDTH', gap: f(f(boot.openingWidthCm) - foot.acrossCm) },
      { limit: 'OPENING_HEIGHT', gap: f(f(boot.openingHeightCm) - up) },
      { limit: 'LENGTH', gap: f(f(boot.lengthCm) - foot.alongCm) },
      { limit: 'WIDTH', gap: f(f(boot.widthCm) - foot.acrossCm) },
      { limit: 'HEIGHT', gap: f(f(boot.heightCm) - up) }
    ];
    var t = minGap(gaps);
    var byLimit = {};
    gaps.forEach(function (g) { byLimit[g.limit] = g.gap; });
    return {
      fits: t.gap >= 0, carry: carry, marginCm: t.gap, limit: t.limit, angleDeg: angleDeg,
      acrossCm: foot.acrossCm, alongCm: foot.alongCm, upCm: up, gaps: byLimit
    };
  }

  // The floor diagonal for one carry: the lift's floor search, its width limited by the opening too.
  function bootDiagonalAngle(obj, boot, carry) {
    return liftFloor(side(obj, carry.across), side(obj, carry.along),
      Math.min(f(boot.widthCm), f(boot.openingWidthCm)), boot.lengthCm).angleDeg;
  }

  function bootOrder(a, b) { return b.marginCm - a.marginCm || a.carry.ordinal - b.carry.ordinal; }

  function bootResult(v, rearSeatsDown) {
    return {
      fits: v.fits, carry: v.carry.id, marginCm: v.marginCm, limit: v.limit, angleDeg: v.angleDeg,
      diagonal: v.angleDeg > 0 && v.angleDeg < 90, rearSeatsDown: !!rearSeatsDown,
      isTight: tight(v.fits, v.marginCm), acrossCm: v.acrossCm, alongCm: v.alongCm, upCm: v.upCm, gaps: v.gaps
    };
  }

  /* Seats as given. Prefer a straight carry, the largest margin first; otherwise a floor diagonal
     with the same yaw throughout entry, whose FULL projected width clears both the opening and the
     wheel arches. options.carries restricts the carries (a site option: upright only). */
  function checkBoot(obj, boot, options) {
    var carries = (options && options.carries) || CARRIES;
    if (!objValid(obj) || !bootValid(boot) || !carries.length) {
      return bootResult({ fits: false, carry: carries[0] || CARRIES[0], marginCm: 0, limit: 'OPENING_WIDTH', angleDeg: 0 });
    }
    var straight = carries.map(function (c) { return bootPlacement(obj, boot, c, 0); }).sort(bootOrder)[0];
    if (straight.fits) return bootResult(straight);
    var diagonal = carries.map(function (c) {
      return bootPlacement(obj, boot, c, bootDiagonalAngle(obj, boot, c));
    }).sort(bootOrder)[0];
    return bootResult(diagonal.fits ? diagonal : straight);
  }

  // Recommend folding the rear seats only when nothing fits with them up; a miss describes seats up.
  function checkCarBoot(obj, boot, options) {
    var upright = checkBoot(obj, boot, options);
    if (upright.fits || !objValid(obj) || !bootValid(boot)) return upright;
    var length = boot.seatsDownLengthCm;
    if (!(length > boot.lengthCm)) return upright;
    var folded = checkBoot(obj, {
      openingWidthCm: boot.openingWidthCm, openingHeightCm: boot.openingHeightCm, lengthCm: length,
      widthCm: boot.widthCm, heightCm: boot.heightCm
    }, options);
    if (!folded.fits) return upright;
    folded.rearSeatsDown = true;
    return folded;
  }

  function boot(ow, oh, l, w, h, down) {
    return { openingWidthCm: ow, openingHeightCm: oh, lengthCm: l, widthCm: w, heightCm: h, seatsDownLengthCm: down === undefined ? null : down };
  }
  // fit/BootPresets.kt, in centimetres. Every RiDC profile has a measured opening and floor and an
  // estimated interior height (see CAR_TRUNK_MODE.md in the app). Keys are the app's link ids.
  var BOOT_PRESETS = {
    city: boot(90, 70, 55, 95, 65, 120),
    compact: boot(100, 75, 75, 100, 70, 150),
    generic_estate: boot(108, 80, 103, 104, 68, 180),
    suv: boot(110, 85, 95, 105, 80, 175),
    van: boot(140, 125, 240, 120, 130),
    estate: boot(107.4, 72.9, 105.5, 104.3, 68, 183.6),
    peugeot_2008: boot(102, 77.5, 78, 95.5, 65, 155),
    peugeot_3008: boot(105, 82.8, 92.5, 105, 70, 168),
    clio: boot(101.2, 74, 64.5, 97.4, 60, 129.5),
    captur: boot(93.3, 81.8, 66.5, 101.5, 65, 144),
    kangoo: boot(119.6, 111.1, 102, 119.4, 100, 176),
    golf: boot(103.5, 77.5, 75.5, 101, 60, 145),
    tiguan: boot(115, 82.8, 90.5, 100.5, 70, 169),
    model_y: boot(100.5, 69, 111, 95, 65, 193.5),
    model_3: boot(99.5, 51.5, 106.5, 94.5, 50, 186.5),
    duster: boot(98.2, 84.5, 93, 99.5, 70, 162),
    yaris: boot(89, 77.2, 63.5, 90, 55, 138),
    rav4: boot(104, 86.5, 101, 100, 75, 180.5),
    berlingo: boot(119.8, 100, 99, 119.8, 95, 175.5),
    x1: boot(106.8, 72.1, 90, 100.2, 65, 162.5),
    octavia: boot(102.5, 77.6, 109, 100, 65, 186),
    crv: boot(111.3, 83, 88, 100.5, 70, 186),
    tucson: boot(102, 72.7, 91, 104, 65, 172.5),
    f150: boot(128.524, 54.356, 170.434, 128.524, 54.356),
    van_6m3: boot(139.1, 132, 253.7, 126.8, 138.7)
  };
  Object.keys(BOOT_PRESETS).forEach(function (id) { Object.freeze(BOOT_PRESETS[id]); });

  var api = Object.freeze({
    MIN_CM: MIN_CM, MAX_CM: MAX_CM, TIGHT_CM: TIGHT_CM, CM_PER_INCH: CM_PER_INCH,
    CARRIES: Object.freeze(CARRIES),
    PRESETS: Object.freeze(Object.keys(PRESETS).reduce(function (o, k) { o[k] = Object.freeze(PRESETS[k]); return o; }, {})),
    BOOT_PRESETS: Object.freeze(BOOT_PRESETS),
    TYPICAL_STAIRS: Object.freeze(TYPICAL_STAIRS),
    STAIRS_RISE_CM: STAIRS_RISE_CM, STAIRS_GOING_CM: STAIRS_GOING_CM,
    nextUp: nextUp, nextDown: nextDown,
    checkDoor: checkDoor,
    turn: turn, checkHall: checkHall,
    liftFloor: liftFloor, liftEntry: liftEntry, checkLift: checkLift,
    stairsValid: stairsValid, stairsPitchDeg: stairsPitchDeg, checkStairs: checkStairs,
    checkStairsWithLanding: checkStairsWithLanding,
    bootValid: bootValid, bootFootprint: bootFootprint, bootPlacement: bootPlacement,
    bootDiagonalAngle: bootDiagonalAngle, checkBoot: checkBoot, checkCarBoot: checkCarBoot
  });

  root.WillItFitCore = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
