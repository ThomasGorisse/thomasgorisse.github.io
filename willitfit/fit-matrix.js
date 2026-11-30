/* Shared interactive matrix engine for Will It Fit pSEO guides.
   Pure client-side computation; zero network calls. */
(function () {
  'use strict';

  var CM_PER_IN = 2.54;
  var CARS = [
    { id: 'clio',   name: 'Renault Clio / Subcompact',  ow: 96,  oh: 67, lUp: 72,  lDown: 142, w: 98,  h: 70 },
    { id: 'golf',   name: 'VW Golf / Compact Hatch',    ow: 102, oh: 71, lUp: 80,  lDown: 158, w: 100, h: 74 },
    { id: 'civic',  name: 'Honda Civic Hatchback',      ow: 104, oh: 69, lUp: 85,  lDown: 165, w: 102, h: 72 },
    { id: 'p3008',  name: 'Peugeot 3008 / Compact SUV', ow: 106, oh: 76, lUp: 91,  lDown: 172, w: 105, h: 80 },
    { id: 'tiguan', name: 'VW Tiguan',                  ow: 108, oh: 78, lUp: 94,  lDown: 176, w: 105, h: 82 },
    { id: 'x3',     name: 'BMW X3 / Mid SUV',           ow: 110, oh: 77, lUp: 95,  lDown: 178, w: 109, h: 80 },
    { id: 'rav4',   name: 'Toyota RAV4',                ow: 110, oh: 79, lUp: 102, lDown: 180, w: 108, h: 84 },
    { id: 'crv',    name: 'Honda CR-V',                 ow: 112, oh: 82, lUp: 98,  lDown: 184, w: 107, h: 86 },
    { id: 'modely', name: 'Tesla Model Y',              ow: 109, oh: 74, lUp: 108, lDown: 192, w: 105, h: 78 },
    { id: 'kangoo', name: 'Compact Van / Kangoo',       ow: 118, oh: 112, lUp: 103, lDown: 188, w: 119, h: 115 }
  ];

  var CAR_DETAILS = {
    modely: { name: 'Tesla Model Y',        ow: 109, oh: 74, lUp: 108, lDown: 192, w: 105, h: 78 },
    golf:   { name: 'VW Golf',              ow: 102, oh: 71, lUp: 80,  lDown: 158, w: 100, h: 74 },
    rav4:   { name: 'Toyota RAV4',          ow: 110, oh: 79, lUp: 102, lDown: 180, w: 108, h: 84 },
    crv:    { name: 'Honda CR-V',           ow: 112, oh: 82, lUp: 98,  lDown: 184, w: 107, h: 86 },
    p3008:  { name: 'Peugeot 3008',         ow: 106, oh: 76, lUp: 91,  lDown: 172, w: 105, h: 80 },
    clio:   { name: 'Renault Clio',         ow: 96,  oh: 67, lUp: 72,  lDown: 142, w: 98,  h: 70 },
    duster: { name: 'Dacia Duster',         ow: 103, oh: 76, lUp: 86,  lDown: 165, w: 100, h: 80 },
    tiguan: { name: 'VW Tiguan',            ow: 108, oh: 78, lUp: 94,  lDown: 176, w: 105, h: 82 },
    model3: { name: 'Tesla Model 3',        ow: 96,  oh: 48, lUp: 105, lDown: 182, w: 100, h: 52 }
  };

  var CAR_CHECK_ITEMS = [
    { id: 'tv55',     label: '55″ TV Box',            w: 138, d: 17, h: 84,  preset: 'tv55',     uprightRecommended: false },
    { id: 'tv65',     label: '65″ TV Box',            w: 158, d: 19, h: 96,  preset: 'tv65',     uprightRecommended: false },
    { id: 'tv75',     label: '75″ TV Box',            w: 184, d: 21, h: 112, preset: 'tv75',     uprightRecommended: false },
    { id: 'billy',    label: 'IKEA BILLY (80×202)',   w: 206, d: 30, h: 13,  preset: 'billy',    uprightRecommended: false },
    { id: 'kallax',   label: 'IKEA KALLAX 4×4',       w: 150, d: 41, h: 28,  preset: 'kallax',   uprightRecommended: false },
    { id: 'pax201',   label: 'IKEA PAX 201 cm',       w: 207, d: 61, h: 9,   preset: 'pax201',   uprightRecommended: false },
    { id: 'washer',   label: 'Washing Machine',       w: 60,  d: 60, h: 85,  preset: 'washer',   uprightRecommended: true },
    { id: 'fridge',   label: 'EU Fridge (185 cm)',    w: 60,  d: 65, h: 185, preset: 'fridge',   uprightRecommended: true },
    { id: 'sofa2',    label: '2-Seat Sofa',           w: 170, d: 90, h: 85,  preset: 'sofa2',    uprightRecommended: false },
    { id: 'stroller', label: 'Folded Stroller',       w: 85,  d: 58, h: 35,  preset: 'stroller', uprightRecommended: false }
  ];

  var CARRIES = [
    { id: 'UPRIGHT',              label: 'Upright',         upright: true,  across: 'w', up: 'h', along: 'd' },
    { id: 'UPRIGHT_SIDEWAYS',     label: 'Upright turned',  upright: true,  across: 'd', up: 'h', along: 'w' },
    { id: 'ON_ITS_SIDE',          label: 'On its side',     upright: false, across: 'h', up: 'w', along: 'd' },
    { id: 'ON_ITS_SIDE_SIDEWAYS', label: 'On side, length', upright: false, across: 'd', up: 'w', along: 'h' },
    { id: 'ON_ITS_BACK',          label: 'Flat on back',    upright: false, across: 'w', up: 'd', along: 'h' },
    { id: 'ON_ITS_BACK_SIDEWAYS', label: 'Flat, lengthwise',upright: false, across: 'h', up: 'd', along: 'w' }
  ];

  function fmtDims(w, d, h, unit) {
    if (unit === 'in') {
      return Math.round(w / CM_PER_IN) + ' × ' + Math.round(d / CM_PER_IN) + ' × ' + Math.round(h / CM_PER_IN) + ' in';
    }
    return Math.round(w) + ' × ' + Math.round(d) + ' × ' + Math.round(h) + ' cm';
  }

  function fmtMargin(cm, unit) {
    var val = Math.abs(unit === 'in' ? cm / CM_PER_IN : cm);
    var r = val === 0 ? 0 : Math.max(0.1, Math.round(val * 10) / 10);
    return r + ' ' + unit;
  }

  function checkBoxInCar(item, car, seatsDown, allowFlat, allowFrontSeatSlide) {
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
        if (!bestOk || minMargin > bestOk.margin) {
          bestOk = { status: minMargin < 3 ? 'tight' : 'ok', margin: minMargin, carry: c.label, note: '' };
        }
      } else {
        // Check diagonal floor clearance if width/height clear
        if (Math.min(gOH, gH, gOW) >= 0) {
          for (var deg = 4; deg <= 40; deg += 2) {
            var rad = deg * Math.PI / 180;
            var pw = across * Math.cos(rad) + along * Math.sin(rad);
            var pl = across * Math.sin(rad) + along * Math.cos(rad);
            var dm = Math.min(car.w - pw, activeL - pl, car.ow - across, car.oh - up, car.h - up);
            if (dm >= 0) {
              if (!bestTight || dm > bestTight.margin) {
                bestTight = { status: 'tight', margin: dm, carry: c.label + ' (angled ' + deg + '°)', note: 'Angled load' };
              }
              break;
            }
          }
        }
        // Check front-seat-forward recovery (up to 16 cm in hatchbacks/SUVs when seats are down)
        if (allowFrontSeatSlide && seatsDown && Math.min(gOW, gOH, gW, gH) >= 0 && gL >= -16) {
          if (!bestTight) {
            bestTight = { status: 'tight', margin: gL, carry: c.label, note: 'Slide front seats forward' };
          }
        }
        if (!bestFail || minMargin > bestFail.margin) {
          var limit = gL < Math.min(gOW, gOH, gW, gH) ? 'too long' : (Math.min(gOH, gH) < Math.min(gOW, gW) ? 'too tall' : 'too wide');
          bestFail = { status: 'no', margin: minMargin, carry: c.label, note: limit };
        }
      }
    });

    return bestOk || bestTight || bestFail;
  }

  function pillHtml(verdict, unit) {
    if (verdict.status === 'ok') {
      return '<span class="pill pill--ok">Fits · ' + verdict.carry + ' (+' + fmtMargin(verdict.margin, unit) + ')</span>';
    }
    if (verdict.status === 'tight') {
      var extra = verdict.note ? verdict.note : (verdict.carry + ' · +' + fmtMargin(verdict.margin, unit));
      return '<span class="pill pill--warn">Tight · ' + extra + '</span>';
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
              window.WillItFitSim.setItem({ w: dims.w, d: dims.d, h: dims.h, name: selected.label, id: selected.preset || selected.id });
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
      if (dimEl) {
        dimEl.textContent = selected.label + ': ' + fmtDims(activeDims.w, activeDims.d, activeDims.h, unit) + (selected.note ? ' — ' + selected.note : '');
      }

      if (rowsEl) {
        rowsEl.innerHTML = CARS.map(function (car) {
          var v = checkBoxInCar(activeDims, car, seatsDown, allowFlat, cfg.allowFrontSeatSlide !== false);
          var cargoL = seatsDown ? car.lDown : car.lUp;
          var simBtn = '<button type="button" class="load-3d-btn" data-load-car="' + car.id + '">3D check</button>';
          return '<tr><td><strong>' + car.name + '</strong></td><td>' + fmtDims(cargoL, car.w, car.h, unit) + '</td><td>' + pillHtml(v, unit) + '</td><td>' + simBtn + '</td></tr>';
        }).join('');

        rowsEl.querySelectorAll('[data-load-car]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            if (window.WillItFitSim) {
              var dims = selected[mode] || selected;
              window.WillItFitSim.setItem({ w: dims.w, d: dims.d, h: dims.h, name: selected.label, id: selected.preset || selected.id });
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
          window.WillItFitSim.setItem({ w: dims.w, d: dims.d, h: dims.h, name: selected.label, id: selected.preset || selected.id });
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
        dimEl.textContent = car.name + ' (' + (seatsDown ? 'rear seats folded' : 'rear seats up') + '): ' +
          fmtDims(cargoL, car.w, car.h, unit) + ' · tailgate opening ' +
          (unit === 'in' ? Math.round(car.ow / CM_PER_IN) + ' × ' + Math.round(car.oh / CM_PER_IN) + ' in' : car.ow + ' × ' + car.oh + ' cm');
      }

      if (rowsEl) {
        rowsEl.innerHTML = CAR_CHECK_ITEMS.map(function (item) {
          var v = checkBoxInCar(item, car, seatsDown, true, true);
          return '<tr><td><strong>' + item.label + '</strong></td><td>' + fmtDims(item.w, item.d, item.h, unit) + '</td><td>' + pillHtml(v, unit) + '</td><td><button type="button" class="load-3d-btn" data-load-item="' + item.id + '">Load in 3D</button></td></tr>';
        }).join('');

        rowsEl.querySelectorAll('[data-load-item]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            var item = CAR_CHECK_ITEMS.find(function (x) { return x.id === btn.dataset.loadItem; });
            if (item && window.WillItFitSim) {
              window.WillItFitSim.setCar(carId);
              window.WillItFitSim.setSeatsDown(seatsDown);
              window.WillItFitSim.setItem({ w: item.w, d: item.d, h: item.h, name: item.label, id: item.preset });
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

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
