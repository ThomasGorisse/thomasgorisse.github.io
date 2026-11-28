/* Shared seller-item links. Pure helpers, usable by classic scripts and Node tests. */
(function (root) {
  'use strict';
  var CM_PER_IN = 2.54;
  var BASE_URL = 'https://thomasgorisse.github.io/willitfit/';

  function sanitiseName(value) {
    if (typeof value !== 'string') return '';
    // C0/C1 controls and invisible direction/format controls do not belong in a label.
    var clean = value.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, '').trim();
    return Array.from(clean).slice(0, 60).join('').trim();
  }

  function parseDimensions(text) {
    if (typeof text !== 'string' || text.length > 23) return null;
    var parts = text.split('x');
    if (parts.length !== 3) return null;
    var sizes = parts.map(function (part) {
      // Same bounds/length as SharedCheck, with a complete decimal match (no parseFloat prefixes).
      if (part.length > 7 || !/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(part)) return NaN;
      return Number(part);
    });
    if (!sizes.every(function (n) { return Number.isFinite(n) && n >= 1 && n <= 1000; })) return null;
    return { w: sizes[0], d: sizes[1], h: sizes[2] };
  }

  function parseItem(params) {
    var obj = parseDimensions(params.get('o'));
    return obj ? { obj: obj, name: sanitiseName(params.get('name')) } : null;
  }

  function toCm(value, unit) {
    if (unit !== 'cm' && unit !== 'in') return NaN;
    if (typeof value !== 'number' && typeof value !== 'string') return NaN;
    if (typeof value === 'string' && (value.length > 32 || !/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value))) return NaN;
    var cm = Number(value) * (unit === 'in' ? CM_PER_IN : 1);
    // Permit machine rounding at the boundaries (e.g. 1 / 2.54 * 2.54).
    var epsilon = Number.EPSILON * Math.max(1, Math.abs(cm)) * 4;
    if (!Number.isFinite(cm) || cm < 1 - epsilon || cm > 1000 + epsilon) return NaN;
    return Math.min(1000, Math.max(1, cm));
  }

  // Display values enter in the selected unit; links always contain cm to the tenth.
  function buildLink(dimensions, name, unit) {
    if (!dimensions || (unit !== 'cm' && unit !== 'in')) return null;
    var sizes = ['w', 'd', 'h'].map(function (key) {
      return Math.round(toCm(dimensions[key], unit) * 10) / 10;
    });
    if (!sizes.every(Number.isFinite)) return null;
    var params = new URLSearchParams();
    params.set('o', sizes.join('x'));
    var label = sanitiseName(name);
    if (label) params.set('name', label);
    return BASE_URL + '?' + params.toString();
  }

  function bannerText(item, unit) {
    var sizes = ['w', 'd', 'h'].map(function (key) {
      return Math.round(item.obj[key] / (unit === 'in' ? CM_PER_IN : 1) * 10) / 10;
    });
    return 'Shared item: ' + (item.name || 'Custom item') + ' — ' + sizes.join(' × ') + ' ' + unit;
  }

  var api = { parseDimensions: parseDimensions, parseItem: parseItem, sanitiseName: sanitiseName, toCm: toCm,
    buildLink: buildLink, bannerText: bannerText };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WillItFitSharedItem = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
