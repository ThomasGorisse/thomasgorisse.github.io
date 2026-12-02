/* Shared ecosystem preferences and masthead; no network or analytics. */
(function () {
  'use strict';
  var root = document.documentElement;
  var systemDark = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function defaultTheme() {
    if (root.dataset.brand === 'armv') return 'dark';
    return systemDark && systemDark.matches ? 'dark' : 'light';
  }
  var saved = null;
  try {
    saved = localStorage.getItem('theme');
    if (saved !== 'light' && saved !== 'dark') saved = null;
  } catch (e) { /* Storage is optional. */ }
  var theme = saved || defaultTheme();

  function applyTheme(next) {
    root.dataset.theme = next;
    var button = document.querySelector('.eco-theme');
    if (button) {
      button.setAttribute('aria-pressed', String(next === 'dark'));
      button.setAttribute('aria-label', next === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
    }
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = root.dataset.brand === 'armv'
      ? (next === 'dark' ? '#0D0E12' : '#F8F7F4')
      : (next === 'dark' ? '#111214' : '#F4F3EF');
    document.dispatchEvent(new CustomEvent('eco:themechange', { detail: { theme: next } }));
  }
  applyTheme(theme);

  function init() {
    applyTheme(root.dataset.theme);
    var button = document.querySelector('.eco-theme');
    if (button) button.addEventListener('click', function () {
      var next = root.dataset.theme === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem('theme', next); } catch (e) { /* Optional. */ }
      applyTheme(next);
    });
    window.addEventListener('storage', function (event) {
      if (event.key === 'theme') applyTheme(event.newValue === 'light' || event.newValue === 'dark'
        ? event.newValue : defaultTheme());
    });
    // Follow the system theme until the visitor picks one explicitly.
    if (systemDark && systemDark.addEventListener) systemDark.addEventListener('change', function () {
      var stored = null;
      try { stored = localStorage.getItem('theme'); } catch (e) { /* Optional. */ }
      if (stored !== 'light' && stored !== 'dark') applyTheme(defaultTheme());
    });

    var menu = document.querySelector('.eco-switcher');
    var mobile = window.matchMedia('(max-width: 720px)');
    if (menu) {
      function sizeMenu() { menu.open = !mobile.matches; }
      sizeMenu();
      mobile.addEventListener('change', sizeMenu);
      document.addEventListener('click', function (event) {
        if (mobile.matches && !menu.contains(event.target)) menu.open = false;
      });
      document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && mobile.matches && menu.open) {
          menu.open = false;
          menu.querySelector('summary').focus();
        }
      });
    }

    var motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    document.querySelectorAll('video[data-eco-autoplay]').forEach(function (video) {
      video.controls = true;
      if (!motion.matches) video.play().catch(function () {});
    });
    var staticScene = window.matchMedia('(max-width: 820px), (pointer: coarse), (prefers-reduced-motion: reduce)');
    var connection = navigator.connection;
    document.querySelectorAll('iframe[data-eco-src]').forEach(function (frame) {
      // A remote animated renderer cannot be paused reliably cross-origin.
      // Under reduced motion it loads only after an explicit user action.
      var load = document.createElement('button');
      load.type = 'button';
      load.className = 'eco-load-model';
      load.textContent = 'View in 3D';
      var poster = document.createElement('img');
      poster.src = '/assets/eco/dragon-poster.webp';
      poster.alt = 'Animated dragon rendered in 3D';
      poster.width = 840; poster.height = 700;
      poster.style.cssText = 'display:block;width:100%;height:auto;max-height:420px;object-fit:contain';
      load.prepend(poster);
      frame.before(load);
      function showModel() {
        frame.src = frame.dataset.ecoSrc.replace('autorotate=true', 'autorotate=false') + '&interactive=1';
        frame.hidden = false;
        load.hidden = true;
      }
      load.addEventListener('click', showModel);
      function syncFrame() {
        if (staticScene.matches || (connection && connection.saveData)) {
          frame.removeAttribute('src');
          frame.hidden = true;
          load.hidden = false;
        } else showModel();
      }
      syncFrame();
      staticScene.addEventListener('change', syncFrame);
      if (connection) connection.addEventListener('change', syncFrame);
    });
    motion.addEventListener('change', function () {
      if (motion.matches) document.querySelectorAll('video').forEach(function (video) { video.pause(); });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
