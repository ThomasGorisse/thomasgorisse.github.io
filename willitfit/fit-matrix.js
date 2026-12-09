/* Shared interactive matrix engine for Will It Fit pSEO guides.
   Pure client-side computation; zero network calls.
   Reference dimensions are sourced from RiDC (ridc.org.uk) & ADAC compilations. */
(function (rootScope) {
  'use strict';

  var CM_PER_IN = 2.54;

  // 10 reference vehicles used in item-in-car comparison tables.
  // Aligned with the Will It Fit app catalog (RiDC measured trims).
  // ow: tailgate opening width, oh: vertical opening height,
  // lUp: floor length seats up, lDown: floor length seats folded,
  // w: narrowest floor width (between wheel arches), h: conservative clear height (= oh).
  var CARS = [
    { id: 'clio',   name: 'Renault Clio (2020 TCe)',         source: 'RiDC', ow: 101.2, oh: 74,    lUp: 64.5,  lDown: 129.5, w: 97.4,  h: 74 },
    { id: 'golf',   name: 'VW Golf (2020 1.5 eTSI)',         source: 'RiDC', ow: 103.5, oh: 77.5,  lUp: 75.5,  lDown: 145,   w: 101,   h: 77.5 },
    { id: 'civic',  name: 'Honda Civic (2022 Hybrid)',       source: 'RiDC', ow: 95.6,  oh: 74.6,  lUp: 92,    lDown: 180,   w: 87,    h: 74.6 },
    { id: 'p3008',  name: 'Peugeot 3008 (2021 1.5)',         source: 'RiDC', ow: 105,   oh: 82.8,  lUp: 92.5,  lDown: 168,   w: 105,   h: 82.8 },
    { id: 'tiguan', name: 'VW Tiguan (2021 2.0 TDI)',        source: 'RiDC', ow: 115,   oh: 82.8,  lUp: 90.5,  lDown: 169,   w: 100.5, h: 82.8 },
    { id: 'x3',     name: 'BMW X3 (2022 xDrive)',            source: 'RiDC', ow: 112,   oh: 78.7,  lUp: 95.2,  lDown: 177.5, w: 109.6, h: 78.7 },
    { id: 'rav4',   name: 'Toyota RAV4 (2019)',              source: 'RiDC', ow: 104,   oh: 86.5,  lUp: 101,   lDown: 180.5, w: 100,   h: 86.5 },
    { id: 'crv',    name: 'Honda CR-V (2024 e:HEV Advance)', source: 'RiDC', ow: 111.3, oh: 83,    lUp: 88,    lDown: 186,   w: 100.5, h: 83 },
    { id: 'modely', name: 'Tesla Model Y (2021 AWD)',        source: 'RiDC', ow: 100.5, oh: 69,    lUp: 111,   lDown: 193.5, w: 95,    h: 69 },
    { id: 'kangoo', name: 'Renault Kangoo (2023 EV45)',      source: 'RiDC', ow: 119.6, oh: 111.1, lUp: 102,   lDown: 176,   w: 119.4, h: 111.1 }
  ];

  // Dedicated car landing page reference specs — aligned 1:1 with the Will It Fit app catalog.
  var CAR_DETAILS = {
    modely: {
      name: 'Tesla Model Y',
      trim: '2021 Maximum Range AWD',
      source: 'RiDC',
      sourceNote: 'Measured on 2021 Tesla Model Y Maximum Range AWD (RiDC): tailgate opening 100.5 × 69 cm, narrowest floor width between wheel arches 95 cm, floor length 111 cm (seats up) to 193.5 cm (seats folded).',
      ow: 100.5, oh: 69, lUp: 111, lDown: 193.5, w: 95, h: 69
    },
    golf: {
      name: 'VW Golf',
      trim: '2020 1.5 eTSI 5dr Hatchback',
      source: 'RiDC',
      sourceNote: 'Measured on 2020 VW Golf 1.5 eTSI 5dr Hatchback (RiDC): tailgate opening 103.5 × 77.5 cm, narrowest wheel-arch width 101 cm, floor length 75.5 cm (seats up) to 145 cm (seats folded).',
      ow: 103.5, oh: 77.5, lUp: 75.5, lDown: 145, w: 101, h: 77.5
    },
    rav4: {
      name: 'Toyota RAV4',
      trim: '2019 5dr SUV',
      source: 'RiDC',
      sourceNote: 'Measured on 2019 Toyota RAV4 5dr (RiDC): tailgate opening 104 × 86.5 cm, narrowest floor width 100 cm, floor length 101 cm (seats up) to 180.5 cm (seats folded).',
      ow: 104, oh: 86.5, lUp: 101, lDown: 180.5, w: 100, h: 86.5
    },
    crv: {
      name: 'Honda CR-V',
      trim: '2024 e:HEV Advance 5dr',
      source: 'RiDC',
      sourceNote: 'Measured on 2024 Honda CR-V e:HEV Advance (RiDC): tailgate opening 111.3 × 83 cm, narrowest wheel-arch width 100.5 cm, floor length 88 cm (seats up) to 186 cm (seats folded).',
      ow: 111.3, oh: 83, lUp: 88, lDown: 186, w: 100.5, h: 83
    },
    p3008: {
      name: 'Peugeot 3008',
      trim: '2021 1.5 5dr SUV',
      source: 'RiDC',
      sourceNote: 'Measured on 2021 Peugeot 3008 1.5 5dr (RiDC): tailgate opening 105 × 82.8 cm, narrowest floor width 105 cm, floor length 92.5 cm (seats up) to 168 cm (seats folded).',
      ow: 105, oh: 82.8, lUp: 92.5, lDown: 168, w: 105, h: 82.8
    },
    clio: {
      name: 'Renault Clio',
      trim: '2020 TCe 5dr Hatchback',
      source: 'RiDC',
      sourceNote: 'Measured on 2020 Renault Clio TCe 5dr (RiDC): tailgate opening 101.2 × 74 cm, narrowest floor width 97.4 cm, floor length 64.5 cm (seats up) to 129.5 cm (seats folded).',
      ow: 101.2, oh: 74, lUp: 64.5, lDown: 129.5, w: 97.4, h: 74
    },
    duster: {
      name: 'Dacia Duster',
      trim: '2024 Hybrid 140 5dr',
      source: 'RiDC',
      sourceNote: 'Measured on 2024 Dacia Duster Hybrid 140 (RiDC): tailgate opening 98.2 × 84.5 cm, narrowest floor width 99.5 cm, floor length 93 cm (seats up) to 162 cm (seats folded).',
      ow: 98.2, oh: 84.5, lUp: 93, lDown: 162, w: 99.5, h: 84.5
    },
    tiguan: {
      name: 'VW Tiguan',
      trim: '2021 2.0 TDI 5dr SUV',
      source: 'RiDC',
      sourceNote: 'Measured on 2021 VW Tiguan 2.0 TDI 5dr (RiDC): tailgate opening 115 × 82.8 cm, narrowest floor width 100.5 cm, floor length 90.5 cm (seats up) to 169 cm (seats folded).',
      ow: 115, oh: 82.8, lUp: 90.5, lDown: 169, w: 100.5, h: 82.8
    },
    model3: {
      name: 'Tesla Model 3',
      trim: '2024 Saloon',
      source: 'RiDC',
      sourceNote: 'Measured on 2024 Tesla Model 3 (RiDC): boot opening 99.5 × 51.5 cm, narrowest floor width 94.5 cm, floor length 106.5 cm (seats up) to 186.5 cm (seats folded).',
      ow: 99.5, oh: 51.5, lUp: 106.5, lDown: 186.5, w: 94.5, h: 51.5
    }
  };

  var CAR_CHECK_ITEMS = [
    { id: 'tv55',     label: '55″ TV Box (typical)',               w: 138, d: 17, h: 84,  preset: 'tv55',     uprightRecommended: false },
    { id: 'tv65',     label: '65″ TV Box (typical)',               w: 158, d: 19, h: 96,  preset: 'tv65',     uprightRecommended: false },
    { id: 'tv75',     label: '75″ TV Box (typical)',               w: 184, d: 21, h: 112, preset: 'tv75',     uprightRecommended: false },
    { id: 'billy',    label: 'IKEA BILLY 80×202 (#002.638.50)',    w: 206, d: 30, h: 13,  preset: 'billy',    uprightRecommended: false },
    {
      id: 'kallax',
      label: 'IKEA KALLAX 4×4 (#302.758.61)',
      w: 151, d: 41, h: 28,
      boxes: [
        { w: 151, d: 41, h: 17 },
        { w: 144, d: 40, h: 11 }
      ],
      preset: 'kallax',
      uprightRecommended: false
    },
    { id: 'pax201',   label: 'IKEA PAX 201 cm (#506.172.41)',      w: 210, d: 61, h: 8,   preset: 'pax201',   uprightRecommended: false },
    { id: 'washer',   label: 'Washing Machine (typical EU 60 cm)', w: 60,  d: 60, h: 85,  preset: 'washer',   uprightRecommended: true },
    { id: 'fridge',   label: 'EU Fridge-Freezer (typical 185 cm)', w: 60,  d: 65, h: 185, preset: 'fridge',   uprightRecommended: true },
    { id: 'sofa2',    label: '2-Seat Sofa (typical assembled)',    w: 170, d: 90, h: 85,  preset: 'sofa2',    uprightRecommended: false },
    { id: 'stroller', label: 'Folded Stroller (typical compact)',  w: 85,  d: 58, h: 35,  preset: 'stroller', uprightRecommended: false }
  ];

  var CARRIES = [
    { id: 'UPRIGHT',              label: 'Upright, across',          upright: true,  across: 'w', up: 'h', along: 'd' },
    { id: 'UPRIGHT_SIDEWAYS',     label: 'Upright, lengthwise',      upright: true,  across: 'd', up: 'h', along: 'w' },
    { id: 'ON_ITS_SIDE',          label: 'On its side',              upright: false, across: 'h', up: 'w', along: 'd' },
    { id: 'ON_ITS_SIDE_SIDEWAYS', label: 'On its side, lengthwise',  upright: false, across: 'd', up: 'w', along: 'h' },
    { id: 'ON_ITS_BACK',          label: 'Flat on its back',         upright: false, across: 'w', up: 'd', along: 'h' },
    { id: 'ON_ITS_BACK_SIDEWAYS', label: 'Flat, lengthwise',         upright: false, across: 'h', up: 'd', along: 'w' }
  ];

  function fmtNumCm(cm) {
    return String(Math.round(cm * 10) / 10);
  }

  function fmtDims(w, d, h, unit) {
    if (unit === 'in') {
      return Math.round(w / CM_PER_IN) + ' × ' + Math.round(d / CM_PER_IN) + ' × ' + Math.round(h / CM_PER_IN) + ' in';
    }
    return fmtNumCm(w) + ' × ' + fmtNumCm(d) + ' × ' + fmtNumCm(h) + ' cm';
  }

  function fmtItemDims(item, unit) {
    if (item && item.boxes && item.boxes.length > 1) {
      var parts = item.boxes.map(function (b) {
        if (unit === 'in') {
          return Math.round(b.w / CM_PER_IN) + '×' + Math.round(b.d / CM_PER_IN) + '×' + Math.round(b.h / CM_PER_IN);
        }
        return fmtNumCm(b.w) + '×' + fmtNumCm(b.d) + '×' + fmtNumCm(b.h);
      });
      return item.boxes.length + ' boxes: ' + parts.join(' + ') + ' ' + (unit === 'in' ? 'in' : 'cm');
    }
    return fmtDims(item.w, item.d, item.h, unit);
  }

  function fmtMargin(cm, unit) {
    var val = Math.abs(unit === 'in' ? cm / CM_PER_IN : cm);
    var r = val === 0 ? 0 : Math.max(0.1, Math.round(val * 10) / 10);
    return r + ' ' + unit;
  }

  function checkSingleBoxInCar(item, car, seatsDown, allowFlat) {
    var activeL = seatsDown ? car.lDown : car.lUp;
    var bestOk = null;
    var bestTight = null;
    var bestFail = null;

    CARRIES.forEach(function (c) {
      if (!allowFlat && !c.upright) return;
      var across = item[c.across];
      var up = item[c.up];
      var along = item[c.along];
      var gOW = car.ow - across;
      var gOH = car.oh - up;
      var gW = car.w - across;
      var gH = car.h - up;
      var gL = activeL - along;
      var minMargin = Math.min(gOW, gOH, gW, gH, gL);

      if (minMargin >= 0) {
        var status = minMargin < 5 ? 'tight' : 'ok';
        var cand = { status: status, margin: minMargin, carry: c.label, note: '' };
        if (status === 'ok') {
          if (!bestOk || minMargin > bestOk.margin) bestOk = cand;
        } else {
          if (!bestTight || minMargin > bestTight.margin) bestTight = cand;
        }
      } else {
        // Pure 2D floor diagonal clearance inside the measured floor rectangle (no unmeasured seat-slide gain)
        if (Math.min(gOH, gH, gOW) >= 0) {
          for (var deg = 4; deg <= 40; deg += 2) {
            var rad = deg * Math.PI / 180;
            var pw = across * Math.cos(rad) + along * Math.sin(rad);
            var pl = across * Math.sin(rad) + along * Math.cos(rad);
            var dm = Math.min(car.w - pw, activeL - pl, car.ow - across, car.oh - up, car.h - up);
            if (dm >= 0) {
              if (!bestTight || dm > bestTight.margin) {
                bestTight = { status: 'tight', margin: dm, carry: c.label + ' (angled ' + deg + '°)', note: 'Angled load (' + deg + '°)' };
              }
              break;
            }
          }
        }
        if (!bestFail || minMargin > bestFail.margin) {
          var limit = gL <= Math.min(gOW, gOH, gW, gH) ? 'too long' : (Math.min(gOH, gH) <= Math.min(gOW, gW) ? 'too tall' : 'too wide');
          bestFail = { status: 'no', margin: minMargin, carry: c.label, note: limit };
        }
      }
    });

    return bestOk || bestTight || bestFail;
  }

  function checkBoxInCar(item, car, seatsDown, allowFlat) {
    if (item && item.boxes && item.boxes.length > 1) {
      var b1 = item.boxes[0];
      var b2 = item.boxes[1];
      var stacked = {
        w: Math.max(b1.w, b2.w),
        d: Math.max(b1.d, b2.d),
        h: b1.h + b2.h
      };
      var sideBySide = {
        w: Math.max(b1.w, b2.w),
        d: b1.d + b2.d,
        h: Math.max(b1.h, b2.h)
      };
      var rStack = checkSingleBoxInCar(stacked, car, seatsDown, allowFlat);
      var rSide = checkSingleBoxInCar(sideBySide, car, seatsDown, allowFlat);
      var best = null;
      if (rStack.status !== 'no' && rSide.status !== 'no') {
        if (rStack.status === 'ok' && rSide.status !== 'ok') best = { res: rStack, pack: '2 boxes stacked' };
        else if (rSide.status === 'ok' && rStack.status !== 'ok') best = { res: rSide, pack: '2 boxes side-by-side' };
        else best = rStack.margin >= rSide.margin ? { res: rStack, pack: '2 boxes stacked' } : { res: rSide, pack: '2 boxes side-by-side' };
      } else if (rStack.status !== 'no') {
        best = { res: rStack, pack: '2 boxes stacked' };
      } else if (rSide.status !== 'no') {
        best = { res: rSide, pack: '2 boxes side-by-side' };
      } else {
        best = { res: rStack.margin >= rSide.margin ? rStack : rSide, pack: '2 boxes' };
      }
      var out = {
        status: best.res.status,
        margin: best.res.margin,
        carry: best.res.carry,
        packedDimensions: best.res === rStack ? stacked : sideBySide,
        note: best.res.status === 'no' ? best.res.note : (best.res.note ? best.pack + ' · ' + best.res.note : best.pack + ' · ' + best.res.carry)
      };
      return out;
    }
    return checkSingleBoxInCar(item, car, seatsDown, allowFlat);
  }

  function pillHtml(verdict, unit) {
    if (verdict.status === 'ok') {
      var okDetail = verdict.note || verdict.carry;
      return '<span class="pill pill--ok">Likely fits · ' + okDetail + ' (+' + fmtMargin(verdict.margin, unit) + ')</span>';
    }
    if (verdict.status === 'tight') {
      var extra = verdict.note ? verdict.note : (verdict.carry + ' · +' + fmtMargin(verdict.margin, unit));
      return '<span class="pill pill--warn">Tight, measure first · ' + extra + '</span>';
    }
    return '<span class="pill pill--no">Won\'t fit (' + fmtMargin(verdict.margin, unit) + ' ' + verdict.note + ')</span>';
  }

  function initItemInCar(root) {
    var cfg = window.WillItFitMatrixConfig;
    if (!cfg) {
      var configEl = document.getElementById('matrix-config');
      if (!configEl) return;
      cfg = JSON.parse(configEl.textContent);
    }
    var variants = cfg.variants || [];
    var selected = variants[0];
    var mode = cfg.defaultMode || 'flat'; // 'upright' | 'flat' | 'seatsUp' | 'seatsDown'
    var unit = /^en-US$/i.test(navigator.language || '') ? 'in' : 'cm';

    var chipsEl = root.querySelector('[data-variants]');
    var dimEl = root.querySelector('[data-dim-readout]');
    var rowsEl = root.querySelector('[data-matrix-rows]');
    var modeBtns = root.querySelectorAll('[data-mode-opt]');
    var unitBtns = root.querySelectorAll('[data-unit-opt]');

    function render() {
      if (chipsEl) {
        chipsEl.innerHTML = variants.map(function (v) {
          return '<button type="button" class="chip" data-variant="' + v.id + '" aria-pressed="' + String(v.id === selected.id) + '">' + v.label + '</button>';
        }).join('');
        chipsEl.querySelectorAll('[data-variant]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            selected = variants.find(function (v) { return v.id === btn.dataset.variant; }) || variants[0];
            if (window.WillItFitSim) {
              var dims = selected[mode] || selected;
              window.WillItFitSim.setItem({ w: dims.w, d: dims.d, h: dims.h, name: selected.label, id: selected.preset || selected.id, uprightOnly: mode === 'upright' });
            }
            render();
          });
        });
      }

      modeBtns.forEach(function (btn) {
        btn.setAttribute('aria-pressed', String(btn.dataset.modeOpt === mode));
      });
      unitBtns.forEach(function (btn) {
        btn.setAttribute('aria-pressed', String(btn.dataset.unitOpt === unit));
      });

      var activeDims = selected[mode] || selected;
      var seatsDown = mode !== 'seatsUp';
      var allowFlat = mode !== 'upright';
      var carColEl = root.querySelector('[data-car-col]');
      if (carColEl) {
        carColEl.textContent = seatsDown ? 'Car (rear seats folded)' : 'Car (rear seats up)';
      }
      if (dimEl) {
        dimEl.textContent = selected.label + ': ' + fmtItemDims(activeDims, unit) + (selected.note ? ' — ' + selected.note : '');
      }

      if (rowsEl) {
        rowsEl.innerHTML = CARS.map(function (car) {
          var v = checkBoxInCar(activeDims, car, seatsDown, allowFlat);
          var cargoL = seatsDown ? car.lDown : car.lUp;
          var simBtn = '<button type="button" class="load-3d-btn" data-load-car="' + car.id + '">3D check</button>';
          return '<tr><td><strong>' + car.name + '</strong></td><td>' + fmtDims(cargoL, car.w, car.h, unit) + '</td><td>' + pillHtml(v, unit) + '</td><td>' + simBtn + '</td></tr>';
        }).join('');

        rowsEl.querySelectorAll('[data-load-car]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            if (window.WillItFitSim) {
              var car = CARS.find(function (entry) { return entry.id === btn.dataset.loadCar; });
              var dims = checkBoxInCar(activeDims, car, seatsDown, allowFlat).packedDimensions || activeDims;
              window.WillItFitSim.setItem({ w: dims.w, d: dims.d, h: dims.h, name: selected.label, id: selected.preset || selected.id, uprightOnly: mode === 'upright' });
              window.WillItFitSim.setSeatsDown(seatsDown);
              window.WillItFitSim.setCar(btn.dataset.loadCar);
              var simEl = document.getElementById('boot3d-mount');
              if (simEl && simEl.scrollIntoView) simEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
          });
        });
      }
    }

    modeBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        mode = btn.dataset.modeOpt;
        if (window.WillItFitSim) {
          var dims = selected[mode] || selected;
          window.WillItFitSim.setItem({ w: dims.w, d: dims.d, h: dims.h, name: selected.label, id: selected.preset || selected.id, uprightOnly: mode === 'upright' });
          if (mode === 'seatsUp' || mode === 'seatsDown') {
            window.WillItFitSim.setSeatsDown(mode === 'seatsDown');
          }
        }
        render();
      });
    });

    unitBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        unit = btn.dataset.unitOpt;
        render();
      });
    });

    render();
  }

  function initCarFit(root) {
    var carId = root.dataset.carId;
    var car = CAR_DETAILS[carId];
    if (!car) return;
    var seatsDown = root.dataset.defaultSeats !== 'up';
    var unit = /^en-US$/i.test(navigator.language || '') ? 'in' : 'cm';

    var dimEl = root.querySelector('[data-dim-readout]');
    var rowsEl = root.querySelector('[data-matrix-rows]');
    var seatBtns = root.querySelectorAll('[data-seats-opt]');
    var unitBtns = root.querySelectorAll('[data-unit-opt]');

    function render() {
      seatBtns.forEach(function (btn) {
        btn.setAttribute('aria-pressed', String((btn.dataset.seatsOpt === 'down') === seatsDown));
      });
      unitBtns.forEach(function (btn) {
        btn.setAttribute('aria-pressed', String(btn.dataset.unitOpt === unit));
      });

      var cargoL = seatsDown ? car.lDown : car.lUp;
      if (dimEl) {
        var openWord = carId === 'model3' ? 'boot opening ' : 'tailgate opening ';
        dimEl.textContent = car.name + ' · ' + car.trim + ' (' + (seatsDown ? 'rear seats folded' : 'rear seats up') + '): ' +
          fmtDims(cargoL, car.w, car.h, unit) + ' · ' + openWord +
          (unit === 'in' ? Math.round(car.ow / CM_PER_IN) + ' × ' + Math.round(car.oh / CM_PER_IN) + ' in' : fmtNumCm(car.ow) + ' × ' + fmtNumCm(car.oh) + ' cm') +
          ' [' + car.source + ']';
      }

      if (rowsEl) {
        rowsEl.innerHTML = CAR_CHECK_ITEMS.map(function (item) {
          var v = checkBoxInCar(item, car, seatsDown, true);
          return '<tr><td><strong>' + item.label + '</strong></td><td>' + fmtItemDims(item, unit) + '</td><td>' + pillHtml(v, unit) + '</td><td><button type="button" class="load-3d-btn" data-load-item="' + item.id + '">Load in 3D</button></td></tr>';
        }).join('');

        rowsEl.querySelectorAll('[data-load-item]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            var item = CAR_CHECK_ITEMS.find(function (x) { return x.id === btn.dataset.loadItem; });
            if (item && window.WillItFitSim) {
              window.WillItFitSim.setCar(carId);
              window.WillItFitSim.setSeatsDown(seatsDown);
              var dims = checkBoxInCar(item, car, seatsDown, true).packedDimensions || item;
              window.WillItFitSim.setItem({ w: dims.w, d: dims.d, h: dims.h, name: item.label, id: item.preset });
              var simEl = document.getElementById('boot3d-mount');
              if (simEl && simEl.scrollIntoView) simEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
          });
        });
      }
    }

    seatBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        seatsDown = btn.dataset.seatsOpt === 'down';
        if (window.WillItFitSim) window.WillItFitSim.setSeatsDown(seatsDown);
        render();
      });
    });

    unitBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        unit = btn.dataset.unitOpt;
        render();
      });
    });

    render();
  }

  function init() {
    var root = document.querySelector('[data-matrix]');
    if (!root) return;
    if (root.dataset.matrix === 'item-in-car') initItemInCar(root);
    else if (root.dataset.matrix === 'car-fit') initCarFit(root);
  }

  var api = {
    CARS: CARS,
    CAR_DETAILS: CAR_DETAILS,
    CAR_CHECK_ITEMS: CAR_CHECK_ITEMS,
    CARRIES: CARRIES,
    fmtDims: fmtDims,
    fmtItemDims: fmtItemDims,
    fmtMargin: fmtMargin,
    checkBoxInCar: checkBoxInCar,
    pillHtml: pillHtml
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    rootScope.WillItFitMatrix = api;
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
  }
})(typeof window !== 'undefined' ? window : globalThis);
