/* ============================================================================
 * Will It Fit — Live Interactive 3D Car Boot & Doorway Simulator
 * HTML5 Canvas 3D engine
 * ============================================================================ */
(function () {
  'use strict';

  var PKG = 'com.gorisse.thomas.willitfit';
  var APP_STORE = 'https://apps.apple.com/app/id6843017159';

  // Same rule as store-cta.js. iPadOS calls itself a Mac: the touch screen tells them apart.
  function storePlatform() {
    var ua = navigator.userAgent || '';
    if (/Android/i.test(ua)) return 'android';
    if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
    return 'other';
  }
  var CM_PER_IN = 2.54;
  var sharedLinks = window.WillItFitSharedItem;
  var sharedItem = null;

  var motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  var scene;
  function readSceneTheme() {
    var dark = document.documentElement.dataset.theme === 'dark';
    var css = getComputedStyle(document.documentElement);
    function token(name) { return css.getPropertyValue(name).trim(); }
    scene = {
      dark: dark,
      bg: token('--sv-stage-bg') || (dark ? '#15171A' : '#E9E6DE'),
      line: dark ? '#A7ABB2' : '#55585F',
      softLine: dark ? 'rgba(167,171,178,0.40)' : 'rgba(55,58,63,0.48)',
      gridRGB: dark ? '242,241,237' : '20,21,23',
      body: dark ? 'rgba(159,163,171,0.20)' : 'rgba(85,88,95,0.20)',
      bodySolid: dark ? 'rgba(120,125,134,0.52)' : 'rgba(85,88,95,0.40)',
      glass: dark ? 'rgba(200,205,213,0.12)' : 'rgba(85,88,95,0.12)',
      shadow: dark ? 'rgba(0,0,0,0.25)' : 'rgba(20,21,23,0.10)',
      labelBg: dark ? '#24272B' : '#F4F3EF',
      labelFg: token('--sv-fg') || (dark ? '#F2F1ED' : '#141517'),
      accentRGB: dark ? [249,115,22] : [234,88,12],
      accentEdge: token('--sv-accent-text'),
      pass: token('--sv-fit-pass'), passBg: token('--sv-fit-pass-bg'),
      tight: token('--sv-fit-tight'), tightBg: token('--sv-fit-tight-bg'),
      fail: token('--sv-fit-fail'), failBg: token('--sv-fit-fail-bg')
    };
  }
  readSceneTheme();

  // Reference real-world vehicles (cm). Core models sourced from RiDC / ADAC tests;
  // trims & model years vary — measure your boot before pickup.
  // ow: opening width, oh: opening height, lUp: seats-up length, lDown: seats-down length,
  // w: narrowest interior width (between arches), h: usable clear height
  var CARS = [
    { id: 'modely',      name: 'Tesla Model Y (2021 AWD)',          cat: 'SUV',    body: 'suv',    ow: 100.5, oh: 69,    lUp: 111,   lDown: 193.5, w: 95,    h: 69 },
    { id: 'p308sw',      name: 'Peugeot 308 SW (2014 PureTech)',    cat: 'Estate', body: 'wagon',  ow: 107.4, oh: 72.9,  lUp: 105.5, lDown: 183.6, w: 104.3, h: 72.9 },
    { id: 'p2008',       name: 'Peugeot 2008 (2020 1.2)',           cat: 'SUV',    body: 'suv',    ow: 102,   oh: 77.5,  lUp: 78,    lDown: 155,   w: 95.5,  h: 77.5 },
    { id: 'p3008',       name: 'Peugeot 3008 (2021 1.5)',           cat: 'SUV',    body: 'suv',    ow: 105,   oh: 82.8,  lUp: 92.5,  lDown: 168,   w: 105,   h: 82.8 },
    { id: 'clio',        name: 'Renault Clio (2020 TCe)',           cat: 'Hatch',  body: 'hatch',  ow: 101.2, oh: 74,    lUp: 64.5,  lDown: 129.5, w: 97.4,  h: 74 },
    { id: 'captur',      name: 'Renault Captur (2020 TCe)',         cat: 'SUV',    body: 'suv',    ow: 93.3,  oh: 81.8,  lUp: 66.5,  lDown: 144,   w: 101.5, h: 81.8 },
    { id: 'kangoo',      name: 'Renault Kangoo (2023 EV45)',        cat: 'Van',    body: 'van',    ow: 119.6, oh: 111.1, lUp: 102,   lDown: 176,   w: 119.4, h: 111.1 },
    { id: 'golf',        name: 'VW Golf (2020 1.5 eTSI)',           cat: 'Hatch',  body: 'hatch',  ow: 103.5, oh: 77.5,  lUp: 75.5,  lDown: 145,   w: 101,   h: 77.5 },
    { id: 'civic',       name: 'Honda Civic (2022 Hybrid)',         cat: 'Hatch',  body: 'hatch',  ow: 95.6,  oh: 74.6,  lUp: 92,    lDown: 180,   w: 87,    h: 74.6 },
    { id: 'tiguan',      name: 'VW Tiguan (2021 2.0 TDI)',          cat: 'SUV',    body: 'suv',    ow: 115,   oh: 82.8,  lUp: 90.5,  lDown: 169,   w: 100.5, h: 82.8 },
    { id: 'x3',          name: 'BMW X3 (2022 xDrive)',              cat: 'SUV',    body: 'suv',    ow: 112,   oh: 78.7,  lUp: 95.2,  lDown: 177.5, w: 109.6, h: 78.7 },
    { id: 'model3',      name: 'Tesla Model 3 (2024)',              cat: 'Sedan',  body: 'sedan',  ow: 99.5,  oh: 51.5,  lUp: 106.5, lDown: 186.5, w: 94.5,  h: 51.5 },
    { id: 'duster',      name: 'Dacia Duster (2024 Hybrid 140)',    cat: 'SUV',    body: 'suv',    ow: 98.2,  oh: 84.5,  lUp: 93,    lDown: 162,   w: 99.5,  h: 84.5 },
    { id: 'yaris',       name: 'Toyota Yaris (2025 Hybrid 130)',    cat: 'Hatch',  body: 'hatch',  ow: 89,    oh: 77.2,  lUp: 63.5,  lDown: 138,   w: 90,    h: 77.2 },
    { id: 'rav4',        name: 'Toyota RAV4 (2019)',                cat: 'SUV',    body: 'suv',    ow: 104,   oh: 86.5,  lUp: 101,   lDown: 180.5, w: 100,   h: 86.5 },
    { id: 'berlingo',    name: 'Citroën Berlingo M (2019)',         cat: 'Van',    body: 'van',    ow: 119.8, oh: 100,   lUp: 99,    lDown: 175.5, w: 119.8, h: 100 },
    { id: 'x1',          name: 'BMW X1 (2023 sDrive18i)',           cat: 'SUV',    body: 'suv',    ow: 106.8, oh: 72.1,  lUp: 90,    lDown: 162.5, w: 100.2, h: 72.1 },
    { id: 'octavia',     name: 'Skoda Octavia Combi (2021 1.5 TSI)',cat: 'Estate', body: 'wagon',  ow: 102.5, oh: 77.6,  lUp: 109,   lDown: 186,   w: 100,   h: 77.6 },
    { id: 'f150',        name: 'Ford F-150 5.5 ft bed (2024)',      cat: 'Pickup', body: 'pickup', ow: 128.5, oh: 54.4,  lUp: 170.4, lDown: 170.4, w: 128.5, h: 54.4 },
    { id: 'crv',         name: 'Honda CR-V (2024 e:HEV Advance)',   cat: 'SUV',    body: 'suv',    ow: 111.3, oh: 83,    lUp: 88,    lDown: 186,   w: 100.5, h: 83 },
    { id: 'tucson',      name: 'Hyundai Tucson (2021 1.6 48V)',     cat: 'SUV',    body: 'suv',    ow: 102,   oh: 72.7,  lUp: 91,    lDown: 172.5, w: 104,   h: 72.7 },
    { id: 'van6m3',      name: '6 m³ Van · Renault Trafic L1H1',    cat: 'Van',    body: 'van',    ow: 139.1, oh: 132,   lUp: 253.7, lDown: 253.7, w: 126.8, h: 132 }
  ];

  // Doorway presets for 3D Doorway mode
  var DOORS = [
    { id: 'std80',  name: 'Standard Interior (80×200)', w: 80,  h: 200 },
    { id: 'narrow', name: 'Narrow Interior (72×200)',   w: 72,  h: 200 },
    { id: 'entry',  name: 'Front Entry Door (90×205)',  w: 90,  h: 205 },
    { id: 'double', name: 'Double Door (140×210)',      w: 140, h: 210 }
  ];

  // Quick 1-click item presets (core 6 shown on /willitfit/index.html)
  var ITEMS = [
    { id: 'tv65',     name: '65" TV Box (typical)',           dimsLabel: '158×19×96 cm',         w: 158, d: 19, h: 96,  kind: 'box' },
    { id: 'billy',    name: 'IKEA BILLY (#002.638.50)',       dimsLabel: '206×30×13 cm',         w: 206, d: 30, h: 13,  kind: 'flatpack' },
    { id: 'kallax',   name: 'IKEA KALLAX 4×4 (2 boxes stacked)', dimsLabel: 'stacked 151×41×28 cm',w: 151, d: 41, h: 28,  kind: 'flatpack' },
    { id: 'washer',   name: 'Washing Machine',                dimsLabel: '60×60×85 cm',          w: 60,  d: 60, h: 85,  kind: 'appliance' },
    { id: 'sofa3',    name: '3-Seat Sofa',                    dimsLabel: '220×95×85 cm',         w: 220, d: 95, h: 85,  kind: 'sofa' },
    { id: 'mattress', name: 'Mattress 160×200 rolled',        dimsLabel: '112×46×46 cm',         w: 112, d: 46, h: 46,  kind: 'roll' }
  ];

  // Extended presets for satellite SEO landing pages & deep links
  var EXTRA_ITEMS = [
    { id: 'fridge',       name: 'Fridge',                     dimsLabel: '60×65×185 cm',         w: 60,  d: 65, h: 185, kind: 'appliance' },
    { id: 'stroller',     name: 'Folded Stroller',            dimsLabel: '85×58×35 cm',          w: 85,  d: 58, h: 35,  kind: 'box' },
    { id: 'bike',         name: 'Adult Bike',                 dimsLabel: '175×65×105 cm',        w: 175, d: 65, h: 105, kind: 'box' },
    { id: 'dishwasher',   name: 'Dishwasher',                 dimsLabel: '60×60×82 cm',          w: 60,  d: 60, h: 82,  kind: 'appliance' },
    { id: 'dryer',        name: 'Tumble Dryer',               dimsLabel: '60×65×85 cm',          w: 60,  d: 65, h: 85,  kind: 'appliance' },
    { id: 'chestfreezer', name: 'Chest Freezer 200L',         dimsLabel: '95×62×85 cm',          w: 95,  d: 62, h: 85,  kind: 'appliance' },
    { id: 'desk',         name: 'IKEA Desk Top 160×80',       dimsLabel: '162×82×6 cm',          w: 162, d: 82, h: 6,   kind: 'flatpack' },
    { id: 'sofa2',        name: '2-Seat Sofa',                dimsLabel: '170×90×85 cm',         w: 170, d: 90, h: 85,  kind: 'sofa' },
    { id: 'pax201',       name: 'IKEA PAX 201 (#506.172.41)', dimsLabel: '210×61×8 cm',          w: 210, d: 61, h: 8,   kind: 'flatpack' },
    { id: 'friheten',     name: 'IKEA FRIHETEN (Box 1/3)',    dimsLabel: '207×65×28 cm',         w: 207, d: 65, h: 28,  kind: 'flatpack' },
    { id: 'tree7ft',      name: '7 ft Christmas Tree',        dimsLabel: '210×48×48 cm',         w: 210, d: 48, h: 48,  kind: 'roll' },
    { id: 'tv55',         name: '55" TV Box',                 dimsLabel: '138×17×84 cm',         w: 138, d: 17, h: 84,  kind: 'box' },
    { id: 'tv75',         name: '75" TV Box',                 dimsLabel: '184×21×112 cm',        w: 184, d: 21, h: 112, kind: 'box' }
  ];

  var ITEM_ALIASES = {
    tv65box: 'tv65',
    bed160: 'mattress'
  };

  var activeItems = ITEMS.slice();

  function findItemPreset(id) {
    if (!id) return null;
    var key = ITEM_ALIASES[id] || id;
    var all = ITEMS.concat(EXTRA_ITEMS);
    for (var i = 0; i < all.length; i++) if (all[i].id === key) return all[i];
    return null;
  }

  function ensureActiveItem(item) {
    if (!item) return;
    var exists = activeItems.some(function (it) { return it.id === item.id; });
    if (!exists) {
      activeItems = [item].concat(ITEMS.slice(0, 5));
    }
  }

  var CARRIES = [
    { id: 'UPRIGHT',              label: 'upright, across',           upright: true,  across: 'w', up: 'h', along: 'd' },
    { id: 'UPRIGHT_SIDEWAYS',     label: 'upright, lengthwise',       upright: true,  across: 'd', up: 'h', along: 'w' },
    { id: 'ON_ITS_SIDE',          label: 'on its side',               upright: false, across: 'h', up: 'w', along: 'd' },
    { id: 'ON_ITS_SIDE_SIDEWAYS', label: 'on its side, lengthwise',   upright: false, across: 'd', up: 'w', along: 'h' },
    { id: 'ON_ITS_BACK',          label: 'flat on its back',          upright: false, across: 'w', up: 'd', along: 'h' },
    { id: 'ON_ITS_BACK_SIDEWAYS', label: 'flat, lengthwise',          upright: false, across: 'h', up: 'd', along: 'w' }
  ];

  // Simulator state
  var state = {
    uprightOnly: false,
    mode: 'boot',          // 'boot' | 'door'
    unit: /en-US/i.test(navigator.language || '') ? 'in' : 'cm',
    carId: 'modely',
    doorId: 'std80',
    door: { w: 80, h: 200 },
    seatsDown: true,
    itemId: 'tv65',
    itemName: '65" TV Box (example)',
    itemKind: 'box',
    obj: { w: 158, d: 19, h: 96 },
    tailgateOpen: true,
    loadedIn: true,
    manualCarryId: null,  // null = auto optimal
    utmMedium: 'cta',
    verdict: null
  };

  // Animated values for camera and object transitions
  var anim = {
    yaw: -0.62,
    targetYaw: -0.62,
    pitch: 0.34,
    targetPitch: 0.34,
    dist: 485,
    targetDist: 485,
    velYaw: 0,
    velPitch: 0,
    seatFold: 1,         // 0 = up, 1 = down
    tailgate: 1,         // 0 = closed, 1 = open
    slide: 1,            // 0 = pulled out behind, 1 = slid inside
    curL: 193.5,
    curW: 95,
    curH: 69,
    curOW: 100.5,
    curOH: 69,
    curBoxX: 96,
    curBoxY: 19,
    curBoxZ: 158,
    curBoxAngle: 0,
    time: 0
  };

  // DOM handles
  var canvas, ctx;
  var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  var cw = 640, ch = 420;
  var dragging = false, lastX = 0, lastY = 0;

  // Helpers
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function getCar() {
    for (var i = 0; i < CARS.length; i++) if (CARS[i].id === state.carId) return CARS[i];
    return CARS[0];
  }
  function toDisp(cm) {
    var v = state.unit === 'in' ? cm / CM_PER_IN : cm;
    return Math.round(v * 10) / 10;
  }
  function fmtUnit(cm) {
    var v = Math.abs(state.unit === 'in' ? cm / CM_PER_IN : cm);
    var r = v === 0 ? 0 : Math.max(0.1, Math.round(v * 10) / 10);
    return r + ' ' + state.unit;
  }
  function fmtShort(cm) {
    var v = Math.abs(state.unit === 'in' ? cm / CM_PER_IN : cm);
    return (Math.round(v * 10) / 10) + state.unit;
  }

  // =========================================================================
  // Fit Verdict Engine (Boot + Diagonal Check + Doorway)
  // =========================================================================
  function evalBootOrientation(o, car, seatsDown, carry, ord) {
    var activeL = seatsDown ? car.lDown : car.lUp;
    var across = o[carry.across];
    var up = o[carry.up];
    var along = o[carry.along];

    var gOW = car.ow - across;
    var gOH = car.oh - up;
    var gW  = car.w - across;
    var gH  = car.h - up;
    var gL  = activeL - along;

    var openPrefix = car.body === 'sedan' ? 'boot opening' : 'tailgate opening';
    var widthLabel = gOW < gW ? (openPrefix + ' width') : 'boot floor width';
    var heightLabel = gOH <= gH ? (openPrefix + ' height') : 'boot ceiling height';
    var gaps = [
      { key: 'length', label: 'boot length', gap: gL },
      { key: 'width',  label: widthLabel,    gap: Math.min(gOW, gW) },
      { key: 'height', label: heightLabel,   gap: Math.min(gOH, gH) }
    ];
    gaps.sort(function (a, b) { return a.gap - b.gap; });
    var minGap = gaps[0].gap;
    var fitsStraight = minGap >= 0;

    // Check 2D floor diagonal if height fits and straight fails on length
    var diagonal = false;
    var diagDeg = 0;
    var diagMargin = minGap;
    if (!fitsStraight && Math.min(gOH, gH) >= 0) {
      var bestDiag = -Infinity;
      var bestAngle = 0;
      for (var deg = 3; deg <= 45; deg += 1) {
        var rad = deg * Math.PI / 180;
        var s = Math.sin(rad), c = Math.cos(rad);
        var projW = across * c + along * s;
        var projL = across * s + along * c;
        // Must clear interior width, opening width (when loading at slight angle), and length
        var m = Math.min(car.w - projW, car.ow - across, activeL - projL, car.oh - up, car.h - up);
        if (m > bestDiag) { bestDiag = m; bestAngle = deg; }
      }
      if (bestDiag >= 0) {
        diagonal = true;
        diagDeg = bestAngle;
        diagMargin = bestDiag;
      }
    }

    var fits = fitsStraight || diagonal;
    var margin = diagonal ? diagMargin : minGap;
    var shortfall = Math.min(gL, 0) + Math.min(Math.min(gOW, gW), 0) + Math.min(Math.min(gOH, gH), 0);

    return {
      fits: fits,
      fitsStraight: fitsStraight,
      diagonal: diagonal,
      diagDeg: diagDeg,
      carry: carry,
      ord: ord,
      across: across,
      up: up,
      along: along,
      margin: margin,
      limitKey: gaps[0].key,
      limitLabel: gaps[0].label,
      gOW: gOW, gOH: gOH, gW: gW, gH: gH, gL: gL,
      shortfall: shortfall,
      activeL: activeL
    };
  }

  function bootOrientations(o, car, seatsDown) {
    return CARRIES.map(function (carry, i) { return evalBootOrientation(o, car, seatsDown, carry, i); })
      .filter(function (result) { return !state.uprightOnly || result.carry.upright; });
  }

  function evaluateBoot(o, car, seatsDown) {
    var all = bootOrientations(o, car, seatsDown);
    var manual = all.find(function (result) { return result.carry.id === state.manualCarryId; });
    if (manual) return finalizeBootVerdict(manual, o, car, seatsDown);
    var straightOk = all.filter(function (x) { return x.fitsStraight; });
    if (straightOk.length) {
      straightOk.sort(function (a, b) {
        return (b.margin - a.margin) || (Number(b.carry.upright) - Number(a.carry.upright)) || (a.ord - b.ord);
      });
      return finalizeBootVerdict(straightOk[0], o, car, seatsDown);
    }
    var diagOk = all.filter(function (x) { return x.diagonal; });
    if (diagOk.length) {
      diagOk.sort(function (a, b) { return (b.margin - a.margin) || (a.ord - b.ord); });
      return finalizeBootVerdict(diagOk[0], o, car, seatsDown);
    }
    all.sort(function (a, b) { return (b.shortfall - a.shortfall) || (b.margin - a.margin) || (a.ord - b.ord); });
    return finalizeBootVerdict(all[0], o, car, seatsDown);
  }

  function finalizeBootVerdict(best, o, car, seatsDown) {
    var status = 'no';
    if (best.fits) {
      status = (best.diagonal || best.margin < 5) ? 'tight' : 'ok';
    }

    // Check if folding seats would rescue a Seats-Up failure
    var canFixByFolding = false;
    var seatsDownMargin = 0;
    if (!best.fits && !seatsDown) {
      var altAll = bootOrientations(o, car, true);
      var altOk = altAll.filter(function (x) { return x.fits; });
      if (altOk.length) {
        altOk.sort(function (a, b) { return b.margin - a.margin; });
        canFixByFolding = true;
        seatsDownMargin = altOk[0].margin;
      }
    }

    var isPickup = car.body === 'pickup';
    var seatPhrase = isPickup
      ? (seatsDown ? 'with tailgate down' : 'with tailgate closed')
      : (seatsDown ? 'with seats down' : 'with seats up');

    var title, detail, tip;
    if (status === 'ok') {
      title = 'Likely fits ' + seatPhrase + ' — ' + fmtUnit(best.margin) + ' margin';
      detail = 'Best orientation: ' + best.carry.label + ' (' + fmtShort(best.across) + ' W × ' + fmtShort(best.up) + ' H × ' + fmtShort(best.along) + ' L inside ' + fmtShort(best.activeL) + ' ref. boot)';
      tip = 'Measure your own tailgate opening. Boot dimensions vary with the trim and model year.';
    } else if (status === 'tight') {
      if (best.diagonal) {
        title = 'Tight diagonal estimate (' + Math.round(best.diagDeg) + '°) — ' + fmtUnit(best.margin) + ' clearance';
        detail = 'Requires angling ' + Math.round(best.diagDeg) + '° across the floor (' + best.carry.label + ')';
        tip = 'Measure wheel arches and trim lip carefully — diagonal fits leave very little margin.';
      } else {
        title = 'Tight fit ' + seatPhrase + ' — only ' + fmtUnit(best.margin) + ' margin';
        detail = 'Load ' + best.carry.label + ' · tightest spot: ' + best.limitLabel;
        tip = 'Under 5 cm clearance! Double-check boot lip trim, hinges, and headrests before pickup.';
      }
    } else {
      var over = fmtUnit(best.margin);
      if (best.limitKey === 'length') {
        title = 'Too long by ' + over + ' — ' + (canFixByFolding ? 'try folding rear seats' : 'try roof rack or rental van');
      } else if (best.limitKey === 'width') {
        title = 'Too wide by ' + over + ' — misses reference ' + (best.gOW < best.gW ? 'tailgate opening' : 'wheel arches');
      } else {
        title = 'Too tall by ' + over + ' — misses reference ' + (best.gOH < best.gH ? 'tailgate frame' : 'boot ceiling');
      }
      detail = 'Closest orientation: ' + best.carry.label + ' · red zone indicates the estimated overlap';
      tip = canFixByFolding
        ? 'Folding rear seats may clear it (~' + fmtUnit(seatsDownMargin) + ' margin on reference trim).'
        : 'Try another trim measurement, remove packaging safely, or use a compact van.';
    }

    best.status = status;
    best.title = title;
    best.detail = detail;
    best.tip = tip;
    best.canFixByFolding = canFixByFolding;
    best.seatsDownMargin = seatsDownMargin;
    return best;
  }

  function evaluateDoor(o, door) {
    var all = CARRIES.map(function (c, i) {
      var across = o[c.across], up = o[c.up], along = o[c.along];
      var gW = door.w - across;
      var gH = door.h - up;
      var margin = Math.min(gW, gH);
      var limitKey = gW <= gH ? 'width' : 'height';
      return {
        fits: margin >= 0,
        fitsStraight: margin >= 0,
        diagonal: false,
        diagDeg: 0,
        carry: c,
        ord: i,
        across: across,
        up: up,
        along: along,
        margin: margin,
        gW: gW, gH: gH, gL: 999, gOW: gW, gOH: gH,
        limitKey: limitKey,
        limitLabel: limitKey === 'width' ? 'door width' : 'door height',
        shortfall: Math.min(gW, 0) + Math.min(gH, 0),
        activeL: 180
      };
    });

    var best = all.find(function (result) { return result.carry.id === state.manualCarryId; });
    if (!best) {
      var ok = all.filter(function (x) { return x.fits; });
      if (ok.length) {
        ok.sort(function (a, b) {
          return (Number(b.carry.upright) - Number(a.carry.upright)) || (b.margin - a.margin) || (a.ord - b.ord);
        });
        best = ok[0];
      } else {
        all.sort(function (a, b) { return (b.shortfall - a.shortfall) || (b.margin - a.margin) || (a.ord - b.ord); });
        best = all[0];
      }
    }

    var status = !best.fits ? 'no' : (best.margin < 5 ? 'tight' : 'ok');
    if (status === 'ok') {
      best.title = 'Clears doorway — ' + fmtUnit(best.margin) + ' to spare';
      best.detail = 'Carry ' + best.carry.label + ' (' + fmtShort(best.across) + ' wide × ' + fmtShort(best.up) + ' tall)';
      best.tip = 'Measure the clear opening with handles and hinges in place.';
    } else if (status === 'tight') {
      best.title = 'Tight doorway clearance — ' + fmtUnit(best.margin) + ' to spare';
      best.detail = 'Carry ' + best.carry.label + ' · tightest side: ' + best.limitLabel;
      best.tip = 'Remove door stop or hinge pin if needed, and protect jambs with blankets.';
    } else {
      var over = fmtUnit(best.margin);
      best.title = 'Too ' + (best.limitKey === 'width' ? 'wide' : 'tall') + ' by ' + over + ' for this doorway';
      best.detail = 'Closest orientation: ' + best.carry.label + ' · red zone highlights frame collision';
      best.tip = 'If the legs come off, measure the frame again without them.';
    }
    best.status = status;
    best.canFixByFolding = false;
    return best;
  }

  // =========================================================================
  // 3D Math & Projection Engine
  // =========================================================================
  var cam = {
    cx: 0, cy: 0, cz: 0,
    rx: 1, ry: 0, rz: 0,
    ux: 0, uy: 1, uz: 0,
    fx: 0, fy: 0, fz: -1,
    focal: 600,
    tx: 0, ty: 38, tz: -65
  };

  function updateCamera() {
    var targetZ = state.mode === 'boot' ? -anim.curL * 0.42 : 0;
    var targetY = state.mode === 'boot' ? anim.curH * 0.42 : state.door.h * 0.44;
    cam.tx = 0;
    cam.ty = targetY;
    cam.tz = targetZ;

    var cp = Math.cos(anim.pitch), sp = Math.sin(anim.pitch);
    var cy = Math.cos(anim.yaw), sy = Math.sin(anim.yaw);

    // Camera eye position orbiting target
    cam.cx = cam.tx + anim.dist * cp * sy;
    cam.cy = cam.ty + anim.dist * sp;
    cam.cz = cam.tz + anim.dist * cp * cy;

    // Forward vector (camera -> target)
    var fx = cam.tx - cam.cx, fy = cam.ty - cam.cy, fz = cam.tz - cam.cz;
    var fl = Math.hypot(fx, fy, fz) || 1;
    cam.fx = fx / fl; cam.fy = fy / fl; cam.fz = fz / fl;

    // Right vector = normalize(forward x worldUp(0,1,0))
    var rx = -cam.fz, ry = 0, rz = cam.fx;
    var rl = Math.hypot(rx, rz) || 1;
    cam.rx = rx / rl; cam.ry = 0; cam.rz = rz / rl;

    // Camera Up = right x forward
    cam.ux = cam.ry * cam.fz - cam.rz * cam.fy;
    cam.uy = cam.rz * cam.fx - cam.rx * cam.fz;
    cam.uz = cam.rx * cam.fy - cam.ry * cam.fx;

    cam.focal = Math.min(cw, ch) * 1.18;
  }

  function project(x, y, z) {
    var dx = x - cam.cx, dy = y - cam.cy, dz = z - cam.cz;
    var vz = dx * cam.fx + dy * cam.fy + dz * cam.fz;
    if (vz < 15) vz = 15;
    var vx = dx * cam.rx + dy * cam.ry + dz * cam.rz;
    var vy = dx * cam.ux + dy * cam.uy + dz * cam.uz;
    var s = cam.focal / vz;
    return { x: cw * 0.5 + vx * s, y: ch * 0.52 - vy * s, z: vz, s: s };
  }

  function drawLine3D(a, b, stroke, width, dash) {
    var pa = project(a[0], a[1], a[2]);
    var pb = project(b[0], b[1], b[2]);
    ctx.beginPath();
    if (dash) ctx.setLineDash(dash);
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width || 1.2;
    ctx.stroke();
    if (dash) ctx.setLineDash([]);
  }

  function drawPoly3D(pts, fill, stroke, lineWidth) {
    var proj = [];
    for (var i = 0; i < pts.length; i++) {
      proj.push(project(pts[i][0], pts[i][1], pts[i][2]));
    }
    ctx.beginPath();
    ctx.moveTo(proj[0].x, proj[0].y);
    for (var j = 1; j < proj.length; j++) ctx.lineTo(proj[j].x, proj[j].y);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth || 1; ctx.stroke(); }
  }

  // Transform point by rotation around Y axis (centered at cx, cz)
  function rotY(x, y, z, angle, cx, cz) {
    if (!angle) return [x, y, z];
    var c = Math.cos(angle), s = Math.sin(angle);
    var dx = x - cx, dz = z - cz;
    return [cx + dx * c + dz * s, y, cz - dx * s + dz * c];
  }

  // Render a solid Lambert-shaded 3D box with depth-sorted faces
  function drawShadedBox(x0, x1, y0, y1, z0, z1, opts) {
    opts = opts || {};
    var angle = opts.angleY || 0;
    var cx = (x0 + x1) * 0.5, cz = (z0 + z1) * 0.5;
    var corners = [
      [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], // front (-z) 0..3
      [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]  // rear (+z)  4..7
    ].map(function (p) { return rotY(p[0], p[1], p[2], angle, cx, cz); });

    var faces = [
      { idx: [4, 5, 6, 7], n: [0, 0, 1],  tag: 'rear' },
      { idx: [1, 0, 3, 2], n: [0, 0, -1], tag: 'front' },
      { idx: [3, 7, 6, 2], n: [0, 1, 0],  tag: 'top' },
      { idx: [0, 1, 5, 4], n: [0, -1, 0], tag: 'bottom' },
      { idx: [5, 1, 2, 6], n: [1, 0, 0],  tag: 'right' },
      { idx: [0, 4, 7, 3], n: [-1, 0, 0], tag: 'left' }
    ];

    var light = [0.42, 0.78, 0.46];
    var ll = Math.hypot(light[0], light[1], light[2]);
    light[0] /= ll; light[1] /= ll; light[2] /= ll;

    var baseRGB = opts.rgb || [186, 142, 98];
    var alpha = opts.alpha !== undefined ? opts.alpha : 0.94;
    var edgeColor = opts.edge || scene.line;
    var lineW = opts.lineWidth || 1.25;

    var renderList = [];
    for (var i = 0; i < faces.length; i++) {
      var f = faces[i];
      var pts = f.idx.map(function (k) { return corners[k]; });
      var mx = (pts[0][0] + pts[1][0] + pts[2][0] + pts[3][0]) * 0.25;
      var my = (pts[0][1] + pts[1][1] + pts[2][1] + pts[3][1]) * 0.25;
      var mz = (pts[0][2] + pts[1][2] + pts[2][2] + pts[3][2]) * 0.25;

      // Rotate normal by Y angle
      var nx = f.n[0], ny = f.n[1], nz = f.n[2];
      if (angle) {
        var ca = Math.cos(angle), sa = Math.sin(angle);
        var rnx = nx * ca + nz * sa;
        var rnz = -nx * sa + nz * ca;
        nx = rnx; nz = rnz;
      }

      // Backface culling (skip if facing away from camera, unless translucent)
      var vx = cam.cx - mx, vy = cam.cy - my, vz = cam.cz - mz;
      var dotCam = nx * vx + ny * vy + nz * vz;
      if (!opts.doubleSided && dotCam <= 0) continue;

      var depth = (mx - cam.cx) * cam.fx + (my - cam.cy) * cam.fy + (mz - cam.cz) * cam.fz;
      var ndl = Math.max(0, nx * light[0] + ny * light[1] + nz * light[2]);
      var shade = 0.48 + 0.52 * ndl + (ny > 0.5 ? 0.1 : 0);

      renderList.push({
        pts: pts,
        depth: depth,
        shade: shade,
        tag: f.tag
      });
    }

    renderList.sort(function (a, b) { return b.depth - a.depth; });

    for (var j = 0; j < renderList.length; j++) {
      var item = renderList[j];
      var r = Math.min(255, Math.round(baseRGB[0] * item.shade));
      var g = Math.min(255, Math.round(baseRGB[1] * item.shade));
      var b = Math.min(255, Math.round(baseRGB[2] * item.shade));
      drawPoly3D(item.pts, 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')', edgeColor, lineW);

      // Subtle packing tape strip on top face of cargo box
      if (opts.tape && item.tag === 'top') {
        var t0 = lerpPt(item.pts[0], item.pts[1], 0.44);
        var t1 = lerpPt(item.pts[0], item.pts[1], 0.56);
        var t2 = lerpPt(item.pts[3], item.pts[2], 0.56);
        var t3 = lerpPt(item.pts[3], item.pts[2], 0.44);
        drawPoly3D([t0, t1, t2, t3], 'rgba(255,255,255,0.16)', null, 0);
      }
      // Subtle hatch stripes on collision/protrusion box
      if (opts.hazard) {
        for (var s = 1; s <= 3; s++) {
          var frac = s / 4;
          var pA = lerpPt(item.pts[0], item.pts[1], frac);
          var pB = lerpPt(item.pts[3], item.pts[2], frac);
          drawLine3D(pA, pB, 'rgba(255, 220, 220, 0.32)', 1);
        }
      }
    }
  }

  function lerpPt(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }

  function drawWireBox(x0, x1, y0, y1, z0, z1, stroke, lineW, dash) {
    var c = [
      [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
      [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]
    ];
    var edges = [
      [0,1],[1,2],[2,3],[3,0],
      [4,5],[5,6],[6,7],[7,4],
      [0,4],[1,5],[2,6],[3,7]
    ];
    for (var i = 0; i < edges.length; i++) {
      drawLine3D(c[edges[i][0]], c[edges[i][1]], stroke, lineW, dash);
    }
  }

  // Draw floating pill label at 3D point with 2D collision avoidance so labels never overlap.
  var placedCallouts = [];
  function calloutOverlaps(x, y, w, h) {
    var pad = 10;
    for (var i = 0; i < placedCallouts.length; i++) {
      var r = placedCallouts[i];
      if (x < r.x + r.w + pad && x + w + pad > r.x && y < r.y + r.h + pad && y + h + pad > r.y) {
        return true;
      }
    }
    return false;
  }
  function drawCallout3D(x, y, z, text, bg, fg, border) {
    var p = project(x, y, z);
    ctx.save();
    ctx.font = '700 11px system-ui, -apple-system, sans-serif';
    var tw = ctx.measureText(text).width;
    var padX = 8, h = 21, w = tw + padX * 2;
    var minX = 8, maxX = Math.max(minX, cw - w - 8);
    var minY = 44, maxY = Math.max(minY, ch - h - 52);
    var baseBx = clamp(p.x - w / 2, minX, maxX);
    var baseBy = clamp(p.y - h / 2, minY, maxY);
    var bx = baseBx, by = baseBy;

    if (calloutOverlaps(bx, by, w, h)) {
      var offsets = [
        [0, -32], [0, 32], [0, -64], [0, 64],
        [-w * 0.6, -32], [w * 0.6, -32], [-w * 0.6, 32], [w * 0.6, 32],
        [0, -96], [0, 96], [-w * 0.9, 0], [w * 0.9, 0],
        [-w * 0.7, -64], [w * 0.7, -64], [-w * 0.7, 64], [w * 0.7, 64],
        [0, -128], [0, 128]
      ];
      for (var k = 0; k < offsets.length; k++) {
        var cxTry = clamp(baseBx + offsets[k][0], minX, maxX);
        var cyTry = clamp(baseBy + offsets[k][1], minY, maxY);
        if (!calloutOverlaps(cxTry, cyTry, w, h)) {
          bx = cxTry;
          by = cyTry;
          break;
        }
      }
    }
    placedCallouts.push({ x: bx, y: by, w: w, h: h });

    var anchorX = clamp(p.x, 8, cw - 8);
    var anchorY = clamp(p.y, 44, ch - 52);
    var centerX = bx + w / 2;
    var centerY = by + h / 2;
    if (Math.hypot(centerX - anchorX, centerY - anchorY) > 16) {
      ctx.beginPath();
      ctx.moveTo(anchorX, anchorY);
      ctx.lineTo(centerX, centerY);
      ctx.strokeStyle = border || scene.line;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    ctx.beginPath();
    roundRect(ctx, bx, by, w, h, 999);
    ctx.fillStyle = bg || scene.labelBg;
    ctx.fill();
    if (border) {
      ctx.strokeStyle = border;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.fillStyle = fg || scene.labelFg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, bx + w / 2, by + h / 2 + 0.5);
    ctx.restore();
  }

  function roundRect(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  // =========================================================================
  // Scene Renderers: Floor Grid, Car Boot 3D, Doorway 3D
  // =========================================================================
  function getStatusPalette(status) {
    var fg = status === 'ok' ? scene.pass : (status === 'tight' ? scene.tight : scene.fail);
    var bg = status === 'ok' ? scene.passBg : (status === 'tight' ? scene.tightBg : scene.failBg);
    return {
      wire: scene.line,
      wireSoft: scene.softLine,
      floor: scene.body,
      boxRGB: scene.accentRGB,
      boxEdge: scene.accentEdge,
      badgeBg: status === 'ok' ? (scene.dark ? '#064E3B' : '#34D399') : bg,
      badgeFg: status === 'ok' ? (scene.dark ? '#ECFDF5' : '#042016') : fg,
      badgeBorder: fg
    };
  }

  function drawStudioBackground() {
    ctx.fillStyle = scene.bg;
    ctx.fillRect(0, 0, cw, ch);
  }

  function drawFloorGrid(groundY, extent, step) {
    ctx.save();
    for (var x = -extent; x <= extent; x += step) {
      var fade = 1 - Math.abs(x) / (extent + step);
      var a = (x === 0 ? 0.18 : 0.08) * fade;
      drawLine3D([x, groundY, -extent], [x, groundY, extent], 'rgba(' + scene.gridRGB + ', ' + a.toFixed(3) + ')', x === 0 ? 1.2 : 1);
    }
    for (var z = -extent; z <= extent; z += step) {
      var fadeZ = 1 - Math.abs(z) / (extent + step);
      var az = (z === 0 ? 0.22 : 0.08) * fadeZ;
      drawLine3D([-extent, groundY, z], [extent, groundY, z], 'rgba(' + scene.gridRGB + ', ' + az.toFixed(3) + ')', z === 0 ? 1.4 : 1);
    }
    ctx.restore();
  }

  function drawWheel(xSide, groundY, zCenter, radius, width) {
    var segs = 12;
    var outer = [], inner = [];
    var xOut = xSide > 0 ? xSide + width * 0.5 : xSide - width * 0.5;
    var xIn  = xSide > 0 ? xSide - width * 0.5 : xSide + width * 0.5;
    for (var i = 0; i < segs; i++) {
      var a = (i / segs) * Math.PI * 2;
      var cy = groundY + radius + Math.sin(a) * radius;
      var cz = zCenter + Math.cos(a) * radius;
      outer.push([xOut, cy, cz]);
      inner.push([xIn, cy, cz]);
    }
    drawPoly3D(inner, scene.bodySolid, scene.line, 1);
    drawPoly3D(outer, scene.bodySolid, scene.line, 1.2);
    // Rim highlight
    var rim = [];
    for (var j = 0; j < segs; j++) {
      var a2 = (j / segs) * Math.PI * 2;
      rim.push([xOut + (xSide > 0 ? 0.6 : -0.6), groundY + radius + Math.sin(a2) * radius * 0.55, zCenter + Math.cos(a2) * radius * 0.55]);
    }
    drawPoly3D(rim, scene.bodySolid, scene.line, 1);
  }

  function drawCarSilhouette(car, groundY, W, H, Ldown, pal) {
    var bodyW = Math.max(W + 34, 146);
    var hw = bodyW * 0.5;
    var roofW = hw * (car.body === 'van' ? 0.94 : 0.82);
    var zRear = 14;
    var zFrontCab = -Ldown - (car.body === 'van' ? 70 : 95);
    var zHood = zFrontCab - (car.body === 'van' ? 48 : 88);
    var sillY = -6;
    var beltY = Math.max(H * 0.44, 34);
    var roofY = H + 12;
    var hoodY = car.body === 'van' ? beltY + 12 : beltY - 2;
    var wheelR = car.body === 'pickup' ? 38 : (car.body === 'suv' || car.body === 'van' ? 34 : 30);

    // Soft ground shadow under chassis
    drawPoly3D(
      [[-hw * 1.06, groundY + 0.5, zRear + 12], [hw * 1.06, groundY + 0.5, zRear + 12],
       [hw * 1.06, groundY + 0.5, zHood - 12], [-hw * 1.06, groundY + 0.5, zHood - 12]],
      scene.shadow, null, 0
    );

    // 4 wheels
    var rearAxleZ = -Math.min(58, Ldown * 0.34);
    var frontAxleZ = zHood + 44;
    drawWheel(-hw + 4, groundY, rearAxleZ, wheelR, 18);
    drawWheel(hw - 4, groundY, rearAxleZ, wheelR, 18);
    drawWheel(-hw + 4, groundY, frontAxleZ, wheelR, 18);
    drawWheel(hw - 4, groundY, frontAxleZ, wheelR, 18);

    var glassFill = scene.glass;
    var bodyFill  = scene.body;
    var contour   = scene.line;
    var brightEdge = scene.line;

    // Rear bumper
    drawPoly3D(
      [[-hw, sillY - 24, zRear], [hw, sillY - 24, zRear], [hw, sillY, zRear], [-hw, sillY, zRear]],
      scene.bodySolid, contour, 1.2
    );

    // Side panels (left and right)
    [-1, 1].forEach(function (side) {
      var x = side * hw;
      var rx = side * roofW;
      // Lower body flank
      drawPoly3D(
        [[x, sillY - 22, zRear], [x, sillY - 22, zHood], [x, beltY, zHood], [x, beltY, zRear]],
        bodyFill, contour, 1
      );

      if (car.body === 'pickup') {
        // Pickup cab only in front of bed (-Ldown)
        var cabRearZ = -car.lUp - 8;
        drawPoly3D(
          [[x, beltY, cabRearZ], [x, beltY, zFrontCab], [rx, roofY, zFrontCab + 32], [rx, roofY, cabRearZ + 6]],
          glassFill, contour, 1.1
        );
      } else {
        // Greenhouse (windows + C/D pillar)
        var roofRearZ = car.body === 'sedan' ? -Ldown * 0.56 : (car.body === 'van' ? 2 : -18);
        var windshieldTopZ = zFrontCab + (car.body === 'van' ? 20 : 48);
        drawPoly3D(
          [[x, beltY, zRear - 4], [x, beltY, zFrontCab], [rx, roofY, windshieldTopZ], [rx, roofY, roofRearZ]],
          glassFill, contour, 1.1
        );
      }
    });

    // Hood & Front fascia
    drawPoly3D(
      [[-hw, beltY, zFrontCab], [hw, beltY, zFrontCab], [hw * 0.94, hoodY, zHood], [-hw * 0.94, hoodY, zHood]],
      scene.bodySolid, contour, 1.1
    );

    // Roofline & Windshield
    var roofRearZ2 = car.body === 'pickup' ? -car.lUp - 2 : (car.body === 'sedan' ? -Ldown * 0.56 : (car.body === 'van' ? 2 : -18));
    var windTopZ = zFrontCab + (car.body === 'van' ? 20 : 48);
    drawPoly3D(
      [[-roofW, roofY, windTopZ], [roofW, roofY, windTopZ], [hw * 0.94, beltY, zFrontCab], [-hw * 0.94, beltY, zFrontCab]],
      scene.glass, brightEdge, 1.1
    );
    drawPoly3D(
      [[-roofW, roofY, roofRearZ2], [roofW, roofY, roofRearZ2], [roofW, roofY, windTopZ], [-roofW, roofY, windTopZ]],
      scene.body, contour, 1.1
    );

    // Glowing LED Taillights (left & right)
    [-1, 1].forEach(function (side) {
      var xOut = side * (hw - 3);
      var xIn  = side * (hw - 24);
      var tlPts = [
        [xIn, beltY - 12, zRear + 1], [xOut, beltY - 12, zRear + 1],
        [xOut, beltY - 3, zRear + 1], [xIn, beltY - 3, zRear + 1]
      ];
      drawPoly3D(tlPts, 'rgba(239, 68, 68, 0.72)', 'rgba(252, 165, 165, 0.9)', 1);
    });

    // Animated Tailgate!
    var openFrac = anim.tailgate;
    var owHalf = anim.curOW * 0.5 + 5;
    if (car.body === 'pickup') {
      // Pickup drop-down tailgate hinged at bottom (y=0, z=0)
      var gateH = 54;
      var ang = openFrac * (Math.PI * 0.5); // 0 = vertical up, 90deg = flat horizontal out
      var tipY = Math.cos(ang) * gateH;
      var tipZ = Math.sin(ang) * gateH;
      drawPoly3D(
        [[-owHalf, 0, 2], [owHalf, 0, 2], [owHalf, tipY, 2 + tipZ], [-owHalf, tipY, 2 + tipZ]],
        scene.bodySolid, brightEdge, 1.5
      );
    } else if (car.body === 'van') {
      // Double van barn doors swinging out left & right
      var doorAng = openFrac * 2.05; // ~118 deg open
      var panelW = owHalf;
      [-1, 1].forEach(function (side) {
        var hx = side * owHalf;
        var dx = -side * Math.cos(doorAng) * panelW;
        var dz = Math.sin(doorAng) * panelW;
        drawPoly3D(
          [[hx, 0, 2], [hx + dx, 0, 2 + dz], [hx + dx, anim.curOH + 4, 2 + dz], [hx, anim.curOH + 4, 2]],
          scene.body, brightEdge, 1.3
        );
      });
    } else {
      // Hatchback / SUV / Wagon / Sedan liftgate hinged at top (y = curOH + 6, z = 0)
      var hingeY = anim.curOH + 6;
      var hingeZ = car.body === 'sedan' ? -6 : -4;
      var gateLen = anim.curOH + 6;
      var liftAng = openFrac * 1.66; // ~95 deg open upward cleanly above roofline
      var tipZ2 = hingeZ + Math.sin(liftAng) * gateLen;
      var tipY2 = hingeY - Math.cos(liftAng) * gateLen;

      // Tailgate panel
      drawPoly3D(
        [[-owHalf, hingeY, hingeZ], [owHalf, hingeY, hingeZ], [owHalf * 0.96, tipY2, tipZ2], [-owHalf * 0.96, tipY2, tipZ2]],
        scene.body, brightEdge, 1.4
      );
      // Rear window glass inside tailgate
      if (car.body !== 'sedan') {
        var g0 = lerpPt([-owHalf * 0.84, hingeY, hingeZ], [-owHalf * 0.84, tipY2, tipZ2], 0.12);
        var g1 = lerpPt([owHalf * 0.84, hingeY, hingeZ],  [owHalf * 0.84, tipY2, tipZ2],  0.12);
        var g2 = lerpPt([owHalf * 0.84, hingeY, hingeZ],  [owHalf * 0.84, tipY2, tipZ2],  0.56);
        var g3 = lerpPt([-owHalf * 0.84, hingeY, hingeZ], [-owHalf * 0.84, tipY2, tipZ2], 0.56);
        drawPoly3D([g0, g1, g2, g3], scene.glass, scene.line, 1);
      }
      // Hydraulic struts when opening
      if (openFrac > 0.08) {
        [-1, 1].forEach(function (side) {
          var anchorCar = [side * (owHalf - 4), hingeY * 0.62, 0];
          var anchorGate = lerpPt([side * (owHalf - 4), hingeY, hingeZ], [side * (owHalf - 4), tipY2, tipZ2], 0.46);
          drawLine3D(anchorCar, anchorGate, scene.line, 2);
        });
      }
    }
  }

  function drawRearSeatBackrest(car, W, H, seatFold) {
    if (car.body === 'pickup' || car.id === 'van6m3') return;
    var hw = W * 0.48;
    var zHinge = -car.lUp;
    var backH = Math.min(H * 0.84, 62);
    // seatFold = 0 -> upright (angle = 0.18 rad leaning slightly back)
    // seatFold = 1 -> folded flat forward (angle = -1.48 rad)
    var ang = lerp(0.14, -1.48, seatFold);
    var topY = Math.max(5, Math.cos(ang) * backH);
    var topZ = zHinge + Math.sin(ang) * backH;

    // Backrest cushion slab
    var thick = 10;
    var ptsFront = [
      [-hw, 0, zHinge], [hw, 0, zHinge],
      [hw, topY, topZ], [-hw, topY, topZ]
    ];
    var ptsBack = [
      [-hw, 0, zHinge - thick], [hw, 0, zHinge - thick],
      [hw, topY, topZ - thick], [-hw, topY, topZ - thick]
    ];

    var seatFill = seatFold > 0.5 ? scene.body : scene.bodySolid;
    var seatStroke = seatFold > 0.5 ? scene.line : scene.line;

    drawPoly3D(ptsBack, scene.bodySolid, seatStroke, 1);
    drawPoly3D(ptsFront, seatFill, seatStroke, 1.3);
    // Top rim of backrest
    drawPoly3D([ptsFront[3], ptsFront[2], ptsBack[2], ptsBack[3]], scene.bodySolid, seatStroke, 1);

    // 60/40 split seam
    var splitX = -hw * 0.2;
    drawLine3D([splitX, 0, zHinge + 0.5], [splitX, topY, topZ + 0.5], scene.line, 1.4);

    // Two headrests on top when seats are upright/folding
    if (seatFold < 0.85) {
      [-hw * 0.56, hw * 0.56].forEach(function (hx) {
        var hrW = 11, hrH = 14;
        var hy1 = topY + Math.cos(ang) * hrH;
        var hz1 = topZ + Math.sin(ang) * hrH;
        drawPoly3D(
          [[hx - hrW, topY, topZ], [hx + hrW, topY, topZ], [hx + hrW, hy1, hz1], [hx - hrW, hy1, hz1]],
          scene.bodySolid, scene.line, 1.1
        );
      });
    }
  }

  function renderBootScene() {
    placedCallouts = [];
    var car = getCar();
    var v = state.verdict;
    var pal = getStatusPalette(v.status);

    var W = anim.curW;
    var H = anim.curH;
    var L = anim.curL;
    var OW = anim.curOW;
    var OH = anim.curOH;
    var groundY = -56;

    drawStudioBackground(pal);
    drawFloorGrid(groundY, 340, 40);

    // 1. Car body silhouette
    drawCarSilhouette(car, groundY, W, H, car.lDown, pal);

    // 2. Illuminated Trunk Floor & Glowing Wireframe Volume
    var hw = W * 0.5;
    drawPoly3D([[-hw, 0, 0], [hw, 0, 0], [hw, 0, -L], [-hw, 0, -L]], pal.floor, pal.wire, 1.5);
    // Subtle cargo mat lines inside boot
    for (var gz = -20; gz > -L; gz -= 20) {
      drawLine3D([-hw + 2, 0.3, gz], [hw - 2, 0.3, gz], pal.wireSoft, 1);
    }

    // Glowing trunk usable volume wireframe
    drawWireBox(-hw, hw, 0, H, -L, 0, pal.wire, 1.4, [5, 4]);

    // Rear Opening Aperture Frame (z = 0) with bright corner brackets
    var how = OW * 0.5;
    drawLine3D([-how, 0, 0.5], [how, 0, 0.5], pal.wire, 2.2);
    drawLine3D([-how, OH, 0.5], [how, OH, 0.5], pal.wire, 2.2);
    drawLine3D([-how, 0, 0.5], [-how, OH, 0.5], pal.wire, 2.2);
    drawLine3D([how, 0, 0.5], [how, OH, 0.5], pal.wire, 2.2);

    // 3. Animated Rear Seat Backrest
    drawRearSeatBackrest(car, W, H, anim.seatFold);

    // 4. Cargo Box sliding smoothly in/out
    var bx = anim.curBoxX;
    var by = anim.curBoxY;
    var bz = anim.curBoxZ;
    var slideOffset = (1 - anim.slide) * (bz * 0.72 + 55);
    var frontGap = bz > L ? 0 : Math.min(2, (L - bz) * 0.5);
    var boxZMin = -L + frontGap + slideOffset;
    var boxZMax = boxZMin + bz;
    var boxXMin = -bx * 0.5;
    var boxXMax = bx * 0.5;
    var boxYMin = 0.8;
    var boxYMax = boxYMin + by;
    var diagRad = anim.curBoxAngle * Math.PI / 180;

    // If diagonal fit, center inside boot along Z
    if (Math.abs(diagRad) > 0.01) {
      var centerZ = -L * 0.5 + slideOffset;
      boxZMin = centerZ - bz * 0.5;
      boxZMax = centerZ + bz * 0.5;
    }

    // Solid shaded 3D cargo box
    drawShadedBox(boxXMin, boxXMax, boxYMin, boxYMax, boxZMin, boxZMax, {
      rgb: pal.boxRGB,
      alpha: 0.9,
      edge: pal.boxEdge,
      lineWidth: 1.5,
      tape: true,
      angleY: diagRad
    });

    // 5. RED COLLISION / PROTRUSION HIGHLIGHT when it won't fit (and slid in)
    // Queue all 3D callouts so they always render on top of every translucent 3D box.
    var callouts = [];
    if (v.status === 'no' && anim.slide > 0.65) {
      var pulse = 0.75;
      var redRGB = [239, 68, 68];
      var redEdge = scene.fail;

      // Rear length protrusion (z > 0)
      var overLen = Math.max(0, bz - L);
      if (overLen > 0.4 && boxZMax > 0.4) {
        drawShadedBox(boxXMin - 0.5, boxXMax + 0.5, boxYMin, boxYMax + 0.5, 0, boxZMax + 0.5, {
          rgb: redRGB, alpha: 0.72 * pulse + 0.2, edge: redEdge, lineWidth: 2, hazard: true
        });
        // Glowing red collision plane at tailgate aperture
        drawPoly3D(
          [[Math.max(-how, boxXMin), 0, 0.8], [Math.min(how, boxXMax), 0, 0.8],
           [Math.min(how, boxXMax), Math.min(OH, boxYMax), 0.8], [Math.max(-how, boxXMin), Math.min(OH, boxYMax), 0.8]],
          'rgba(239, 68, 68, ' + (0.28 * pulse).toFixed(2) + ')', scene.fail, 2.4
        );
        callouts.push([0, boxYMax + 16, boxZMax * 0.5, '+' + fmtUnit(overLen) + ' OVER', 'rgba(185, 28, 28, 0.95)', '#fff', '#fca5a5']);
      }

      // Width protrusion (left & right beyond min(ow, w))
      var limHalfW = Math.min(OW, W) * 0.5;
      if (boxXMax > limHalfW + 0.4) {
        drawShadedBox(limHalfW, boxXMax + 0.5, boxYMin, boxYMax, boxZMin, boxZMax, {
          rgb: redRGB, alpha: 0.75 * pulse + 0.15, edge: redEdge, lineWidth: 1.8, hazard: true
        });
        drawShadedBox(boxXMin - 0.5, -limHalfW, boxYMin, boxYMax, boxZMin, boxZMax, {
          rgb: redRGB, alpha: 0.75 * pulse + 0.15, edge: redEdge, lineWidth: 1.8, hazard: true
        });
        callouts.push([boxXMax + 24, Math.max(boxYMax * 0.55, 22), (boxZMin + boxZMax) * 0.5, '+' + fmtUnit(bx - Math.min(OW, W)) + ' WIDE', 'rgba(185, 28, 28, 0.95)', '#fff', '#fca5a5']);
      }

      // Height protrusion (above min(oh, h))
      var limH = Math.min(OH, H);
      if (boxYMax > limH + 0.4) {
        drawShadedBox(boxXMin, boxXMax, limH, boxYMax + 0.5, boxZMin, boxZMax, {
          rgb: redRGB, alpha: 0.75 * pulse + 0.15, edge: redEdge, lineWidth: 1.8, hazard: true
        });
        callouts.push([0, boxYMax + 16, (boxZMin + boxZMax) * 0.5, '+' + fmtUnit(by - limH) + ' TALL', 'rgba(185, 28, 28, 0.95)', '#fff', '#fca5a5']);
      }
    }

    // 6. Clean 3D Dimension Callouts (drawn after all geometry so nothing occludes labels)
    // Boot usable length along near side floor (opposite the right-side WIDE callout)
    var dimX = -(hw + 22);
    drawLine3D([dimX, 0, 0], [dimX, 0, -L], scene.line, 1.2);
    drawLine3D([-(hw + 6), 0, 0], [dimX - 4, 0, 0], scene.line, 1.2);
    drawLine3D([-(hw + 6), 0, -L], [dimX - 4, 0, -L], scene.line, 1.2);
    if (cw >= 420) {
      callouts.push([dimX - 6, 4, -L * 0.5, 'Boot ' + fmtShort(L), scene.labelBg, scene.labelFg, scene.line]);
    }

    // Opening width badge at top of rear frame
    callouts.push([0, OH + 16, 2, 'Opening ' + fmtShort(OW) + ' × ' + fmtShort(OH), scene.labelBg, scene.labelFg, scene.line]);

    // Cargo box label
    if (v.status !== 'no' || anim.slide <= 0.65) {
      var labelY = boxYMax + 10;
      callouts.push([0, labelY, (boxZMin + boxZMax) * 0.5,
        fmtShort(bx) + ' × ' + fmtShort(by) + ' × ' + fmtShort(bz),
        pal.badgeBg, pal.badgeFg, pal.badgeBorder]);
    }

    for (var ci = 0; ci < callouts.length; ci++) {
      var co = callouts[ci];
      drawCallout3D(co[0], co[1], co[2], co[3], co[4], co[5], co[6]);
    }
  }

  function renderDoorScene() {
    placedCallouts = [];
    var v = state.verdict;
    var pal = getStatusPalette(v.status);
    var dw = state.door.w;
    var dh = state.door.h;
    var hdw = dw * 0.5;
    var wallW = Math.max(dw + 150, 250);
    var wallH = dh + 48;
    var wallT = 16;

    drawStudioBackground(pal);
    drawFloorGrid(0, 320, 40);

    // 1. 3D Wall with Doorway Cutout (Left, Right, Lintel)
    var wallRGB = scene.dark ? [110,114,122] : [165,162,154];
    drawShadedBox(-wallW * 0.5, -hdw, 0, wallH, -wallT * 0.5, wallT * 0.5, { rgb: wallRGB, alpha: 0.72, edge: scene.line });
    drawShadedBox(hdw, wallW * 0.5, 0, wallH, -wallT * 0.5, wallT * 0.5, { rgb: wallRGB, alpha: 0.72, edge: scene.line });
    drawShadedBox(-hdw, hdw, dh, wallH, -wallT * 0.5, wallT * 0.5, { rgb: wallRGB, alpha: 0.72, edge: scene.line });

    // Glowing doorway clearance aperture frame
    drawLine3D([-hdw, 0, wallT * 0.55], [hdw, 0, wallT * 0.55], pal.wire, 2);
    drawLine3D([-hdw, dh, wallT * 0.55], [hdw, dh, wallT * 0.55], pal.wire, 2.4);
    drawLine3D([-hdw, 0, wallT * 0.55], [-hdw, dh, wallT * 0.55], pal.wire, 2.4);
    drawLine3D([hdw, 0, wallT * 0.55], [hdw, dh, wallT * 0.55], pal.wire, 2.4);

    // Hinged door leaf swinging open into the room (-z)
    var openAng = anim.tailgate * 1.48; // ~85 deg open
    var hx = -hdw;
    var hz = -wallT * 0.5;
    var dx = Math.cos(openAng) * dw;
    var dz = -Math.sin(openAng) * dw;
    drawPoly3D(
      [[hx, 0, hz], [hx + dx, 0, hz + dz], [hx + dx, dh - 2, hz + dz], [hx, dh - 2, hz]],
      scene.body, scene.line, 1.4
    );
    // Door handle dot
    var hPos = lerpPt([hx, dh * 0.48, hz], [hx + dx, dh * 0.48, hz + dz], 0.88);
    drawLine3D(hPos, [hPos[0], hPos[1], hPos[2] + 6], '#f8fafc', 3);

    // 2. Cargo Box passing through doorway
    var bx = anim.curBoxX;
    var by = anim.curBoxY;
    var bz = anim.curBoxZ;
    // Slide from front (+z) cleanly through z=0 threshold
    var centerZ = lerp(bz * 0.65 + 48, 0, anim.slide);
    var boxXMin = -bx * 0.5, boxXMax = bx * 0.5;
    var boxYMin = 0.8, boxYMax = boxYMin + by;
    var boxZMin = centerZ - bz * 0.5, boxZMax = centerZ + bz * 0.5;

    drawShadedBox(boxXMin, boxXMax, boxYMin, boxYMax, boxZMin, boxZMax, {
      rgb: pal.boxRGB, alpha: 0.9, edge: pal.boxEdge, lineWidth: 1.5, tape: true
    });

    // 3. Red collision highlight if box exceeds doorway width or height
    var doorCallouts = [];
    if (v.status === 'no' && anim.slide > 0.6) {
      var pulse = 0.75;
      var redRGB = [239, 68, 68];
      var redEdge = scene.fail;
      if (bx > dw + 0.3) {
        drawShadedBox(hdw, boxXMax + 0.5, boxYMin, boxYMax, boxZMin, boxZMax, {
          rgb: redRGB, alpha: 0.72 * pulse + 0.18, edge: redEdge, lineWidth: 1.8, hazard: true
        });
        drawShadedBox(boxXMin - 0.5, -hdw, boxYMin, boxYMax, boxZMin, boxZMax, {
          rgb: redRGB, alpha: 0.72 * pulse + 0.18, edge: redEdge, lineWidth: 1.8, hazard: true
        });
        doorCallouts.push([boxXMax + 18, Math.min(by * 0.5, dh * 0.6), 0, '+' + fmtUnit(bx - dw) + ' WIDE', 'rgba(185, 28, 28, 0.95)', '#fff', '#fca5a5']);
      }
      if (by > dh + 0.3) {
        drawShadedBox(boxXMin, boxXMax, dh, boxYMax + 0.5, boxZMin, boxZMax, {
          rgb: redRGB, alpha: 0.72 * pulse + 0.18, edge: redEdge, lineWidth: 1.8, hazard: true
        });
        doorCallouts.push([0, boxYMax + 14, 0, '+' + fmtUnit(by - dh) + ' TALL', 'rgba(185, 28, 28, 0.95)', '#fff', '#fca5a5']);
      }
    }

    // 4. Dimension Callouts (drawn after all 3D geometry)
    doorCallouts.push([0, dh + 18, wallT * 0.6, 'Door ' + fmtShort(dw) + ' × ' + fmtShort(dh), scene.labelBg, scene.labelFg, scene.line]);
    doorCallouts.push([0, boxYMax + 12, boxZMax,
      fmtShort(bx) + ' × ' + fmtShort(by) + ' × ' + fmtShort(bz),
      pal.badgeBg, pal.badgeFg, pal.badgeBorder]);
    for (var di = 0; di < doorCallouts.length; di++) {
      var dco = doorCallouts[di];
      drawCallout3D(dco[0], dco[1], dco[2], dco[3], dco[4], dco[5], dco[6]);
    }
  }

  // =========================================================================
  // Animation loop
  // =========================================================================
  var framePending = false;
  var sceneVisible = false;
  var animateUntil = 0;
  function drawSceneNow() {
    if (!ctx || !state.verdict) return;
    updateCamera();
    if (state.mode === 'boot') renderBootScene();
    else renderDoorScene();
  }
  function requestScene(continuation) {
    if (continuation !== true) animateUntil = performance.now() + 1800;
    if (!ctx || framePending || !sceneVisible || document.hidden) return;
    framePending = true;
    window.requestAnimationFrame(tick);
  }
  var lastTs = 0;
  function tick(ts) {
    var dt = lastTs ? Math.min((ts - lastTs) / 1000, 0.05) : 0.016;
    lastTs = ts;
    framePending = false;
    if (!sceneVisible || document.hidden) return;
    var reduced = motionPreference.matches;
    anim.time = 0;

    var k = reduced ? 1 : 1 - Math.exp(-9.5 * dt);
    var kSlow = reduced ? 1 : 1 - Math.exp(-6.5 * dt);

    // Inertial orbit damping
    if (!dragging && !reduced) {
      anim.targetYaw += anim.velYaw;
      anim.targetPitch = clamp(anim.targetPitch + anim.velPitch, 0.06, 1.38);
      anim.velYaw *= Math.pow(0.88, dt * 60);
      anim.velPitch *= Math.pow(0.88, dt * 60);
    }

    anim.yaw = lerp(anim.yaw, anim.targetYaw, k);
    anim.pitch = lerp(anim.pitch, anim.targetPitch, k);
    anim.dist = lerp(anim.dist, anim.targetDist, k);

    anim.seatFold = lerp(anim.seatFold, state.seatsDown ? 1 : 0, kSlow);
    anim.tailgate = lerp(anim.tailgate, state.tailgateOpen ? 1 : 0, kSlow);
    anim.slide = lerp(anim.slide, state.loadedIn ? 1 : 0, kSlow);

    var car = getCar();
    var targetL = lerp(car.lUp, car.lDown, anim.seatFold);
    anim.curL = lerp(anim.curL, targetL, k);
    anim.curW = lerp(anim.curW, car.w, k);
    anim.curH = lerp(anim.curH, car.h, k);
    anim.curOW = lerp(anim.curOW, car.ow, k);
    anim.curOH = lerp(anim.curOH, car.oh, k);

    if (state.verdict) {
      anim.curBoxX = lerp(anim.curBoxX, state.verdict.across, k);
      anim.curBoxY = lerp(anim.curBoxY, state.verdict.up, k);
      anim.curBoxZ = lerp(anim.curBoxZ, state.verdict.along, k);
      anim.curBoxAngle = lerp(anim.curBoxAngle, state.verdict.diagonal ? state.verdict.diagDeg : 0, k);
    }

    if (ctx) {
      updateCamera();
      if (state.mode === 'boot') renderBootScene();
      else renderDoorScene();
    }

    if (!motionPreference.matches && performance.now() < animateUntil) requestScene(true);
  }

  // =========================================================================
  // Verdict PNG Card Generator (1200×675 crisp shareable card)
  // =========================================================================
  function exportVerdictPNG() {
    var out = document.createElement('canvas');
    out.width = 1200;
    out.height = 675;
    var c = out.getContext('2d');
    var v = state.verdict;
    var car = getCar();

    // Background
    var bg = c.createLinearGradient(0, 0, 1200, 675);
    bg.addColorStop(0, '#090e17');
    bg.addColorStop(1, '#121c2b');
    c.fillStyle = bg;
    c.fillRect(0, 0, 1200, 675);

    var accent = v.status === 'ok' ? '#10b981' : (v.status === 'tight' ? '#f59e0b' : '#ef4444');
    var accentSoft = v.status === 'ok' ? 'rgba(16,185,129,0.22)' : (v.status === 'tight' ? 'rgba(245,158,11,0.22)' : 'rgba(239,68,68,0.24)');

    var rg = c.createRadialGradient(900, 180, 20, 900, 180, 520);
    rg.addColorStop(0, accentSoft);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = rg;
    c.fillRect(0, 0, 1200, 675);

    // Header bar
    c.fillStyle = '#f8fafc';
    c.font = '800 28px system-ui, -apple-system, sans-serif';
    c.fillText('Will It Fit? · 3D Simulator', 48, 62);

    // Right brand pill
    c.save();
    c.beginPath();
    roundRect(c, 898, 30, 254, 42, 999);
    c.fillStyle = 'rgba(255,255,255,0.08)';
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.18)';
    c.lineWidth = 1.5;
    c.stroke();
    c.fillStyle = '#e2e8f0';
    c.font = '700 17px system-ui, -apple-system, sans-serif';
    c.textAlign = 'center';
    c.fillText('willitfit · Android AR', 1025, 57);
    c.restore();

    // Framed live 3D canvas snapshot on left
    var snapX = 48, snapY = 98, snapW = 680, snapH = 472;
    c.save();
    c.beginPath();
    roundRect(c, snapX, snapY, snapW, snapH, 24);
    c.clip();
    // Cover-fit live canvas into snapshot rect
    var srcAspect = canvas.width / canvas.height;
    var dstAspect = snapW / snapH;
    var sx = 0, sy = 0, sw = canvas.width, sh = canvas.height;
    if (srcAspect > dstAspect) {
      sw = canvas.height * dstAspect;
      sx = (canvas.width - sw) * 0.5;
    } else {
      sh = canvas.width / dstAspect;
      sy = (canvas.height - sh) * 0.5;
    }
    c.drawImage(canvas, sx, sy, sw, sh, snapX, snapY, snapW, snapH);
    c.restore();

    c.save();
    c.beginPath();
    roundRect(c, snapX, snapY, snapW, snapH, 24);
    c.strokeStyle = accent;
    c.lineWidth = 2.5;
    c.stroke();
    c.restore();

    // Right verdict panel
    var rx = 762, rw = 390;

    // Status pill
    var badgeTxt = v.status === 'ok' ? 'FITS CLEANLY' : (v.status === 'tight' ? 'TIGHT FIT' : "WON'T FIT");
    c.save();
    c.beginPath();
    roundRect(c, rx, 102, 186, 40, 999);
    c.fillStyle = accentSoft;
    c.fill();
    c.strokeStyle = accent;
    c.lineWidth = 2;
    c.stroke();
    c.fillStyle = accent;
    c.font = '800 16px system-ui, -apple-system, sans-serif';
    c.textAlign = 'center';
    c.fillText(badgeTxt, rx + 93, 128);
    c.restore();

    // Headline verdict (word-wrapped)
    c.fillStyle = '#ffffff';
    c.font = '800 30px system-ui, -apple-system, sans-serif';
    var cleanTitle = v.title.replace(/^[^\w\s]+\s*/, '');
    var yCur = drawWrappedText(c, cleanTitle, rx, 186, rw, 38);

    // Spec summary card
    yCur += 18;
    c.save();
    c.beginPath();
    roundRect(c, rx, yCur, rw, 232, 20);
    c.fillStyle = 'rgba(255,255,255,0.05)';
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.12)';
    c.lineWidth = 1.5;
    c.stroke();
    c.restore();

    var sy1 = yCur + 34;
    var spaceTitle = state.mode === 'boot'
      ? car.name + ' (' + (state.seatsDown ? (car.body === 'pickup' ? 'Tailgate down' : 'Seats down') : (car.body === 'pickup' ? 'Tailgate closed' : 'Seats up')) + ')'
      : 'Doorway (' + fmtShort(state.door.w) + ' × ' + fmtShort(state.door.h) + ')';
    var spaceDims = state.mode === 'boot'
      ? 'Boot ' + fmtShort(state.seatsDown ? car.lDown : car.lUp) + ' L × ' + fmtShort(car.w) + ' W × ' + fmtShort(car.h) + ' H'
      : 'Clear opening: ' + fmtShort(state.door.w) + ' wide × ' + fmtShort(state.door.h) + ' tall';

    drawSpecRow(c, rx + 22, sy1, 'SPACE / VEHICLE', spaceTitle, spaceDims);
    drawSpecRow(c, rx + 22, sy1 + 80, 'ITEM DIMENSIONS', state.itemName,
      fmtShort(state.obj.w) + ' × ' + fmtShort(state.obj.d) + ' × ' + fmtShort(state.obj.h));
    drawSpecRow(c, rx + 22, sy1 + 160, 'ORIENTATION', v.carry.label,
      v.fits ? (fmtUnit(v.margin) + ' to spare') : (fmtUnit(v.margin) + ' over ' + v.limitLabel));

    // Footer bar
    c.fillStyle = '#94a3b8';
    c.font = '600 18px system-ui, -apple-system, sans-serif';
    c.fillText('Simulate in 3D or scan your real room & car in Android AR (Free)', 48, 626);
    c.fillStyle = '#f8fafc';
    c.textAlign = 'right';
    c.fillText('thomasgorisse.github.io/willitfit', 1152, 626);
    c.textAlign = 'left';

    var slug = (state.mode === 'boot' ? car.id : 'door') + '-' + (state.itemId || 'custom');
    var filename = 'willitfit-verdict-' + slug + '.png';

    var btn = document.getElementById('sim-png-btn');
    var orig = btn ? btn.textContent : '';

    out.toBlob(function (blob) {
      if (!blob) return;
      // Trigger clean download
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);

      if (btn) {
        btn.textContent = '✓ Verdict PNG saved!';
        setTimeout(function () { btn.textContent = orig; }, 2200);
      }
    }, 'image/png');
  }

  function drawWrappedText(c, text, x, y, maxW, lineH) {
    var words = text.split(' ');
    var line = '';
    for (var i = 0; i < words.length; i++) {
      var test = line ? line + ' ' + words[i] : words[i];
      if (c.measureText(test).width > maxW && line) {
        c.fillText(line, x, y);
        line = words[i];
        y += lineH;
      } else {
        line = test;
      }
    }
    if (line) { c.fillText(line, x, y); y += lineH; }
    return y;
  }

  function drawSpecRow(c, x, y, label, main, sub) {
    c.fillStyle = '#64748b';
    c.font = '700 12px system-ui, -apple-system, sans-serif';
    c.fillText(label, x, y);
    c.fillStyle = '#f1f5f9';
    c.font = '700 18px system-ui, -apple-system, sans-serif';
    c.fillText(main, x, y + 23);
    c.fillStyle = '#94a3b8';
    c.font = '500 14px system-ui, -apple-system, sans-serif';
    c.fillText(sub, x, y + 43);
  }

  // =========================================================================
  // UI Binding & Synchronization
  // =========================================================================
  function updateUI() {
    requestScene();
    var sharedBanner = document.getElementById('sim-shared-item');
    if (sharedBanner) {
      sharedBanner.hidden = !sharedItem;
      sharedBanner.textContent = sharedItem ? sharedLinks.bannerText(sharedItem, state.unit) + '. You can edit these sizes.' : '';
      var itemSliders = document.getElementById('sim-sl-w').closest('.sim-sliders');
      if (itemSliders) itemSliders.classList.toggle('shared-item-fields', !!sharedItem);
    }
    var car = getCar();
    state.verdict = state.mode === 'boot'
      ? evaluateBoot(state.obj, car, state.seatsDown)
      : evaluateDoor(state.obj, state.door);

    var v = state.verdict;

    // Auto camera distance for large vans / pickups / doorways
    if (state.mode === 'boot') {
      var refSpan = Math.max(car.lDown, car.h * 2.1, 165);
      if (!dragging) anim.targetDist = clamp(refSpan * 2.55, 430, 620);
    } else {
      if (!dragging) anim.targetDist = 520;
    }

    // Verdict banner
    var banner = document.getElementById('sim-verdict');
    if (banner) {
      banner.className = 'sim-verdict sim-verdict--' + v.status;
      document.getElementById('sim-v-title').textContent = v.title;
      document.getElementById('sim-v-detail').textContent = v.detail;
      document.getElementById('sim-v-tip').textContent = v.tip;

      var foldFixBtn = document.getElementById('sim-fold-fix');
      if (foldFixBtn) {
        foldFixBtn.style.display = v.canFixByFolding ? 'inline-flex' : 'none';
      }
    }

    // Canvas HUD badges
    var hudSpace = document.getElementById('sim-hud-space');
    if (hudSpace) {
      if (state.mode === 'boot') {
        var activeL = state.seatsDown ? car.lDown : car.lUp;
        var dimsStr = state.unit === 'in'
          ? (activeL / 2.54).toFixed(0) + '×' + (car.w / 2.54).toFixed(0) + '×' + (car.h / 2.54).toFixed(0) + ' in'
          : activeL + '×' + car.w + '×' + car.h + ' cm';
        hudSpace.textContent = car.name + ' · ' + dimsStr;
      } else {
        hudSpace.textContent = 'Doorway · ' + fmtShort(state.door.w) + ' × ' + fmtShort(state.door.h);
      }
    }

    // Mode visibility
    var bootCtrls = document.getElementById('sim-boot-controls');
    var doorCtrls = document.getElementById('sim-door-controls');
    if (bootCtrls) bootCtrls.style.display = state.mode === 'boot' ? '' : 'none';
    if (doorCtrls) doorCtrls.style.display = state.mode === 'door' ? '' : 'none';

    // Update mode tabs
    document.querySelectorAll('[data-sim-mode]').forEach(function (btn) {
      btn.setAttribute('aria-selected', String(btn.dataset.simMode === state.mode));
    });

    // Update seats toggle
    var btnUp = document.getElementById('sim-seats-up');
    var btnDown = document.getElementById('sim-seats-down');
    if (btnUp && btnDown) {
      btnUp.setAttribute('aria-pressed', String(!state.seatsDown));
      btnDown.setAttribute('aria-pressed', String(state.seatsDown));
      btnUp.textContent = car.body === 'pickup' ? 'Tailgate Closed' : 'Seats Up';
      btnDown.textContent = car.body === 'pickup' ? 'Tailgate Down' : 'Seats Down';
    }

    // Update car specs readout
    var carSpec = document.getElementById('sim-car-spec');
    if (carSpec) {
      carSpec.innerHTML =
        '<span>Opening <strong>' + fmtShort(car.ow) + ' × ' + fmtShort(car.oh) + '</strong></span>' +
        '<span>Seats up <strong>' + fmtShort(car.lUp) + '</strong></span>' +
        '<span>Seats down <strong>' + fmtShort(car.lDown) + '</strong></span>' +
        '<span>Interior <strong>' + fmtShort(car.w) + ' × ' + fmtShort(car.h) + '</strong></span>';
    }

    // Update item preset chips
    document.querySelectorAll('[data-sim-item]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', String(btn.dataset.simItem === state.itemId));
    });

    // Update sliders & readouts
    syncSliders();

    // Update Play Store CTA link with live measurements
    var playBtn = document.getElementById('sim-play-cta');
    if (playBtn) {
      var q = 'o=' + [state.obj.w, state.obj.d, state.obj.h].map(Math.round).join('x') +
        (state.mode === 'boot'
          ? '&boot=' + [car.ow, car.oh, state.seatsDown ? car.lDown : car.lUp, car.w, car.h].join('x') + (!state.seatsDown && car.lDown > car.lUp ? '&bootDown=' + car.lDown : '')
          : '&door=' + [state.door.w, state.door.h].join('x')) +
        (state.unit === 'in' ? '&u=in' : '');
      var playUrl = 'https://play.google.com/store/apps/details?id=' + PKG +
        '&referrer=' + encodeURIComponent('utm_source=web_sim3d&utm_medium=' + (state.utmMedium || 'cta') + '&' + q);
      var store = storePlatform();
      var iosAlt = document.getElementById('sim-ios-alt');
      if (store === 'ios') {
        // iPhone and iPad: the App Store, with the iOS label.
        playBtn.href = APP_STORE;
        playBtn.textContent = playBtn.getAttribute('data-ios') || playBtn.textContent;
      } else {
        playBtn.href = store === 'android'
          ? 'intent://thomasgorisse.github.io/willitfit/check/?' + q + '#Intent;scheme=https;package=' + PKG + ';S.browser_fallback_url=' + encodeURIComponent(playUrl) + ';end'
          : playUrl;
      }
      // Computers and the rest: Play stays, with an App Store line under the buttons.
      if (iosAlt) iosAlt.hidden = store !== 'other';
    }

    // Update action button labels
    var tgBtn = document.getElementById('sim-toggle-gate');
    if (tgBtn) {
      tgBtn.textContent = state.mode === 'boot'
        ? (state.tailgateOpen ? 'Close Tailgate' : 'Open Tailgate')
        : (state.tailgateOpen ? 'Close Door' : 'Open Door');
    }
    var slideBtn = document.getElementById('sim-toggle-slide');
    if (slideBtn) {
      slideBtn.textContent = state.loadedIn ? 'Pull Out' : 'Load In';
    }
  }

  function syncSliders() {
    var map = [
      { key: 'w', slider: 'sim-sl-w', val: 'sim-val-w' },
      { key: 'd', slider: 'sim-sl-d', val: 'sim-val-d' },
      { key: 'h', slider: 'sim-sl-h', val: 'sim-val-h' }
    ];
    map.forEach(function (m) {
      var sl = document.getElementById(m.slider);
      var vl = document.getElementById(m.val);
      if (sl) {
        // Seller items can use the full SharedCheck range, including tenths of a cm.
        sl.min = Math.min(Number(sl.min), state.obj[m.key]);
        sl.max = Math.max(Number(sl.max), state.obj[m.key]);
        sl.step = 'any';
        sl.value = state.obj[m.key];
      }
      if (vl) vl.textContent = fmtShort(state.obj[m.key]);
    });

    var dwSl = document.getElementById('sim-sl-dw');
    var dhSl = document.getElementById('sim-sl-dh');
    if (dwSl) dwSl.value = Math.round(state.door.w);
    if (dhSl) dhSl.value = Math.round(state.door.h);
    var dwVal = document.getElementById('sim-val-dw');
    var dhVal = document.getElementById('sim-val-dh');
    if (dwVal) dwVal.textContent = fmtShort(state.door.w);
    if (dhVal) dhVal.textContent = fmtShort(state.door.h);

    // Sync unit toggle pills inside simulator
    var bCm = document.getElementById('sim-u-cm');
    var bIn = document.getElementById('sim-u-in');
    if (bCm) bCm.setAttribute('aria-pressed', String(state.unit === 'cm'));
    if (bIn) bIn.setAttribute('aria-pressed', String(state.unit === 'in'));
  }

  function setUnit(u) {
    if (u !== 'cm' && u !== 'in') return;
    state.unit = u;
    updateUI();
  }

  function resizeCanvas() {
    if (!canvas || !ctx) return;
    var rect = canvas.parentElement.getBoundingClientRect();
    cw = Math.max(280, Math.floor(rect.width));
    ch = Math.max(300, Math.floor(rect.height));
    var prevDpr = dpr;
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    var nextW = Math.floor(cw * dpr);
    var nextH = Math.floor(ch * dpr);
    if (canvas.width !== nextW || canvas.height !== nextH || dpr !== prevDpr) {
      canvas.width = nextW;
      canvas.height = nextH;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawSceneNow();
    }
    requestScene();
  }

  function initPointerControls() {
    canvas.addEventListener('pointerdown', function (e) {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      anim.velYaw = 0;
      anim.velPitch = 0;
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      var dx = e.clientX - lastX;
      var dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      anim.targetYaw -= dx * 0.0085;
      anim.targetPitch = clamp(anim.targetPitch + dy * 0.0065, 0.06, 1.38);
      anim.velYaw = -dx * 0.0022;
      anim.velPitch = dy * 0.0016;
      requestScene();
    });
    var endDrag = function () { dragging = false; };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);

    canvas.addEventListener('wheel', function (e) {
      e.preventDefault();
      anim.targetDist = clamp(anim.targetDist + e.deltaY * 0.45, 240, 740);
      requestScene();
    }, { passive: false });
  }

  function populateControls() {
    // Populate 20-car select dropdown
    var sel = document.getElementById('sim-car-select');
    if (sel) {
      sel.innerHTML = '';
      CARS.forEach(function (car) {
        var opt = document.createElement('option');
        opt.value = car.id;
        opt.textContent = car.name;
        if (car.id === state.carId) opt.selected = true;
        sel.appendChild(opt);
      });
      sel.addEventListener('change', function () {
        state.carId = sel.value;
        state.manualCarryId = null;
        // Brief celebratory tailgate animation bounce
        anim.tailgate = Math.min(anim.tailgate, 0.55);
        state.tailgateOpen = true;
        updateUI();
      });
    }

    // Popular quick car pills (top 6 popular quick-switchers right under dropdown)
    var quickCars = document.getElementById('sim-car-quick');
    if (quickCars) {
      var featured = ['modely', 'golf', 'p3008', 'clio', 'rav4', 'van6m3'];
      quickCars.innerHTML = '';
      featured.forEach(function (id) {
        var car = CARS.find(function (c) { return c.id === id; });
        if (!car) return;
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'sim-pill';
        b.textContent = car.name.replace('Small Rental ', '');
        b.dataset.quickCar = car.id;
        b.onclick = function () {
          state.carId = car.id;
          if (sel) sel.value = car.id;
          state.manualCarryId = null;
          state.tailgateOpen = true;
          updateUI();
          syncQuickCars();
        };
        quickCars.appendChild(b);
      });
      syncQuickCars();
    }

    function syncQuickCars() {
      document.querySelectorAll('[data-quick-car]').forEach(function (b) {
        b.setAttribute('aria-pressed', String(b.dataset.quickCar === state.carId));
      });
    }
    if (sel) sel.addEventListener('change', syncQuickCars);

    // Door presets
    var doorPresets = document.getElementById('sim-door-presets');
    if (doorPresets) {
      doorPresets.innerHTML = '';
      DOORS.forEach(function (d) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'sim-pill';
        b.textContent = d.name;
        b.dataset.doorPreset = d.id;
        b.setAttribute('aria-pressed', String(d.id === state.doorId));
        b.onclick = function () {
          state.doorId = d.id;
          state.door = { w: d.w, h: d.h };
          state.manualCarryId = null;
          document.querySelectorAll('[data-door-preset]').forEach(function (el) {
            el.setAttribute('aria-pressed', String(el.dataset.doorPreset === d.id));
          });
          updateUI();
        };
        doorPresets.appendChild(b);
      });
    }

    // Quick item preset pills
    var itemWrap = document.getElementById('sim-item-presets');
    if (itemWrap) {
      var sharedBanner = document.createElement('p');
      sharedBanner.id = 'sim-shared-item';
      sharedBanner.className = 'shared-item-banner';
      sharedBanner.hidden = true;
      itemWrap.parentElement.insertBefore(sharedBanner, itemWrap);
      itemWrap.innerHTML = '';
      activeItems.forEach(function (it) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'sim-item-pill';
        b.dataset.simItem = it.id;
        b.setAttribute('aria-pressed', String(it.id === state.itemId));
        b.innerHTML = '<span>' + it.name + '</span><small>' + it.dimsLabel + '</small>';
        b.onclick = function () {
          sharedItem = null;
          state.itemId = it.id;
          state.itemName = it.name;
          state.uprightOnly = false;
          state.itemKind = it.kind;
          state.obj = { w: it.w, d: it.d, h: it.h };
          state.manualCarryId = null;
          state.loadedIn = true;
          updateUI();
        };
        itemWrap.appendChild(b);
      });
    }

    // Live W / D / H sliders
    [['w', 'sim-sl-w'], ['d', 'sim-sl-d'], ['h', 'sim-sl-h']].forEach(function (pair) {
      var sl = document.getElementById(pair[1]);
      if (!sl) return;
      sl.addEventListener('input', function () {
        sharedItem = null;
        state.obj[pair[0]] = Number(sl.value);
        state.itemId = null;
        state.itemName = 'Custom Item';
        state.manualCarryId = null;
        updateUI();
      });
    });

    // Door sliders
    [['w', 'sim-sl-dw'], ['h', 'sim-sl-dh']].forEach(function (pair) {
      var sl = document.getElementById(pair[1]);
      if (!sl) return;
      sl.addEventListener('input', function () {
        state.door[pair[0]] = Number(sl.value);
        state.doorId = null;
        state.manualCarryId = null;
        document.querySelectorAll('[data-door-preset]').forEach(function (el) {
          el.setAttribute('aria-pressed', 'false');
        });
        updateUI();
      });
    });

    // Mode tabs (Car Boot 3D vs Doorway 3D)
    document.querySelectorAll('[data-sim-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.mode = btn.dataset.simMode;
        state.manualCarryId = null;
        state.tailgateOpen = true;
        state.loadedIn = true;
        anim.targetYaw = state.mode === 'boot' ? -0.62 : 0.42;
        anim.targetPitch = state.mode === 'boot' ? 0.34 : 0.24;
        updateUI();
      });
    });

    // Seats Up / Down toggle
    var btnUp = document.getElementById('sim-seats-up');
    var btnDown = document.getElementById('sim-seats-down');
    if (btnUp) btnUp.addEventListener('click', function () {
      state.seatsDown = false;
      state.manualCarryId = null;
      updateUI();
    });
    if (btnDown) btnDown.addEventListener('click', function () {
      state.seatsDown = true;
      state.manualCarryId = null;
      updateUI();
    });

    // One-click "Fold Rear Seats" fix inside red verdict banner
    var foldFix = document.getElementById('sim-fold-fix');
    if (foldFix) foldFix.addEventListener('click', function () {
      state.seatsDown = true;
      state.manualCarryId = null;
      updateUI();
    });

    // Camera preset buttons
    document.querySelectorAll('[data-cam-view]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', String(btn.dataset.camView === 'iso'));
      btn.addEventListener('click', function () {
        document.querySelectorAll('[data-cam-view]').forEach(function (camera) {
          camera.setAttribute('aria-pressed', String(camera === btn));
        });
        var v = btn.dataset.camView;
        if (v === 'iso')  { anim.targetYaw = state.mode === 'boot' ? -0.62 : 0.45; anim.targetPitch = 0.34; }
        if (v === 'rear') { anim.targetYaw = 0.0; anim.targetPitch = 0.14; }
        if (v === 'side') { anim.targetYaw = -1.52; anim.targetPitch = 0.18; }
        if (v === 'top')  { anim.targetYaw = -0.02; anim.targetPitch = 1.32; }
      });
    });

    // Tailgate / Door Open & Slide In/Out & Rotate Cargo
    var tgBtn = document.getElementById('sim-toggle-gate');
    if (tgBtn) tgBtn.addEventListener('click', function () {
      state.tailgateOpen = !state.tailgateOpen;
      updateUI();
    });
    var slideBtn = document.getElementById('sim-toggle-slide');
    if (slideBtn) slideBtn.addEventListener('click', function () {
      state.loadedIn = !state.loadedIn;
      updateUI();
    });
    var rotBtn = document.getElementById('sim-rotate-box');
    if (rotBtn) rotBtn.addEventListener('click', function () {
      var start = state.verdict.ord;
      do {
        start = (start + 1) % CARRIES.length;
      } while (state.mode === 'boot' && state.uprightOnly && !CARRIES[start].upright);
      state.manualCarryId = CARRIES[start].id;
      updateUI();
    });

    // PNG Share Verdict Card button
    var pngBtn = document.getElementById('sim-png-btn');
    if (pngBtn) pngBtn.addEventListener('click', exportVerdictPNG);

    // Simulator cm / in toggle
    var bCm = document.getElementById('sim-u-cm');
    var bIn = document.getElementById('sim-u-in');
    if (bCm) bCm.addEventListener('click', function () { setUnit('cm'); });
    if (bIn) bIn.addEventListener('click', function () { setUnit('in'); });

    // URL query param deep-link support (?car=golf&item=tv65&mode=door&u=in)
    var params = new URLSearchParams(window.location.search);
    if (params.get('u') === 'in' || params.get('u') === 'cm') state.unit = params.get('u');
    if (params.get('mode') === 'door' || params.get('space') === 'door') state.mode = 'door';
    var qCar = params.get('car');
    if (qCar && CARS.some(function (c) { return c.id === qCar; })) {
      state.carId = qCar;
      if (sel) sel.value = qCar;
      syncQuickCars();
    }
    var qItem = params.get('item') || params.get('preset');
    if (qItem) {
      var found = findItemPreset(qItem);
      if (found) {
        var hadBefore = activeItems.some(function (it) { return it.id === found.id; });
        ensureActiveItem(found);
        state.itemId = found.id;
        state.itemName = found.name;
        state.itemKind = found.kind;
        state.obj = { w: found.w, d: found.d, h: found.h };
        if (!hadBefore && itemWrap) {
          itemWrap.innerHTML = '';
          activeItems.forEach(function (it) {
            var b = document.createElement('button');
            b.type = 'button';
            b.className = 'sim-item-pill';
            b.dataset.simItem = it.id;
            b.setAttribute('aria-pressed', String(it.id === state.itemId));
            b.innerHTML = '<span>' + it.name + '</span><small>' + it.dimsLabel + '</small>';
            b.onclick = function () {
              sharedItem = null;
              state.itemId = it.id;
              state.itemName = it.name;
              state.uprightOnly = false;
              state.itemKind = it.kind;
              state.obj = { w: it.w, d: it.d, h: it.h };
              state.manualCarryId = null;
              state.loadedIn = true;
              updateUI();
            };
            itemWrap.appendChild(b);
          });
        }
      }
    }
    // Explicit custom sizes take precedence over item/preset without fixing the buyer's space.
    sharedItem = sharedLinks.parseItem(params);
    if (sharedItem) {
      state.itemId = null;
      state.itemName = 'Custom Item';
      state.itemKind = 'box';
      state.obj = { w: sharedItem.obj.w, d: sharedItem.obj.d, h: sharedItem.obj.h };
    }
  }

  function applyConfigFromDataset(el) {
    if (!el || !el.dataset) return;
    var ds = el.dataset;

    if (ds.utmMedium) state.utmMedium = ds.utmMedium;

    if (ds.defaultMode === 'door' || ds.defaultMode === 'boot') {
      state.mode = ds.defaultMode;
    }

    if (ds.defaultCar && CARS.some(function (c) { return c.id === ds.defaultCar; })) {
      state.carId = ds.defaultCar;
    }

    if (ds.defaultSeats === 'up' || ds.defaultSeats === 'false') {
      state.seatsDown = false;
    } else if (ds.defaultSeats === 'down' || ds.defaultSeats === 'true') {
      state.seatsDown = true;
    }

    var preset = ds.defaultPreset ? findItemPreset(ds.defaultPreset) : null;
    if (preset) {
      state.itemId = preset.id;
      state.itemName = preset.name;
      state.itemKind = preset.kind;
      state.obj = { w: preset.w, d: preset.d, h: preset.h };
      ensureActiveItem(preset);
    }

    var dw = parseFloat(ds.defaultW);
    var dd = parseFloat(ds.defaultD);
    var dh = parseFloat(ds.defaultH);
    var hasCustomDims = (isFinite(dw) && dw > 0) || (isFinite(dd) && dd > 0) || (isFinite(dh) && dh > 0);
    if (hasCustomDims || ds.defaultName) {
      if (isFinite(dw) && dw > 0) state.obj.w = dw;
      if (isFinite(dd) && dd > 0) state.obj.d = dd;
      if (isFinite(dh) && dh > 0) state.obj.h = dh;
      if (ds.defaultName) state.itemName = ds.defaultName;

      var matched = preset &&
        preset.w === state.obj.w &&
        preset.d === state.obj.d &&
        preset.h === state.obj.h &&
        (!ds.defaultName || preset.name === ds.defaultName);

      if (!matched) {
        var customId = ds.defaultPreset || 'page_item';
        var customItem = {
          id: customId,
          name: state.itemName || 'Custom Item',
          dimsLabel: Math.round(state.obj.w) + '×' + Math.round(state.obj.d) + '×' + Math.round(state.obj.h) + ' cm',
          w: state.obj.w,
          d: state.obj.d,
          h: state.obj.h,
          kind: preset ? preset.kind : 'box'
        };
        state.itemId = customItem.id;
        state.itemKind = customItem.kind;
        activeItems = [customItem].concat(ITEMS.filter(function (it) { return it.id !== customId; }).slice(0, 5));
      }
    }
  }

  function mountSimulator(mountEl) {
    if (!mountEl || document.getElementById('boot3d-canvas')) return;
    mountEl.innerHTML =
      '<div class="sim-topbar">' +
        '<div class="sim-topbar-left">' +
          '<div class="sim-mode-tabs" role="tablist" aria-label="3D Simulator Mode">' +
            '<button type="button" class="sim-mode-tab" role="tab" data-sim-mode="boot" aria-selected="true">Car Boot 3D</button>' +
            '<button type="button" class="sim-mode-tab" role="tab" data-sim-mode="door" aria-selected="false">Doorway 3D</button>' +
          '</div>' +
        '</div>' +
        '<div class="unit-toggle" role="group" aria-label="Simulator units">' +
          '<button type="button" id="sim-u-cm" aria-pressed="true">cm</button>' +
          '<button type="button" id="sim-u-in" aria-pressed="false">in</button>' +
        '</div>' +
      '</div>' +
      '<div class="sim-layout">' +
        '<div class="sim-viewport-col">' +
          '<div class="sim-stage">' +
            '<canvas id="boot3d-canvas" aria-label="Interactive 3D car boot and doorway fit simulator"></canvas>' +
            '<div class="sim-hud-top">' +
              '<div class="sim-hud-pill" id="sim-hud-space">Loading 3D boot…</div>' +
              '<div class="sim-cam-group" role="group" aria-label="Camera angles">' +
                '<button type="button" class="sim-cam-btn" data-cam-view="iso">3/4</button>' +
                '<button type="button" class="sim-cam-btn" data-cam-view="rear">Rear</button>' +
                '<button type="button" class="sim-cam-btn" data-cam-view="side">Side</button>' +
                '<button type="button" class="sim-cam-btn" data-cam-view="top">Top</button>' +
              '</div>' +
            '</div>' +
            '<div class="sim-hud-bottom">' +
              '<span class="sim-drag-hint">Drag 360° · Scroll to zoom</span>' +
              '<div class="sim-stage-actions">' +
                '<button type="button" class="sim-stage-btn" id="sim-toggle-gate">Close Tailgate</button>' +
                '<button type="button" class="sim-stage-btn" id="sim-toggle-slide">Pull Out</button>' +
                '<button type="button" class="sim-stage-btn" id="sim-rotate-box">Rotate 90°</button>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="sim-verdict sim-verdict--ok" id="sim-verdict" aria-live="polite">' +
            '<div class="sim-verdict-row">' +
              '<div>' +
                '<p class="sim-v-title" id="sim-v-title">Checking 3D fit…</p>' +
                '<p class="sim-v-detail" id="sim-v-detail"></p>' +
              '</div>' +
              '<button type="button" class="sim-fold-fix" id="sim-fold-fix">Fold Rear Seats ↓</button>' +
            '</div>' +
            '<p class="sim-v-tip" id="sim-v-tip"></p>' +
          '</div>' +
          '<div class="sim-cta-row">' +
            '<button type="button" class="sim-btn sim-btn--secondary" id="sim-png-btn">Share Verdict Card (PNG)</button>' +
            '<a class="sim-btn sim-btn--primary" id="sim-play-cta" href="https://play.google.com/store/apps/details?id=' + PKG + '&amp;referrer=utm_source%3Dweb_sim3d" data-ios="Measure your boot in iPhone AR (free)">Measure your boot in Android AR (free)</a>' +
          '</div>' +
          '<p class="sim-store-alt" id="sim-ios-alt" hidden><a id="sim-ios-cta" href="' + APP_STORE + '">Measure your boot in iPhone AR (free)</a></p>' +
        '</div>' +
        '<div class="sim-controls-col">' +
          '<div class="sim-group" id="sim-boot-controls">' +
            '<p class="sim-label"><span>1. Vehicle</span><span>Rear Seats</span></p>' +
            '<select id="sim-car-select" class="sim-select" aria-label="Choose car model"></select>' +
            '<div class="sim-pills" id="sim-car-quick" aria-label="Quick car presets"></div>' +
            '<div class="sim-seat-toggle" role="group" aria-label="Rear seat position">' +
              '<button type="button" class="sim-seat-btn" id="sim-seats-up" aria-pressed="false">Seats Up</button>' +
              '<button type="button" class="sim-seat-btn" id="sim-seats-down" aria-pressed="true">Seats Down</button>' +
            '</div>' +
            '<div class="sim-spec-strip" id="sim-car-spec"></div>' +
          '</div>' +
          '<div class="sim-group" id="sim-door-controls" style="display:none;">' +
            '<p class="sim-label"><span>1. Doorway Opening</span></p>' +
            '<div class="sim-pills" id="sim-door-presets"></div>' +
            '<div class="sim-sliders">' +
              '<div class="sim-slider-row">' +
                '<div class="sim-slider-head"><span>Door Width</span><span class="sim-slider-val" id="sim-val-dw">80cm</span></div>' +
                '<input type="range" class="sim-range" id="sim-sl-dw" min="55" max="180" value="80" aria-label="Door width in cm">' +
              '</div>' +
              '<div class="sim-slider-row">' +
                '<div class="sim-slider-head"><span>Door Height</span><span class="sim-slider-val" id="sim-val-dh">200cm</span></div>' +
                '<input type="range" class="sim-range" id="sim-sl-dh" min="170" max="245" value="200" aria-label="Door height in cm">' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="sim-group">' +
            '<p class="sim-label"><span>2. Cargo Item Presets</span><span>1-Click</span></p>' +
            '<div class="sim-item-grid" id="sim-item-presets"></div>' +
            '<div class="sim-sliders">' +
              '<div class="sim-slider-row">' +
                '<div class="sim-slider-head"><span>Length / Width</span><span class="sim-slider-val" id="sim-val-w">158cm</span></div>' +
                '<input type="range" class="sim-range" id="sim-sl-w" min="20" max="260" value="158" aria-label="Item width in cm">' +
              '</div>' +
              '<div class="sim-slider-row">' +
                '<div class="sim-slider-head"><span>Depth / Thickness</span><span class="sim-slider-val" id="sim-val-d">19cm</span></div>' +
                '<input type="range" class="sim-range" id="sim-sl-d" min="8" max="160" value="19" aria-label="Item depth in cm">' +
              '</div>' +
              '<div class="sim-slider-row">' +
                '<div class="sim-slider-head"><span>Height</span><span class="sim-slider-val" id="sim-val-h">96cm</span></div>' +
                '<input type="range" class="sim-range" id="sim-sl-h" min="10" max="220" value="96" aria-label="Item height in cm">' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

  function init() {
    var mountEl = document.getElementById('boot3d-mount') || document.querySelector('[data-boot3d-mount]');
    canvas = document.getElementById('boot3d-canvas');
    var cfgEl = mountEl || (canvas && canvas.closest ? canvas.closest('.sim-shell') : null) || canvas;

    if (!canvas && mountEl) {
      applyConfigFromDataset(cfgEl);
      mountSimulator(mountEl);
      canvas = document.getElementById('boot3d-canvas');
    } else if (canvas) {
      applyConfigFromDataset(cfgEl);
    }

    if (!canvas) return;
    var visibility = new IntersectionObserver(function (entries) {
      sceneVisible = entries[0].isIntersecting;
      if (sceneVisible) requestScene();
    });
    visibility.observe(canvas);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) requestScene(); });
    ctx = canvas.getContext('2d');
    if (!ctx) return;

    readSceneTheme();
    populateControls();
    updateUI();

    // Start with immediate crisp dimensions (no initial jump)
    var car = getCar();
    anim.dist = anim.targetDist;
    anim.seatFold = state.seatsDown ? 1 : 0;
    anim.curL = state.seatsDown ? car.lDown : car.lUp;
    anim.curW = car.w;
    anim.curH = car.h;
    anim.curOW = car.ow;
    anim.curOH = car.oh;
    if (state.verdict) {
      anim.curBoxX = state.verdict.across;
      anim.curBoxY = state.verdict.up;
      anim.curBoxZ = state.verdict.along;
      anim.curBoxAngle = state.verdict.diagonal ? state.verdict.diagDeg : 0;
    }

    resizeCanvas();
    drawSceneNow();
    initPointerControls();
    var stage = canvas.parentElement;
    var cameraGroup = stage.querySelector('.sim-cam-group');
    var bottom = stage.querySelector('.sim-hud-bottom');
    var actions = stage.querySelector('.sim-stage-actions');
    if (bottom && cameraGroup && actions) {
      bottom.prepend(cameraGroup);
      var popover = document.createElement('details');
      popover.className = 'sim-actions-popover';
      var trigger = document.createElement('summary');
      trigger.textContent = 'Cargo';
      popover.appendChild(trigger);
      popover.appendChild(actions);
      bottom.appendChild(popover);
      document.addEventListener('click', function (event) {
        if (!popover.contains(event.target)) popover.open = false;
      });
      document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && popover.open) { popover.open = false; trigger.focus(); }
      });
    }
    canvas.closest('.sim-shell').addEventListener('click', requestScene);
    new MutationObserver(function () { readSceneTheme(); drawSceneNow(); requestScene(); })
      .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    motionPreference.addEventListener('change', requestScene);

    window.WillItFitSim = {
      setItem: function (opts) {
        if (!opts) return;
        sharedItem = null;
        if (isFinite(opts.w) && opts.w > 0) state.obj.w = opts.w;
        if (isFinite(opts.d) && opts.d > 0) state.obj.d = opts.d;
        if (isFinite(opts.h) && opts.h > 0) state.obj.h = opts.h;
        if (opts.name) state.itemName = opts.name;
        state.itemId = opts.id || null;
        state.itemKind = findItemPreset(opts.id)?.kind || 'box';
        state.uprightOnly = opts.uprightOnly === true;
        state.manualCarryId = null;
        state.loadedIn = true;
        updateUI();
      },
      setCar: function (carId) {
        if (!carId || !CARS.some(function (c) { return c.id === carId; })) return;
        state.mode = 'boot';
        state.carId = carId;
        var sel = document.getElementById('sim-car-select');
        if (sel) sel.value = carId;
        document.querySelectorAll('[data-quick-car]').forEach(function (b) {
          b.setAttribute('aria-pressed', String(b.dataset.quickCar === carId));
        });
        state.manualCarryId = null;
        state.tailgateOpen = true;
        updateUI();
      },
      setSeatsDown: function (down) {
        state.seatsDown = !!down;
        state.manualCarryId = null;
        updateUI();
      }
    };

    window.addEventListener('resize', resizeCanvas);
    if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
      new ResizeObserver(resizeCanvas).observe(canvas.parentElement);
    }
    requestScene();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
