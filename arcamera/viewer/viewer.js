(function () {
  'use strict';
  var canvas = document.getElementById('viewer');
  var status = document.getElementById('status');
  var params = new URLSearchParams(location.search);
  var MODELS = {
    dragon: { url: 'https://sceneview.github.io/web-demo/models/animated_dragon.glb', scale: 0.58 },
    rover: { url: 'https://sceneview.github.io/web-demo/models/perseverance_rover.glb', scale: 0.80 },
    mavic: { url: 'https://sceneview.github.io/web-demo/models/dji_mavic_3_v2.glb', scale: 0.80 },
    vespa: { url: 'https://sceneview.github.io/web-demo/models/vespa_et3.glb', scale: 0.80 },
    canon: { url: 'https://sceneview.github.io/web-demo/models/canon_eos_rp_v2.glb', scale: 0.80 }
  };
  var ENVS = {
    neutral: 'https://sceneview.github.io/environments/neutral_ibl.ktx',
    studio: 'https://sceneview.github.io/environments/studio_showroom_dark_ibl.ktx',
    circuit: 'https://sceneview.github.io/environments/circuit_ibl.ktx',
    daylight: 'https://sceneview.github.io/environments/studio_showroom_light_ibl.ktx'
  };

  var modelKey = params.get('model') || 'dragon';
  var entry = MODELS[modelKey] || MODELS.dragon;
  var envKey = params.get('env') || 'neutral';
  var iblUrl = ENVS[envKey] || ENVS.neutral;
  var viewer;
  var observer;
  var disposed = false;
  var dragonBounds = null;
  var motion = window.matchMedia('(prefers-reduced-motion: reduce)');

  window.addEventListener('pagehide', function () {
    disposed = true;
    if (observer) observer.disconnect();
    if (viewer) viewer.dispose();
  }, { once: true });

  async function applyFraming(key) {
    if (!viewer || !canvas.clientWidth || !canvas.clientHeight) return;
    var ratio = canvas.clientWidth / canvas.clientHeight;
    if (key === 'dragon') {
      if (!dragonBounds) {
        var r = await fetch('https://sceneview.github.io/assets/dragon-bounds.json');
        if (r.ok) dragonBounds = await r.json();
      }
      if (dragonBounds) {
        var fit = SVHeroFit.fit(dragonBounds, ratio);
        var rad = Math.max(0.5, fit.radius * entry.scale);
        viewer.setCameraOrbit({ target: fit.target, radius: rad, height: fit.height, fov: fit.fov, angle: 0.52 });
        viewer.setOrbitLimits({ minHeight: fit.height, maxHeight: fit.height, minRadius: rad * 0.58, maxRadius: rad * 1.55 });
        return;
      }
    }
    var fitScale = (MODELS[key] || MODELS.rover).scale;
    var base = Math.max(1.4, 2.2 * fitScale);
    viewer.setCameraOrbit({ target: [0, 0.15, 0], radius: base, height: 0.55, fov: 45, angle: 0.6 });
  }

  function showPosterFallback() {
    document.documentElement.classList.remove('is-webgl-ready');
    canvas.hidden = true;
    status.hidden = true;
    var posterEl = document.getElementById('poster');
    if (posterEl) posterEl.hidden = false;
  }

  var readyTimeout = setTimeout(function () {
    if (!document.documentElement.classList.contains('is-webgl-ready')) {
      showPosterFallback();
    }
  }, 8000);

  SceneView.modelViewer(canvas, entry.url, {
    transparent: true,
    autoRotate: !motion.matches && params.get('autorotate') !== 'false',
    iblUrl: iblUrl
  }).then(async function (instance) {
    viewer = instance;
    viewer.setPixelRatio(1.5);
    if (disposed) { clearTimeout(readyTimeout); viewer.dispose(); return; }
    await applyFraming(modelKey);
    observer = new ResizeObserver(function () { applyFraming(modelKey); });
    observer.observe(canvas);
    if (!motion.matches && modelKey === 'dragon' && typeof viewer.playAnimation === 'function') {
      viewer.playAnimation(0, true);
    }
    await viewer.whenReady();
    clearTimeout(readyTimeout);
    if (disposed || canvas.hidden) return;
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        if (disposed || canvas.hidden) return;
        document.documentElement.classList.add('is-webgl-ready');
        status.hidden = true;
        var posterEl = document.getElementById('poster');
        if (posterEl) posterEl.hidden = true;
        if (window.parent && window.parent !== window) {
          try { window.parent.postMessage({ type: 'sv-webgl-ready' }, '*'); } catch (e) {}
        }
      });
    });
  }).catch(function () {
    clearTimeout(readyTimeout);
    showPosterFallback();
  });
})();
