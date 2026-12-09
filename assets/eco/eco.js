/* Shared studio theme preference, unified masthead menu and mobile 3D guard; no network or analytics. */
(function () {
  'use strict';
  var root = document.documentElement;
  var systemDark = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  // Both the host page and the viewer wait for a rendered frame, which needs a visible tab.
  function createPreviewTimeout(onTimeout) {
    var timer;
    function cancel() {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', armWhenVisible);
    }
    function armWhenVisible() {
      clearTimeout(timer);
      if (document.visibilityState !== 'visible') return;
      timer = setTimeout(function () {
        if (document.visibilityState !== 'visible') return;
        cancel();
        onTimeout();
      }, 8000);
    }
    return {
      start: function () {
        document.addEventListener('visibilitychange', armWhenVisible);
        armWhenVisible();
      },
      cancel: cancel
    };
  }
  window.createEcoPreviewTimeout = createPreviewTimeout;

  function defaultTheme() {
    return 'dark';
  }

  function readSaved() {
    try {
      var v = localStorage.getItem('theme');
      return v === 'light' || v === 'dark' ? v : null;
    } catch (e) {
      return null;
    }
  }

  function applyTheme(next) {
    root.dataset.theme = next;
    var button = document.querySelector('.eco-theme');
    if (button) {
      button.setAttribute('aria-pressed', String(next === 'dark'));
      button.setAttribute('aria-label', next === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
      button.innerHTML = next === 'dark'
        ? '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></svg>'
        : '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
    }
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      var pageBg = getComputedStyle(root).getPropertyValue('--page').trim();
      if (pageBg) meta.content = pageBg;
    }
    document.dispatchEvent(new CustomEvent('eco:themechange', { detail: { theme: next } }));
  }

  applyTheme(readSaved() || defaultTheme());

  function init() {
    applyTheme(root.dataset.theme || defaultTheme());

    var button = document.querySelector('.eco-theme');
    if (button) {
      button.addEventListener('click', function () {
        var next = root.dataset.theme === 'dark' ? 'light' : 'dark';
        try { localStorage.setItem('theme', next); } catch (e) { /* Optional. */ }
        applyTheme(next);
      });
    }

    window.addEventListener('storage', function (event) {
      if (event.key === 'theme') {
        applyTheme(event.newValue === 'light' || event.newValue === 'dark' ? event.newValue : defaultTheme());
      }
    });

    if (systemDark && systemDark.addEventListener) {
      systemDark.addEventListener('change', function () {
        if (!readSaved()) applyTheme(defaultTheme());
      });
    }

    var menu = document.querySelector('.eco-switcher');
    var mobile = window.matchMedia('(max-width: 760px)');
    if (menu) {
      var activeLink = menu.querySelector('nav a[aria-current="page"], nav a[aria-current="true"]');
      var summaryEl = menu.querySelector('summary');
      if (summaryEl && activeLink) {
        summaryEl.innerHTML = activeLink.textContent.trim() + ' <span aria-hidden="true">▾</span>';
      }
      function sizeMenu() { menu.open = !mobile.matches; }
      sizeMenu();
      mobile.addEventListener('change', sizeMenu);
      document.addEventListener('click', function (event) {
        if (mobile.matches && !menu.contains(event.target)) menu.open = false;
      });
      document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && mobile.matches && menu.open) {
          menu.open = false;
          var summary = menu.querySelector('summary');
          if (summary) summary.focus();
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
      var load = document.createElement('button');
      load.type = 'button';
      load.className = 'eco-load-model';
      var poster = document.createElement('img');
      poster.src = '/assets/eco/dragon-poster.webp';
      poster.alt = 'Animated dragon rendered in 3D';
      poster.width = 840;
      poster.height = 700;
      var cta = document.createElement('span');
      cta.className = 'eco-load-cta';
      cta.textContent = 'View in 3D';
      load.appendChild(poster);
      load.appendChild(cta);
      frame.before(load);

      var frameTimeout = createPreviewTimeout(showRetry);
      function showRetry() {
        frameTimeout.cancel();
        frame.hidden = true;
        frame.removeAttribute('src');
        frame.classList.remove('is-ready');
        cta.textContent = 'Retry 3D preview';
        load.hidden = false;
      }
      window.addEventListener('message', function (event) {
        if (frame.hidden || event.origin !== location.origin || event.source !== frame.contentWindow || !event.data) return;
        if (event.data.type === 'sv-webgl-ready') {
          frameTimeout.cancel();
          frame.classList.add('is-ready');
        } else if (event.data.type === 'sv-webgl-error') {
          showRetry();
        }
      });
      function showModel() {
        frameTimeout.start();
        frame.classList.remove('is-ready');
        frame.src = frame.dataset.ecoSrc.replace('autorotate=true', 'autorotate=false') + '&interactive=1';
        frame.hidden = false;
        load.hidden = true;
      }
      load.addEventListener('click', showModel);

      function syncFrame() {
        if (staticScene.matches || (connection && connection.saveData)) {
          frameTimeout.cancel();
          frame.removeAttribute('src');
          frame.hidden = true;
          load.hidden = false;
        } else {
          showModel();
        }
      }
      syncFrame();
      staticScene.addEventListener('change', syncFrame);
      if (connection) connection.addEventListener('change', syncFrame);
    });

    motion.addEventListener('change', function () {
      if (motion.matches) {
        document.querySelectorAll('video').forEach(function (video) { video.pause(); });
      }
    });

    // Eagerly decode synchronous page visuals so below-the-fold screenshots never flash blank.
    document.querySelectorAll('img[decoding="sync"]').forEach(function (img) {
      if (typeof img.decode === 'function') img.decode().catch(function () {});
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
