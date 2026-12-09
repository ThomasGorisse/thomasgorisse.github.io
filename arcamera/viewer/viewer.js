(function () {
  'use strict';
  var canvas = document.getElementById('viewer');
  if (canvas.hidden) return;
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
  if (!Object.prototype.hasOwnProperty.call(MODELS, modelKey)) modelKey = 'dragon';
  var entry = MODELS[modelKey];
  var envKey = params.get('env') || 'neutral';
  var iblUrl = Object.prototype.hasOwnProperty.call(ENVS, envKey) ? ENVS[envKey] : ENVS.neutral;
  var viewer;
  var observer;
  var disposed = false;
  var dragonBounds;
  var motion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (observer) observer.disconnect();
    if (viewer) viewer.dispose();
  }
  window.addEventListener('pagehide', dispose, { once: true });
  window.addEventListener('sv-viewer-error', dispose, { once: true });

  async function applyFraming(key) {
    if (!viewer || !canvas.clientWidth || !canvas.clientHeight) return;
    var ratio = canvas.clientWidth / canvas.clientHeight;
    if (key === 'dragon') {
      if (!dragonBounds) {
        dragonBounds = fetch('https://sceneview.github.io/assets/dragon-bounds.json')
          .then(function (response) { return response.ok ? response.json() : null; })
          .catch(function () { return null; });
      }
      var bounds = await dragonBounds;
      if (disposed) return;
      if (bounds) {
        var fit = SVHeroFit.fit(bounds, ratio);
        var rad = Math.max(0.5, fit.radius * entry.scale);
        viewer.setCameraOrbit({ target: fit.target, radius: rad, height: fit.height, fov: fit.fov, angle: 0.52 });
        viewer.setOrbitLimits({ minHeight: fit.height, maxHeight: fit.height, minRadius: rad * 0.58, maxRadius: rad * 1.55 });
        return;
      }
    }
    var fitScale = entry.scale;
    var base = Math.max(1.4, 2.2 * fitScale);
    viewer.setCameraOrbit({ target: [0, 0.15, 0], radius: base, height: 0.55, fov: 45, angle: 0.6 });
  }

  async function renderModel() {
    viewer = await SceneView.modelViewer(canvas, entry.url, {
      transparent: true,
      autoRotate: !motion.matches && params.get('autorotate') !== 'false',
      iblUrl: iblUrl
    });
    if (disposed) { viewer.dispose(); return; }
    viewer.setPixelRatio(1.5);
    await applyFraming(modelKey);
    if (disposed) return;
    observer = new ResizeObserver(function () { applyFraming(modelKey); });
    observer.observe(canvas);
    if (!motion.matches && modelKey === 'dragon' && typeof viewer.playAnimation === 'function') {
      viewer.playAnimation(0, true);
    }
    await viewer.whenReady();
    if (disposed || canvas.hidden) return;
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        if (disposed || canvas.hidden) return;
        document.documentElement.classList.add('is-webgl-ready');
        window.dispatchEvent(new Event('sv-viewer-ready'));
        status.hidden = true;
        var posterEl = document.getElementById('poster');
        if (posterEl) posterEl.hidden = true;
        if (window.parent && window.parent !== window) {
          try { window.parent.postMessage({ type: 'sv-webgl-ready' }, '*'); } catch (e) {}
        }
      });
    });
  }
  renderModel().catch(function () {
    if (!disposed) window.dispatchEvent(new Event('sv-viewer-error'));
  });
})();
