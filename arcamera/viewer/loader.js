/* Keep the renderer out of constrained clients until they request it. */
(function () {
  var params = new URLSearchParams(location.search);
  var embedded = document.documentElement.classList.contains('is-embedded');
  var restricted = matchMedia('(max-width: 820px), (pointer: coarse), (prefers-reduced-motion: reduce)').matches || (navigator.connection && navigator.connection.saveData);
  var button = document.getElementById('load-model');
  var activeModel = params.get('model') || (embedded ? '' : 'dragon');
  var poster = document.getElementById('poster');

  var links = Array.from(document.querySelectorAll('[data-model-link]'));
  var activeLink = links.find(function (link) { return link.dataset.modelLink === activeModel; }) || links[0];
  activeLink.setAttribute('aria-current', 'page');
  poster.hidden = activeLink.dataset.modelLink !== 'dragon';
  // The shown model's author and license (CC BY asks for the credit next to the work).
  var credit = document.getElementById('viewer-credit');
  if (credit && activeLink.dataset.credit) {
    credit.textContent = activeLink.dataset.credit;
    credit.href = activeLink.dataset.creditHref;
    credit.hidden = false;
  }
  var status = document.getElementById('status');
  var failed = false;
  // An eco.js cached from before this helper existed must not break the viewer.
  var createTimeout = window.createEcoPreviewTimeout || function (onTimeout) {
    var timer;
    function cancel() {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', arm);
    }
    function arm() {
      clearTimeout(timer);
      if (document.visibilityState !== 'visible') return;
      timer = setTimeout(function () {
        if (document.visibilityState !== 'visible') return;
        cancel();
        onTimeout();
      }, 8000);
    }
    return { start: function () { document.addEventListener('visibilitychange', arm); arm(); }, cancel: cancel };
  };
  var timeout = createTimeout(function () {
    window.dispatchEvent(new Event('sv-viewer-error'));
  });

  function showFailure() {
    if (failed) return;
    failed = true;
    timeout.cancel();
    document.getElementById('viewer').hidden = true;
    status.textContent = 'The 3D preview could not load.';
    status.hidden = false;
    button.querySelector('span').textContent = 'Retry 3D preview';
    button.hidden = embedded;
    if (embedded) window.parent.postMessage({ type: 'sv-webgl-error' }, '*');
  }
  window.addEventListener('sv-viewer-error', showFailure);
  window.addEventListener('sv-viewer-ready', timeout.cancel, { once: true });

  var started = false;
  async function load() {
    if (failed) {
      var retry = new URL(location.href);
      retry.searchParams.set('model', activeLink.dataset.modelLink);
      retry.searchParams.set('interactive', '1');
      location.replace(retry.href);
      return;
    }
    if (started) return;
    started = true;
    status.textContent = 'Loading 3D preview…';
    status.hidden = false;
    button.hidden = true;
    document.getElementById('viewer').hidden = false;
    timeout.start();
    try {
      for (var url of [
        'https://sceneview.github.io/js/filament/filament.js?v=4.76.0',
        'https://sceneview.github.io/js/sceneview.js?v=4.76.0',
        'https://sceneview.github.io/assets/hero-fit.js?v=4.76.0',
        'viewer.js'
      ]) {
        if (failed) return;
        await new Promise(function (resolve, reject) {
          var script = document.createElement('script'); script.src = url;
          script.onload = resolve; script.onerror = reject; document.head.appendChild(script);
        });
      }
    } catch (error) {
      showFailure();
    }
  }
  button.addEventListener('click', load);
  var autoStart = embedded ? (!restricted || params.has('interactive')) : (params.has('model') && (!restricted || params.has('interactive')));
  if (autoStart) load();
})();
