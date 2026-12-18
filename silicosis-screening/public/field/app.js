/* Plinkmind Silicosis Screening — field app. Works fully offline; uploads when a connection is available. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var R = window.PMRisk, A = window.PMAcoustic, I = window.PMI18n, T = I.t;
  var SITES = ['Back, lower left', 'Back, lower right'];
  var RECORD_SECONDS = 15;

  // ---------- storage (IndexedDB; the preview build swaps in memory storage) ----------
  var LS = window.PMStorage || {
    getItem: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    setItem: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage unavailable */ } }
  };
  var dbp = window.PMIDB ? null : new Promise(function (resolve, reject) {
    var req = indexedDB.open('pm-silicosis', 1);
    req.onupgradeneeded = function () {
      var db = req.result;
      db.createObjectStore('screenings', { keyPath: 'clientId' });
      db.createObjectStore('workers', { keyPath: 'workerId' });
    };
    req.onsuccess = function () { resolve(req.result); };
    req.onerror = function () { reject(req.error); };
  });
  function tx(store, mode, fn) {
    return dbp.then(function (db) {
      return new Promise(function (resolve, reject) {
        var t = db.transaction(store, mode), s = t.objectStore(store), out = fn(s);
        t.oncomplete = function () { resolve(out && out.result !== undefined ? out.result : out); };
        t.onerror = function () { reject(t.error); };
      });
    });
  }
  var idb = window.PMIDB || {
    all: function (store) { return tx(store, 'readonly', function (s) { return s.getAll(); }); },
    put: function (store, v) { return tx(store, 'readwrite', function (s) { s.put(v); }); },
    putMany: function (store, arr) { return tx(store, 'readwrite', function (s) { arr.forEach(function (v) { s.put(v); }); }); }
  };

  // ---------- settings ----------
  var cfg = JSON.parse(LS.getItem('pm-cfg') || 'null');
  var deviceId = LS.getItem('pm-device') || ('dev-' + Math.random().toString(36).slice(2, 10));
  LS.setItem('pm-device', deviceId);

  function fillSelect(sel, items, current) {
    sel.innerHTML = '';
    items.forEach(function (it) {
      var o = document.createElement('option'); o.value = it[0]; o.textContent = it[1];
      if (it[0] === current) o.selected = true; sel.appendChild(o);
    });
  }
  // Option lists in the chosen language; the stored values never change.
  function fillOptions() {
    var keep = function (id, def) { return $(id).value || def; };
    var districtItems = [['', T('select')]].concat(R.DISTRICTS.map(function (d) { return [d, I.label('district', d, d)]; }));
    // District, stone and work start on "Select": nothing looks answered until it is.
    var cd = keep('cfg-district', ''), wd = keep('w-district', ''), wm = keep('w-material', ''), wo = keep('w-occupation', '');
    fillSelect($('cfg-district'), districtItems, cd);
    fillSelect($('w-district'), districtItems, wd);
    fillSelect($('w-material'), [['', T('select')]].concat(Object.keys(R.MATERIALS).map(function (k) { return [k, I.label('material', k, R.MATERIALS[k].label)]; })), wm);
    fillSelect($('w-occupation'), [['', T('select')]].concat(Object.keys(R.OCCUPATIONS).map(function (k) { return [k, I.label('occupation', k, R.OCCUPATIONS[k].label)]; })), wo);
    var ticked = Array.prototype.map.call(document.querySelectorAll('#sym-list input:checked'), function (c) { return c.value; });
    $('sym-list').innerHTML = Object.keys(R.SYMPTOMS).map(function (k) {
      return '<label class="check"><input type="checkbox" id="sym-' + k + '" value="' + k + '"' + (ticked.indexOf(k) >= 0 ? ' checked' : '') + '> ' + esc(I.label('symptom', k, R.SYMPTOMS[k].label)) + '</label>';
    }).join('');
  }

  // ---------- views ----------
  function show(name) {
    document.querySelectorAll('.view').forEach(function (v) { v.hidden = v.id !== 'v-' + name; });
    window.scrollTo(0, 0);
    if (name === 'home') renderHome();
  }
  // For ambulance.js: the screen switcher, settings and the screening being done.
  window.PMField = { show: function (n) { show(n); }, cfg: function () { return cfg; }, cur: function () { return cur; }, deviceId: deviceId };
  document.querySelectorAll('[data-go]').forEach(function (b) {
    b.addEventListener('click', function () { stopRecording(true); show(b.getAttribute('data-go')); });
  });
  function msg(el, text, kind) { el.textContent = text || ''; el.className = 'msg' + (kind ? ' ' + kind : ''); }
  function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  I.apply(); fillOptions();
  $('lang-sel').innerHTML = Object.keys(I.langs).map(function (k) { return '<option value="' + k + '">' + I.langs[k] + '</option>'; }).join('');
  $('lang-sel').value = I.lang;
  $('lang-sel').addEventListener('change', function () { I.set(this.value); });
  // Switching language redraws what is on screen; typed values and ticks are kept.
  window.addEventListener('pm-lang', function () {
    fillOptions(); updateNet(); setWho();
    if (!$('v-home').hidden) renderHome();
    if (!$('v-record').hidden && cur) { $('r-site').textContent = T('site.' + SITES[cur.siteIndex]); $('r-count').textContent = T('r.of', { n: cur.siteIndex + 1, t: SITES.length }); }
    if (!$('v-result').hidden && cur && cur.risk) showResult(true);
  });

  function updateNet() {
    var on = navigator.onLine; $('net').textContent = on ? T('online') : T('offline');
    $('net').className = 'net ' + (on ? 'on' : 'off');
  }
  window.addEventListener('online', function () { updateNet(); sync(); });
  window.addEventListener('offline', updateNet);
  updateNet();

  // ---------- setup ----------
  function openSetup(pre) {
    var v = cfg || pre || {};
    $('cfg-screener').value = v.screener || '';
    $('cfg-district').value = v.district || '';
    $('cfg-camp').value = v.camp || '';
    $('cfg-key').value = v.key || '';
    $('cfg-server').value = v.server || location.origin;
    show('setup');
  }
  function readCfg() {
    return { screener: $('cfg-screener').value.trim(), district: $('cfg-district').value, camp: $('cfg-camp').value.trim(), key: $('cfg-key').value.trim(), server: $('cfg-server').value.trim().replace(/\/$/, '') || location.origin };
  }
  $('cfg-save').onclick = function () {
    var c = readCfg();
    if (!c.screener || !c.district || !c.key) return msg($('cfg-msg'), T('m.cfgNeed'), 'err');
    saveCfg(c); show('home'); sync();
  };
  $('cfg-test').onclick = function () {
    var c = readCfg(); msg($('cfg-msg'), T('m.checking'));
    fetch(c.server + '/api/field/check', { headers: { 'x-field-key': c.key } })
      .then(function (r) { msg($('cfg-msg'), r.ok ? T('m.cfgOk') : T('m.cfgBadKey'), r.ok ? 'ok' : 'err'); })
      .catch(function () { msg($('cfg-msg'), T('m.cfgNoServer'), 'err'); });
  };
  $('go-setup').onclick = function (e) { e.preventDefault(); openSetup(); };
  function saveCfg(c) {
    cfg = c; LS.setItem('pm-cfg', JSON.stringify(cfg)); setWho();
    // ask the browser not to clear this app's storage when space runs low
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {}); } catch (e) { /* not supported */ }
  }
  function setWho() { $('who').textContent = cfg ? cfg.screener + ' · ' + I.label('district', cfg.district, cfg.district) : T('app'); }

  // ---------- home ----------
  function renderHome() {
    idb.all('screenings').then(function (list) {
      list.sort(function (a, b) { return b.takenAt.localeCompare(a.takenAt); });
      var pending = list.filter(function (s) { return !s.synced; }).length;
      $('pending-n').textContent = pending;
      $('recent').innerHTML = list.slice(0, 25).map(function (s) {
        return '<li><div><b>' + esc(s.worker.name) + '</b><div class="sub">' + esc(s.takenAt.slice(0, 16).replace('T', ' ')) +
          (s.synced ? '<span class="badge">' + T('home.uploaded') + '</span>' : '<span class="badge">' + T('home.pending') + '</span>') +
          (s.referralId ? '<span class="badge">' + T('home.referral') + ' ' + esc(s.referralId) + '</span>' : '') +
          (s.hospitalName ? '<div class="sub">→ ' + esc(s.hospitalName) + '</div>' : '') + '</div></div>' +
          '<span class="tier t' + s.risk.tier + '">T' + s.risk.tier + ' · ' + s.risk.score + '</span></li>';
      }).join('') || '<li class="muted">' + T('home.none') + '</li>';
    });
    try { document.dispatchEvent(new Event('pm-home')); } catch (e) { /* old browser */ }
  }

  // ---------- sync ----------
  var syncing = false;
  function sync(manual) {
    if (!cfg) return Promise.resolve();
    if (syncing) { if (manual) msg($('sync-msg'), T('m.syncBusy')); return Promise.resolve(); }
    if (!navigator.onLine) {
      if (manual) msg($('sync-msg'), T('m.syncOffline'), 'err');
      return Promise.resolve();
    }
    syncing = true;
    $('sync-now').disabled = true; $('sync-now').textContent = T('home.uploading');
    var uploaded = 0;
    return idb.all('screenings').then(function (list) {
      var pending = list.filter(function (s) { return !s.synced; }), byId = {};
      pending.forEach(function (s) { byId[s.clientId] = s; });
      var items = pending.map(function (s) { var c = Object.assign({}, s); delete c.synced; delete c.risk; return c; });
      msg($('sync-msg'), pending.length ? T('m.syncSending', { n: pending.length }) : T('m.syncList'));
      // Upload in small batches (lib/batch.js): a full day's camp can be too large for one request.
      return window.PMBatch.uploadAll(items, function (batch, isLast) {
        var body = { deviceId: deviceId, district: cfg.district, withRegistry: isLast, screenings: batch };
        return fetch(cfg.server + '/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-field-key': cfg.key }, body: JSON.stringify(body) })
          .then(function (r) {
            if (r.ok) return r.json();
            var e = new Error(r.status === 401 ? T('m.badKey') : r.status === 413 ? T('m.tooBig') : r.status === 400 ? T('m.badDistrict') : T('m.serverErr', { s: r.status }));
            e.status = r.status; throw e;
          });
      }, {
        onProgress: function (sent, total, n) {
          if (total > n) msg($('sync-msg'), T('m.syncProgress', { a: sent + 1, b: sent + n, n: total }));
        },
        // Mark each batch as uploaded as soon as it arrives, so nothing is sent twice after a dropped connection.
        onBatch: function (res) {
          var refs = {}, hosp = {}; (res.referrals || []).forEach(function (x) { refs[x.clientId] = x.id; hosp[x.clientId] = x.hospital; });
          var done = (res.accepted || []).filter(function (id) { return byId[id]; }).map(function (id) {
            var s = byId[id];
            s.synced = true; if (refs[s.clientId]) { s.referralId = refs[s.clientId]; if (hosp[s.clientId]) s.hospitalName = hosp[s.clientId]; }
            s.sites = s.sites.map(function (x) { return { site: x.site, analysis: x.analysis }; }); // free space: audio is on the server now
            return s;
          });
          uploaded += done.length;
          return done.length ? idb.putMany('screenings', done) : null;
        }
      }).then(function (out) {
        var res = out.last || {}, reg = res.registry || [];
        if (res.hospitals && res.hospitals.length) LS.setItem('pm-hospitals', JSON.stringify(res.hospitals));
        return idb.putMany('workers', reg).then(function () {
          var t = (uploaded ? T('m.syncDone', { n: uploaded }) : T('m.syncNone')) + ' ' +
            T('m.syncListDone', { n: reg.length, time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) });
          if (out.rejected.length) t += ' ' + T('m.syncRejected', { n: out.rejected.length, e: out.rejected[0].error });
          msg($('sync-msg'), t, out.rejected.length ? 'err' : 'ok');
        });
      });
    }).catch(function (e) {
      var t = T('m.syncFail', { e: e.message === 'Failed to fetch' ? T('m.noConn') : e.message });
      if (uploaded) t = T('m.syncDone', { n: uploaded }) + ' ' + t; // the batches before the error are safely on the server
      msg($('sync-msg'), t, 'err');
    })
      .then(function () {
        syncing = false; $('sync-now').disabled = false; $('sync-now').textContent = T('home.upload');
        if (!$('v-home').hidden) renderHome();
      });
  }
  $('sync-now').onclick = function () { sync(true); };

  // ---------- new screening ----------
  var cur = null;
  $('go-new').onclick = function () {
    cur = { clientId: (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(36).slice(2)), sites: [], location: null };
    // Camp location (optional): lets the server refer high-risk workers to the nearest hospital
    try {
      if (navigator.geolocation) navigator.geolocation.getCurrentPosition(function (p) {
        if (cur) cur.location = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy };
      }, function () { /* refused or unavailable: the worker's district is used */ }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 });
    } catch (e) { /* not available */ }
    ['w-id', 'w-name', 'w-age', 'w-phone', 'w-village', 'w-block', 'w-employer', 'w-years', 'w-search'].forEach(function (id) { $(id).value = ''; });
    $('w-district').value = ''; $('w-material').value = ''; $('w-occupation').value = ''; $('w-smoker').checked = false; $('w-results').innerHTML = '';
    document.querySelectorAll('#sym-list input').forEach(function (c) { c.checked = false; });
    $('c-given').checked = false; msg($('w-msg'), ''); msg($('c-msg'), '');
    show('worker');
  };

  var registry = [];
  $('w-search').addEventListener('input', function () {
    var q = this.value.trim().toLowerCase();
    if (q.length < 2) { $('w-results').innerHTML = ''; return; }
    (registry.length ? Promise.resolve(registry) : idb.all('workers').then(function (r) { registry = r; return r; })).then(function (list) {
      var hits = list.filter(function (w) { return (w.name + ' ' + w.workerId + ' ' + w.village).toLowerCase().indexOf(q) >= 0; }).slice(0, 8);
      $('w-results').innerHTML = hits.map(function (w) {
        return '<li data-id="' + esc(w.workerId) + '"><div><b>' + esc(w.name) + '</b><div class="sub">' + esc(w.workerId) + ' · ' + esc(w.village) + ' · ' + esc(T('m.yrs', { n: w.exposureYears })) + '</div></div>' +
          (w.latestTier ? '<span class="tier t' + w.latestTier + '">T' + w.latestTier + '</span>' : '') + '</li>';
      }).join('') || '<li class="muted">' + T('m.noMatch') + '</li>';
    });
  });
  $('w-results').addEventListener('click', function (e) {
    var li = e.target.closest('li[data-id]'); if (!li) return;
    var w = registry.filter(function (x) { return x.workerId === li.getAttribute('data-id'); })[0]; if (!w) return;
    $('w-id').value = w.workerId; $('w-name').value = w.name; $('w-age').value = w.age; $('w-sex').value = w.sex || 'M';
    $('w-phone').value = w.phone || ''; $('w-village').value = w.village || ''; $('w-block').value = w.block || '';
    $('w-district').value = w.district || cfg.district; $('w-employer').value = w.employer || '';
    $('w-material').value = w.material; $('w-occupation').value = w.occupation; $('w-years').value = w.exposureYears; $('w-smoker').checked = !!w.smoker;
    cur.previousScore = typeof w.latestScore === 'number' ? w.latestScore : null;
    $('w-results').innerHTML = ''; $('w-search').value = '';
    msg($('w-msg'), T('m.loaded', { name: w.name }), 'ok');
  });

  ['w-name', 'w-age', 'w-years', 'w-district', 'w-material', 'w-occupation'].forEach(function (id) {
    ['input', 'change'].forEach(function (ev) { $(id).addEventListener(ev, function () { $(id).classList.remove('missing'); }); });
  });
  $('w-next').onclick = function () {
    var name = $('w-name').value.trim(), age = +$('w-age').value, years = $('w-years').value;
    // mark every missing / out-of-range required field in red and put the cursor on the first one
    var bad = [];
    if (!name) bad.push('w-name');
    if (!age || age < 14 || age > 100 || age % 1) bad.push('w-age');
    if (years === '' || +years < 0 || +years > 60) bad.push('w-years');
    ['w-district', 'w-material', 'w-occupation'].forEach(function (id) { if (!$(id).value) bad.push(id); });
    ['w-name', 'w-age', 'w-years', 'w-district', 'w-material', 'w-occupation'].forEach(function (id) { $(id).classList.toggle('missing', bad.indexOf(id) >= 0); });
    if (bad.length) { try { $(bad[0]).focus(); } catch (e) { /* ignore */ } }
    if (bad.indexOf('w-name') >= 0 || bad.indexOf('w-age') >= 0 || bad.indexOf('w-years') >= 0) return msg($('w-msg'), T('m.wNeed'), 'err');
    if (bad.length) return msg($('w-msg'), T('m.wSelect'), 'err');
    if (+years > age - 10) { $('w-years').classList.add('missing'); return msg($('w-msg'), T('m.yearsHigh'), 'err'); }
    var id = $('w-id').value.trim().toUpperCase().replace(/[^\w-]/g, '');
    if (!id) id = 'RJ-' + ($('w-district').value || cfg.district).slice(0, 3).toUpperCase() + '-' + Date.now().toString(36).toUpperCase();
    $('w-id').value = id;
    cur.worker = {
      workerId: id, name: name, age: age, sex: $('w-sex').value, phone: $('w-phone').value.trim(), village: $('w-village').value.trim(),
      block: $('w-block').value.trim(), district: $('w-district').value || cfg.district, employer: $('w-employer').value.trim(),
      material: $('w-material').value, occupation: $('w-occupation').value, exposureYears: +years, smoker: $('w-smoker').checked
    };
    show('symptoms');
  };
  $('sym-next').onclick = function () {
    cur.symptoms = Array.prototype.map.call(document.querySelectorAll('#sym-list input:checked'), function (c) { return c.value; });
    show('consent');
  };
  $('c-next').onclick = function () {
    if (!$('c-given').checked) return msg($('c-msg'), T('m.cNeed'), 'err');
    msg($('c-msg'), '');
    cur.consent = { given: true, by: $('c-by').value, at: new Date().toISOString() };
    cur.siteIndex = 0; cur.sites = []; openSite();
  };

  // ---------- recording ----------
  var rec = null, pendingResult = null;
  function openSite() {
    var i = cur.siteIndex;
    $('r-site').textContent = T('site.' + SITES[i]); $('r-count').textContent = T('r.of', { n: i + 1, t: SITES.length });
    SITES.forEach(function (_, k) { var d = $('dot-' + k); if (d) { d.setAttribute('fill', k === i ? '#b42318' : '#9aa7b5'); d.setAttribute('opacity', k === i ? '.85' : '.5'); } });
    $('r-timer').textContent = RECORD_SECONDS; $('r-level').style.width = '0';
    $('r-start').hidden = false; $('r-start').disabled = false; $('r-start').textContent = T('r.start'); $('r-start').className = 'btn big';
    $('r-retake').hidden = true; $('r-accept').hidden = true; msg($('r-quality'), '');
    pendingResult = null;
    show('record');
  }

  $('r-start').onclick = function () {
    if (rec) return stopRecording(false);
    msg($('r-quality'), T('m.micStart'));
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } })
      .then(function (stream) {
        var Ctx = window.AudioContext || window.webkitAudioContext, ctx = new Ctx();
        var src = ctx.createMediaStreamSource(stream), proc = ctx.createScriptProcessor(4096, 1, 1), chunks = [], t0 = Date.now();
        proc.onaudioprocess = function (e) {
          var d = e.inputBuffer.getChannelData(0); chunks.push(new Float32Array(d));
          var s = 0; for (var i = 0; i < d.length; i += 4) s += d[i] * d[i];
          var lvl = Math.min(100, Math.max(0, (20 * Math.log10(Math.sqrt(s / (d.length / 4)) + 1e-9) + 70) * 1.6));
          $('r-level').style.width = lvl + '%';
          var left = RECORD_SECONDS - Math.floor((Date.now() - t0) / 1000);
          $('r-timer').textContent = Math.max(0, left);
          if (left <= 0) stopRecording(false);
        };
        src.connect(proc); proc.connect(ctx.destination);
        rec = { ctx: ctx, stream: stream, proc: proc, chunks: chunks, sr: ctx.sampleRate };
        $('r-start').textContent = T('r.stop'); $('r-start').className = 'btn big rec';
        msg($('r-quality'), T('m.recording'));
      })
      .catch(function (e) { msg($('r-quality'), T('m.noMic', { e: e.message }), 'err'); });
  };

  function stopRecording(discard) {
    if (!rec) return;
    var r = rec; rec = null;
    try { r.proc.disconnect(); r.stream.getTracks().forEach(function (t) { t.stop(); }); r.ctx.close(); } catch (e) { /* ignore */ }
    if (discard) return;
    var n = r.chunks.reduce(function (a, c) { return a + c.length; }, 0), all = new Float32Array(n), o = 0;
    r.chunks.forEach(function (c) { all.set(c, o); o += c.length; });
    analyseAndShow(all, r.sr, false);
  }

  function analyseAndShow(samples, sr, demo) {
    msg($('r-quality'), T('m.recCheck'));
    setTimeout(function () {
      var result = A.analyze(samples, sr);
      var down = A.preprocess(samples, sr), wav = A.encodeWav(down, A.TARGET_SR);
      pendingResult = { site: SITES[cur.siteIndex] + (demo ? ' (demo sound)' : ''), analysis: result, wavBase64: b64(wav) };
      $('r-start').hidden = true; $('r-retake').hidden = false; $('r-accept').hidden = false;
      if (result.quality.ok) msg($('r-quality'), T('m.recGood', { d: result.quality.duration, snr: result.quality.snrDb }), 'ok');
      else msg($('r-quality'), T('m.recProblem', { issues: result.quality.issues.map(function (q) { return T('q.' + q); }).join(' · ') }), 'err');
      $('r-accept').textContent = result.quality.ok ? T('r.use') : T('r.keep');
    }, 30);
  }
  function b64(buf) {
    var bytes = new Uint8Array(buf), s = '', step = 0x8000;
    for (var i = 0; i < bytes.length; i += step) s += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
    return btoa(s);
  }
  $('r-retake').onclick = function () { openSite(); };
  $('r-accept').onclick = function () { cur.sites.push(pendingResult); nextSite(); };
  $('r-skip').onclick = function () { stopRecording(true); nextSite(); };
  function demoSound(abnormal) {
    stopRecording(true);
    var s = window.PMSynth.synth({ seconds: 15, seed: Date.now() % 1000, crackleRate: abnormal ? 5 : 0, harsh: abnormal ? 0.5 : 0 });
    analyseAndShow(s.samples, s.sampleRate, true);
  }
  $('r-demo-n').onclick = function (e) { e.preventDefault(); demoSound(false); };
  $('r-demo-c').onclick = function (e) { e.preventDefault(); demoSound(true); };
  function nextSite() {
    cur.siteIndex++;
    if (cur.siteIndex < SITES.length) openSite(); else showResult();
  }

  // ---------- result ----------
  function showResult(redraw) {
    var anomaly = A.combine(cur.sites.map(function (s) { return s.analysis; }));
    var w = cur.worker;
    cur.risk = R.score({ exposureYears: w.exposureYears, material: w.material, occupation: w.occupation, symptoms: cur.symptoms, smoker: w.smoker, anomaly: anomaly, previousScore: cur.previousScore });
    var r = cur.risk, b = r.breakdown, color = { 1: 'var(--t1)', 2: 'var(--t2)', 3: 'var(--t3)' }[r.tier];
    var hospList = null; try { hospList = JSON.parse(LS.getItem('pm-hospitals') || 'null'); } catch (e) { hospList = null; }
    var hosp = r.tier === 3 && window.PMHospitals ? window.PMHospitals.nearest(hospList || window.PMHospitals.defaults(), w.district, cur.location) : null;
    var demo = cur.sites.some(function (s) { return /demo/.test(s.site); });
    var dist = I.label('district', w.district, w.district);
    $('res-box').innerHTML =
      '<div class="head" style="background:' + color + '"><div class="lbl">' + T('tier') + ' ' + r.tier + ' · ' + esc(T('risk.' + r.tier)) + '</div><div class="score">' + r.score + '<span style="font-size:18px;opacity:.8"> / 100</span></div></div>' +
      '<div class="body"><div><b>' + esc(w.name) + '</b> · ' + esc(w.workerId) + '</div>' +
      '<p class="action">' + T('res.next') + ' ' + esc(T('act.' + r.tier)) + '</p>' +
      (r.tier === 3 && window.PMAmb ? '<button class="btn big amb" id="res-amb" type="button">' + esc(window.PMAmb.label()) + '</button>' : '') +
      '<button class="btn ghost" id="res-say" type="button">🔊 ' + esc(T('res.explain')) + '</button>' +
      (hosp ? '<div class="refer"><div class="refer-h">' + T('res.referTo') + '</div><b>' + esc(hosp.name) + '</b>' +
        '<div>' + esc(hosp.department || '') + (hosp.address ? ' · ' + esc(hosp.address) : '') + '</div>' +
        (hosp.phone ? '<div>' + T('res.phone') + ' <a href="tel:' + esc(hosp.phone) + '">' + esc(hosp.phone) + '</a></div>' : '') +
        '<div class="muted">' + (hosp.distanceKm !== undefined ? esc(T('res.km', { km: hosp.distanceKm })) + ' · ' : '') + esc(T('how.' + hosp.how)) + '</div>' +
        '<div class="muted">' + esc(T('res.then', { board: T('board', { d: dist }) })) + '</div></div>' : '') +
      '<table><tr><td>' + esc(T('res.exposure', { y: w.exposureYears, m: b.materialMult, o: b.occupationMult })) + '</td><td>' + b.exposure + '</td></tr>' +
      '<tr><td>' + T('res.symptoms') + '</td><td>' + b.symptoms + '</td></tr><tr><td>' + T('res.smoking') + '</td><td>' + b.smoking + '</td></tr>' +
      '<tr><td>' + esc(T('res.sounds', { a: anomaly === null ? T('res.norec') : T('res.anomaly', { a: anomaly.toFixed(2) }) })) + '</td><td>' + b.acoustic + '</td></tr></table>' +
      (r.reasons.length ? '<p class="muted">' + r.reasons.map(function (x) { return esc(I.reason(x)); }).join('<br>') + '</p>' : '') +
      (r.tier === 3 ? '<div class="notice">' + esc(T('res.n3')) + '</div>' : '') +
      (demo ? '<div class="notice">' + esc(T('res.demo')) + '</div>' : '') +
      '<div class="notice">' + esc(T('res.disc')) + '</div></div>';
    // Explain the result to the worker out loud, in the app's language (Sarvam voice when the server has the key).
    var sb = $('res-say');
    var resultText = function () {
      return cur.worker.name + '. ' + T('tier') + ' ' + r.tier + ', ' + T('risk.' + r.tier) + '. ' + T('res.next') + ' ' + T('act.' + r.tier) + '.' +
        (hosp ? ' ' + T('res.referTo') + ': ' + hosp.name + '.' : '');
    };
    window.PMResultText = resultText;
    if (sb) sb.onclick = function () {
      var text = resultText();
      sb.disabled = true;
      Promise.resolve(window.PMSpeak ? window.PMSpeak(text) : false).then(function (ok) {
        sb.disabled = false;
        if (ok === false) { sb.textContent = '🔇 ' + T('res.noVoice'); setTimeout(function () { sb.textContent = '🔊 ' + T('res.explain'); }, 4000); }
      });
    };
    var ab = $('res-amb');
    if (ab) ab.onclick = function () {
      window.PMAmb.start({
        clientId: cur.clientId, worker: cur.worker, risk: { score: cur.risk.score, tier: cur.risk.tier },
        screener: cfg.screener, camp: cfg.camp, location: cur.location || null, hospitalName: hosp ? hosp.name : null,
        reason: cur.symptoms.map(function (x) { return (R.SYMPTOMS[x] || {}).label || x; }).join(', ')
      });
    };
    if (!redraw) show('result');
  }
  function hosp0() {
    if (!cur.risk || cur.risk.tier !== 3 || !window.PMHospitals) return null;
    var list = null; try { list = JSON.parse(LS.getItem('pm-hospitals') || 'null'); } catch (e) { list = null; }
    var h = window.PMHospitals.nearest(list || window.PMHospitals.defaults(), cur.worker.district, cur.location);
    return h ? h.name : null;
  }
  $('res-save').onclick = function () {
    var s = {
      clientId: cur.clientId, takenAt: new Date().toISOString(), screener: cfg.screener, camp: cfg.camp, lang: I.lang,
      worker: cur.worker, symptoms: cur.symptoms, consent: cur.consent, sites: cur.sites, risk: cur.risk, location: cur.location || null,
      hospitalName: hosp0(), synced: false
    };
    idb.put('screenings', s).then(function () {
      var w = Object.assign({}, cur.worker, { latestScore: cur.risk.score, latestTier: cur.risk.tier, lastScreenedAt: s.takenAt });
      registry = []; return idb.put('workers', w);
    }).then(function () { show('home'); sync(); });
  };

  // ---------- start ----------
  if ('serviceWorker' in navigator && !window.PMPreview) navigator.serviceWorker.register('sw.js').catch(function () {});
  setWho();
  if (cfg) { show('home'); sync(); }
  else {
    // On the demo computer the server can hand over the settings from config.bat, so nobody has to fill the setup screen.
    fetch('/api/field/bootstrap').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
      .then(function (d) {
        if (d && d.key && d.screener && R.DISTRICTS.indexOf(d.district) >= 0) {
          saveCfg({ screener: d.screener, district: d.district, camp: d.camp || '', key: d.key, server: location.origin });
          show('home'); sync();
        } else openSetup(d || null);
      });
  }
})();
