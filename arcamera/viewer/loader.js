/* Keep the renderer out of constrained clients until they request it. */
(function () {
  var params = new URLSearchParams(location.search);
  var embedded = document.documentElement.classList.contains('is-embedded');
  var restricted = matchMedia('(max-width: 820px), (pointer: coarse), (prefers-reduced-motion: reduce)').matches || (navigator.connection && navigator.connection.saveData);
  var button = document.getElementById('load-model');
  var activeModel = params.get('model') || (embedded ? '' : 'dragon');
  var poster = document.getElementById('poster');

  if (activeModel) {
    document.querySelectorAll('[data-model-link]').forEach(function (link) {
      if (link.dataset.modelLink === activeModel) link.setAttribute('aria-current', 'page');
    });
  }

  var started = false;
  async function load() {
    if (started) return;
    started = true;
    button.hidden = true;
    document.getElementById('viewer').hidden = false;
    try {
      for (var url of ['https://sceneview.github.io/js/filament/filament.js', 'https://sceneview.github.io/js/sceneview.js?v=4.76.0', 'https://sceneview.github.io/assets/hero-fit.js', 'viewer.js']) {
        await new Promise(function (resolve, reject) {
          var script = document.createElement('script'); script.src = url;
          script.onload = resolve; script.onerror = reject; document.head.appendChild(script);
        });
      }
    } catch (error) {
      document.getElementById('viewer').hidden = true;
      document.getElementById('status').hidden = true;
      if (poster) poster.hidden = false;
      button.hidden = embedded;
      started = false;
    }
  }
  button.addEventListener('click', load);
  var autoStart = embedded ? (!restricted || params.has('interactive')) : (params.has('model') && (!restricted || params.has('interactive')));
  if (autoStart) load();
})();
