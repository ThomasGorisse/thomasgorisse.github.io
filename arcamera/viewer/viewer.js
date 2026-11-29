(function () {
  'use strict';
  var canvas = document.getElementById('viewer');
  var status = document.getElementById('status');
  var viewer;
  var observer;
  var disposed = false;
  var motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  window.addEventListener('pagehide', function () {
    disposed = true;
    if (observer) observer.disconnect();
    if (viewer) viewer.dispose();
  }, { once: true });

  SceneView.modelViewer(canvas, 'https://sceneview.github.io/web-demo/models/animated_dragon.glb', {
    // The remote embed's bg parameter styles only its body; Filament stays opaque.
    // Clear to alpha so the charcoal stage and its 6% amber glow show through.
    transparent: true,
    autoRotate: !motion.matches && new URLSearchParams(location.search).get('autorotate') !== 'false',
    iblUrl: 'https://sceneview.github.io/environments/neutral_ibl.ktx'
  }).then(async function (instance) {
    viewer = instance;
    if (disposed) { viewer.dispose(); return; }
    var response = await fetch('https://sceneview.github.io/assets/dragon-bounds.json');
    if (!response.ok) throw new Error('Animation bounds unavailable');
    var bounds = await response.json();
    if (disposed) return;
    function frame() {
      if (!canvas.clientWidth || !canvas.clientHeight) return;
      var fit = SVHeroFit.fit(bounds, canvas.clientWidth / canvas.clientHeight);
      fit.radius = Math.max(0.5, fit.radius * 0.62);
      viewer.setCameraOrbit({ target: fit.target, radius: fit.radius, height: fit.height, fov: fit.fov, angle: 0.52 });
      viewer.setOrbitLimits({ minHeight: fit.height, maxHeight: fit.height, minRadius: fit.radius * 0.65, maxRadius: fit.radius * 1.45 });
    }
    frame();
    observer = new ResizeObserver(frame);
    observer.observe(canvas);
    if (!motion.matches) viewer.playAnimation(0, true);
    await viewer.whenReady();
    status.hidden = true;
  }).catch(function () {
    status.textContent = 'The model could not load. Check WebGL2 support and the model URL.';
  });
})();
