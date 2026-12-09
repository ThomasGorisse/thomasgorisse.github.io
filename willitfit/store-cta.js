/* Will It Fit guides: send each install link to the right store.
   Android keeps Google Play. iPhone and iPad get the App Store, with the
   label from data-ios. Computers keep Play and get an App Store link next to it.
   Without JavaScript the Play link stays as written in the page. */
(function () {
  'use strict';
  var APP_STORE = 'https://apps.apple.com/app/id6843017159';
  var PLAY = 'a[href*="play.google.com/store/apps/details?id=com.gorisse.thomas.willitfit"]';

  function platform(nav) {
    var ua = (nav && nav.userAgent) || '';
    if (/Android/i.test(ua)) return 'android';
    // iPadOS calls itself a Mac: the touch screen tells them apart.
    if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && nav.maxTouchPoints > 1)) return 'ios';
    return 'other';
  }

  // Availability lines carry their Android and iOS wording; the page text is the computer one.
  function texts(doc, os) {
    if (os === 'other') return;
    var attr = os === 'ios' ? 'data-text-ios' : 'data-text-android';
    var lines = doc.querySelectorAll('[' + attr + ']');
    for (var i = 0; i < lines.length; i++) lines[i].textContent = lines[i].getAttribute(attr);
  }

  function apply(doc, nav) {
    var os = platform(nav);
    texts(doc, os);
    if (os === 'android') return;
    var links = doc.querySelectorAll(PLAY);
    for (var i = 0; i < links.length; i++) {
      var link = links[i];
      // The 3D simulator handles its own button (boot3d.js).
      if (link.id === 'sim-play-cta' || link.getAttribute('data-store-cta')) continue;
      var label = link.getAttribute('data-ios');
      link.setAttribute('data-store-cta', os);
      if (os === 'ios') {
        link.href = APP_STORE;
        if (label) link.textContent = label;
        continue;
      }
      if (!label || !link.parentNode) continue;
      var alt = doc.createElement('a');
      alt.href = APP_STORE;
      alt.textContent = label;
      alt.setAttribute('data-store-cta', 'ios-alt');
      // Same secondary style as the block already uses; a plain link otherwise.
      if (/(^|\s)btn(\s|$)/.test(link.className)) alt.className = 'btn btn--sec';
      link.parentNode.insertBefore(alt, link.nextSibling);
      if (!alt.className) link.parentNode.insertBefore(doc.createTextNode(' '), alt);
    }
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { apply: apply, platform: platform, APP_STORE: APP_STORE };
  }
  if (typeof document !== 'undefined' && typeof navigator !== 'undefined') {
    apply(document, navigator);
  }
})();
