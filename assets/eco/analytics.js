/*
 * Page counts for this website: Google Analytics 4 without storing anything on the device.
 * eco.js loads this file on every page that carries the shared header.
 *
 * Each page draws a random client id that is passed to the tag and written nowhere. The tag's
 * `_ga` cookie writes are dropped, and each of its `_ga` reads gets a fresh random value (with a
 * fixed one the tag sends nothing). Every page view is therefore counted on its own: in GA4,
 * users and sessions mean page views. Advertising storage and signals stay denied, and the tag
 * is not loaded at all under Do Not Track or Global Privacy Control. Same recipe as
 * sceneview.dev's loader (mySociety's, github.com/mysociety/cookieless_ga4); the privacy
 * pages describe it under "This website".
 */
(function () {
  'use strict';

  var MEASUREMENT_ID = 'G-HX1JWGSMTH';
  if (navigator.doNotTrack === '1' || window.doNotTrack === '1' ||
      navigator.msDoNotTrack === '1' || navigator.globalPrivacyControl === true) return;
  // A page shown inside another (the 3D viewer under "View in 3D", an embed on someone else's
  // site) is not a visit of its own: only the page around it counts.
  if (window.top !== window.self) return;

  var clientId = Math.floor(1e9 * Math.random()) + '.' + Math.floor(1e9 * Math.random());
  var jar = typeof Document !== 'undefined' && Object.getOwnPropertyDescriptor(Document.prototype, 'cookie');
  if (!jar || !jar.get || !jar.set) return;
  Object.defineProperty(document, 'cookie', {
    configurable: true,
    get: function () {
      var cookies = jar.get.call(document);
      return (cookies.trim() ? cookies + '; ' : '') + '_ga=GA1.1.' +
        Math.floor(1e9 * Math.random()) + '.' + Math.floor(1e9 * Math.random());
    },
    set: function (value) {
      if (!/^\s*_ga/.test(String(value))) jar.set.call(document, value);
    }
  });

  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  gtag('consent', 'default', {
    analytics_storage: 'granted',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied'
  });
  gtag('js', new Date());
  gtag('config', MEASUREMENT_ID, {
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    client_id: clientId,
    cookie_expires: 1,
    // No query string or fragment, here or in the referring page's address (the tag would
    // send it whole): viewer links carry a model address, Will It Fit seller links an object.
    page_location: location.origin + location.pathname,
    page_referrer: document.referrer.split(/[?#]/)[0]
  });

  var tag = document.createElement('script');
  tag.async = true;
  tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + MEASUREMENT_ID;
  (document.head || document.documentElement).appendChild(tag);
})();
