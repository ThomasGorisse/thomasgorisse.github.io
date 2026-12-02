/* Keep the renderer out of constrained clients until they request it. */
(function () {
  var restricted = matchMedia('(max-width: 820px), (pointer: coarse), (prefers-reduced-motion: reduce)').matches || (navigator.connection && navigator.connection.saveData);
  var button = document.getElementById('load-model');
  var started = false;
  async function load() {
    if (started) return;
    started = true;
    button.hidden = true;
    document.getElementById('viewer').hidden = false;
    document.getElementById('status').hidden = false;
    try {
      for (var url of ['https://sceneview.github.io/js/filament/filament.js', 'https://sceneview.github.io/js/sceneview.js?v=4.76.0', 'https://sceneview.github.io/assets/hero-fit.js', 'viewer.js']) {
        await new Promise(function (resolve, reject) {
          var script = document.createElement('script'); script.src = url;
          script.onload = resolve; script.onerror = reject; document.head.appendChild(script);
        });
      }
    } catch (error) { document.getElementById('status').textContent = 'The model could not load.'; }
  }
  button.addEventListener('click', load);
  if (!restricted || new URLSearchParams(location.search).has('interactive')) load();
})();
