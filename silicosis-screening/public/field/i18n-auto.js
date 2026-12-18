/*
 * Fill the screens' missing translations with Sarvam AI (through this app's server, which keeps the key).
 * When the chosen language has texts without a translation of its own (for example Bodo, Kashmiri,
 * Manipuri and Santali, or rarer messages in Tamil), they are translated once from English, checked
 * (every {placeholder} and HTML tag must come back) and kept on the phone. Works offline afterwards.
 * Hand-made translations are never replaced. Machine translations still need a native speaker's check.
 */
(function () {
  'use strict';
  var I = window.PMI18n, R = window.PMRisk;
  if (!I || !I.missing) return;
  var busy = false, failedAt = {}, tried = {};
  function cfg() { try { return JSON.parse(localStorage.getItem('pm-cfg') || '{}'); } catch (e) { return {}; } }
  function labels() {
    var out = { material: {}, occupation: {}, symptom: {} };
    if (!R) return out;
    Object.keys(R.MATERIALS).forEach(function (k) { out.material[k] = R.MATERIALS[k].label; });
    Object.keys(R.OCCUPATIONS).forEach(function (k) { out.occupation[k] = R.OCCUPATIONS[k].label; });
    Object.keys(R.SYMPTOMS).forEach(function (k) { out.symptom[k] = R.SYMPTOMS[k].label; });
    return out;
  }
  function note() {
    var el = document.getElementById('mt-note');
    if (!el) {
      el = document.createElement('p'); el.id = 'mt-note'; el.className = 'muted mt-note';
      var main = document.querySelector('main'); if (!main) return;
      main.appendChild(el);
    }
    el.hidden = !I.hasAuto();
    el.textContent = 'Some text in this language was translated by machine (Sarvam AI). Have a native speaker check it, especially the consent statement.';
  }
  function run() {
    var l = I.lang, c = cfg();
    note();
    if (busy) return busy;
    if (!navigator.onLine || l === 'en' || l === 'raj' || !c.key) return Promise.resolve();
    if (failedAt[l] && Date.now() - failedAt[l] < 10 * 60e3) return Promise.resolve();
    // Each text is asked for once per visit: a text the server could not translate is not asked again and again.
    var todo = I.missing(labels()), seen = tried[l] || (tried[l] = {});
    var keys = Object.keys(todo).filter(function (k) { return !seen[k]; });
    if (!keys.length) return Promise.resolve();
    // What voice says aloud comes first (its own first request), so questions are asked in this language at once
    keys.sort(function (a, b) { return (/^v\./.test(b) ? 1 : 0) - (/^v\./.test(a) ? 1 : 0); });
    keys.forEach(function (k) { seen[k] = 1; });
    var server = c.server || '', h = { 'Content-Type': 'application/json', 'x-field-key': c.key };
    busy = fetch(server + '/api/voice/status', { headers: h }).then(function (r) { return r.ok ? r.json() : {}; }).then(function (st) {
      if (!st.translate) return;
      // 60 texts per request, one request after another; each part shows as soon as it arrives.
      var nv = keys.filter(function (k) { return /^v\./.test(k); }).length, parts = [];
      if (nv) parts.push(keys.slice(0, nv));
      for (var i = nv; i < keys.length; i += 60) parts.push(keys.slice(i, i + 60));
      return parts.reduce(function (p, part) {
        return p.then(function () {
          if (I.lang !== l) return; // language changed meanwhile
          var items = {}; part.forEach(function (k) { items[k] = todo[k]; });
          return fetch(server + '/api/i18n', { method: 'POST', headers: h, body: JSON.stringify({ lang: l, items: items }) })
            .then(function (r) { if (!r.ok) throw new Error('i18n ' + r.status); return r.json(); })
            .then(function (j) { I.addAuto(l, j.strings); note(); });
        });
      }, Promise.resolve());
    }).catch(function () { failedAt[l] = Date.now(); keys.forEach(function (k) { delete seen[k]; }); })
      .then(function () { busy = false; });
    return busy;
  }
  /** Resolves once the texts voice speaks are in the chosen language (or after maxMs: voice never waits long). */
  function voiceReady(maxMs) {
    var miss = Object.keys(I.missing({})).filter(function (k) { return /^v\./.test(k); });
    if (!miss.length) return Promise.resolve(true);
    var p = run() || Promise.resolve();
    return Promise.race([p.then(function () { return true; }), new Promise(function (r) { setTimeout(function () { r(false); }, maxMs || 6000); })]);
  }
  window.addEventListener('pm-lang', function () { setTimeout(run, 300); });
  window.addEventListener('online', run);
  setTimeout(run, 1500);
  window.PMI18nAuto = { run: run, voiceReady: voiceReady };
})();
