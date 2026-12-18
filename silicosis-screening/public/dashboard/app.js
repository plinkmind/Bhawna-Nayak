/* Plinkmind Silicosis — registry & risk dashboard */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var R = window.PMRisk;
  var SS = window.PMSession || {
    getItem: function (k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
    setItem: function (k, v) { try { sessionStorage.setItem(k, v); } catch (e) { /* unavailable */ } },
    removeItem: function (k) { try { sessionStorage.removeItem(k); } catch (e) { /* unavailable */ } }
  };
  var P = window.PMPreview || null; // set only in the clickable preview build
  var token = SS.getItem('pm-token');
  var STATUS = { queued: 'Queued', scheduled: 'Scheduled', examined: 'Examined', confirmed: 'Confirmed silicosis', ruled_out: 'Ruled out' };

  function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function api(path, opts) {
    opts = opts || {};
    opts.headers = Object.assign({ Authorization: 'Bearer ' + token }, opts.body ? { 'Content-Type': 'application/json' } : {}, opts.headers || {});
    return fetch(path, opts).then(function (r) {
      if (r.status === 401) { logout(); throw new Error('Login required'); }
      if (!r.ok) return r.json().then(function (j) { throw new Error(j.error || r.status); });
      return (r.headers.get('content-type') || '').indexOf('json') >= 0 ? r.json() : r.blob();
    });
  }
  function tier(t, score) { return t ? '<span class="tier t' + t + '">T' + t + (score !== undefined ? ' · ' + score : '') + '</span>' : '—'; }
  function date(s) { return s ? s.slice(0, 10) : '—'; }
  function matLabel(k) { return (R.MATERIALS[k] || {}).label || k; }
  function occLabel(k) { return (R.OCCUPATIONS[k] || {}).label || k; }

  // ---------- auth ----------
  function logout() { token = null; SS.removeItem('pm-token'); $('app').hidden = true; $('login').hidden = false; }
  $('logout').onclick = logout;
  $('login-form').onsubmit = function (e) {
    e.preventDefault(); $('login-err').textContent = '';
    fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: $('login-pw').value }) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error); return j; }); })
      .then(function (j) { token = j.token; SS.setItem('pm-token', token); start(); })
      .catch(function (err) { $('login-err').textContent = err.message; });
  };



  // a red line on every page while Sarvam has no working key, so it is seen without opening Data & portal
  var skBannerAt = 0;
  function skBanner() {
    if (Date.now() - skBannerAt < 30000) return; skBannerAt = Date.now();
    api('/api/admin/sarvam-key').then(function (j) {
      var b = $('sk-banner');
      if (!b) { b = document.createElement('div'); b.id = 'sk-banner'; b.style.cssText = 'background:#fde8e6;color:#8a1c12;border:1px solid #f1b8b0;border-radius:8px;padding:10px 14px;margin:0 0 14px;cursor:pointer'; var main = document.querySelector('main'); main.insertBefore(b, main.firstChild); b.onclick = function () { go('data'); }; }
      var bad = j.status === 'refused' || j.status === 'no_credits' || j.status === 'none';
      b.hidden = !bad;
      if (bad) b.textContent = (j.status === 'no_credits' ? 'Sarvam AI credits are used up.' : j.status === 'none' ? 'No Sarvam AI key on the server.' : 'Sarvam AI refused the API key (403).') + ' Voice in the field app uses the browser instead. Click here to paste a valid key.';
    }).catch(function () { /* not logged in yet */ });
  }
  // ---------- Sarvam AI key ----------
  var SK_TEXT = {
    ok: ['ok', 'ACCEPTED by Sarvam: voice, read-aloud and translation work.'],
    refused: ['bad', 'REFUSED by Sarvam (403): the key is wrong, deleted or mistyped. Paste a valid key from dashboard.sarvam.ai below. Until then voice uses the browser\'s own speech recognition.'],
    no_credits: ['bad', 'Sarvam credits are used up (402). Add credits in the Sarvam dashboard (Billing). Until then voice uses the browser.'],
    none: ['bad', 'No key on the server. Paste one below. Until then voice uses the browser\'s own speech recognition.'],
    unchecked: ['warn', 'Not checked yet, or Sarvam gave an unexpected answer.'],
    unreachable: ['warn', 'Sarvam could not be reached from this computer (no internet, or a firewall).']
  };
  function skShow(j) {
    var t = SK_TEXT[j.status] || SK_TEXT.unchecked;
    $('sk-status').innerHTML = '<b style="color:' + (t[0] === 'ok' ? '#127a3a' : t[0] === 'bad' ? '#b42318' : '#9a6700') + '">' + esc(t[1]) + '</b>' +
      (j.detail ? '<br><span class="muted">Sarvam said: ' + esc(j.detail) + '</span>' : '') +
      '<br><span class="muted">Key in use: ' + esc(j.key || '(none)') + (j.from ? ' · from ' + esc(j.from) : '') + (j.at ? ' · checked ' + esc(String(j.at).slice(11, 19)) : '') + '</span>';
  }
  function skLoad(check) {
    $('sk-status').textContent = 'Checking with Sarvam…';
    api('/api/admin/sarvam-key' + (check ? '?check=1' : '')).then(skShow).catch(function (e) { $('sk-status').textContent = e.message; });
  }
  if ($('sk-form')) {
    $('sk-check').onclick = function () { skLoad(true); };
    $('sk-form').onsubmit = function (e) {
      e.preventDefault();
      var k = $('sk-key').value.trim(); if (!k) return;
      $('sk-msg').textContent = 'Testing the key with Sarvam…';
      fetch('/api/admin/sarvam-key', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ key: k }) })
        .then(function (r) { return r.json(); })
        .then(function (j) {
          if (j.status === 'ok') { $('sk-key').value = ''; $('sk-msg').innerHTML = '<b style="color:#127a3a">Sarvam accepted the key. It is in use now' + (j.saved ? ' and kept in ' + esc(j.saved) : '') + '.</b>'; skLoad(false); }
          else $('sk-msg').innerHTML = '<b style="color:#b42318">Not used: ' + esc((SK_TEXT[j.status] || [0, j.error || 'refused'])[1]) + '</b>' + (j.detail ? '<br>Sarvam said: ' + esc(j.detail) : '') + (j.error ? '<br>' + esc(j.error) : '');
        }).catch(function (e2) { $('sk-msg').textContent = e2.message; });
    };
  }

  // ---------- routing ----------
  var views = ['overview', 'registry', 'referrals', 'ambulance', 'hospitals', 'data'];
  var current = 'overview';
  function go(v) { try { history.replaceState(null, '', '#' + v); } catch (e) { /* preview frame */ } route(v); }
  function route(want) {
    var v = typeof want === 'string' ? want : (location.hash || '#' + current).slice(1); if (views.indexOf(v) < 0) v = 'overview';
    current = v;
    views.forEach(function (n) { $('v-' + n).hidden = n !== v; });
    document.querySelectorAll('.side nav a').forEach(function (a) { a.classList.toggle('on', a.getAttribute('data-view') === v); });
    ({ overview: loadOverview, registry: loadWorkers, referrals: loadRefs, ambulance: loadAmb, hospitals: loadHospitals, data: function () { loadData(); skLoad(false); } })[v]();
    skBanner();
  }
  window.addEventListener('hashchange', function () { route(); });
  document.querySelectorAll('.side nav a').forEach(function (a) {
    a.addEventListener('click', function (e) { e.preventDefault(); go(a.getAttribute('data-view')); });
  });
  window.addEventListener('message', function (e) { if (e.data === 'pm-refresh' && token) { route(current); refreshPill(); } });

  var dOpts = '<option value="">All districts</option>' + R.DISTRICTS.map(function (d) { return '<option>' + d + '</option>'; }).join('');
  $('f-district').innerHTML = dOpts; $('rf-district').innerHTML = dOpts;

  // ---------- overview ----------
  function loadOverview() {
    api('/api/stats').then(function (s) {
      $('ov-time').textContent = 'Updated ' + new Date().toLocaleString();
      $('nav-ref').textContent = s.refByStatus.queued || '';
      var pct = function (n) { return s.workers ? Math.round(n / s.workers * 100) : 0; };
      $('kpis').innerHTML = [
        ['', s.workers, 'Workers screened'],
        ['', s.screenings30d, 'Screenings, last 30 days'],
        ['red', s.byTier[3], 'High risk (tier 3) · ' + pct(s.byTier[3]) + '%'],
        ['amber', s.openReferrals, 'Open board referrals'],
        ['', s.confirmed, 'Confirmed by board']
      ].map(function (k) { return '<div class="kpi ' + k[0] + '"><div class="v">' + k[1] + '</div><div class="l">' + k[2] + '</div></div>'; }).join('');

      var t = s.byTier, tot = (t[1] + t[2] + t[3]) || 1;
      $('tierbar').innerHTML = '<div class="stack">' + [1, 2, 3].map(function (k) {
        return t[k] ? '<div class="bg' + k + '" style="width:' + (t[k] / tot * 100) + '%">' + t[k] + '</div>' : '';
      }).join('') + '</div><div class="legend"><span><i class="bg1"></i>Low</span><span><i class="bg2"></i>Moderate · re-screen 3 months</span><span><i class="bg3"></i>High · board referral</span></div>';

      var max = Math.max.apply(null, s.weekly.map(function (w) { return w.count; }).concat([1]));
      $('weekly').innerHTML = s.weekly.length ? '<div class="cols">' + s.weekly.map(function (w) {
        return '<div class="c" title="Week of ' + w.week + '"><b>' + w.count + '</b><div style="height:' + (w.count / max * 100) + '%"></div>' + w.week.slice(5) + '</div>';
      }).join('') + '</div>' : '<p class="muted">No screenings yet.</p>';

      var dmax = Math.max.apply(null, s.byDistrict.map(function (d) { return d.workers; }).concat([1]));
      $('districts').innerHTML = '<div class="drow muted" style="font-size:11px;text-transform:uppercase;letter-spacing:.06em"><span>District</span><span>Workers by tier</span><span class="n">High</span><span class="n r">Open referrals</span></div>' +
        s.byDistrict.map(function (d) {
          var w = d.workers / dmax * 100;
          return '<div class="drow"><a href="#registry" data-district="' + esc(d.district) + '"><b>' + esc(d.district) + '</b></a>' +
            '<div class="stack" style="width:' + w + '%">' + [1, 2, 3].map(function (k) { var n = d['t' + k]; return n ? '<div class="bg' + k + '" style="width:' + (n / d.workers * 100) + '%" title="Tier ' + k + ': ' + n + '"></div>' : ''; }).join('') + '</div>' +
            '<span class="n"><b>' + d.t3 + '</b> / ' + d.workers + '</span><span class="n r">' + d.openReferrals + '</span></div>';
        }).join('');
      $('districts').querySelectorAll('[data-district]').forEach(function (a) { a.onclick = function (e) { e.preventDefault(); $('f-district').value = a.getAttribute('data-district'); $('f-tier').value = ''; go('registry'); }; });

      var rs = s.refByStatus;
      $('funnel').innerHTML = '<div class="funnel">' + Object.keys(STATUS).map(function (k) { return '<div><b>' + (rs[k] || 0) + '</b><span>' + STATUS[k] + '</span></div>'; }).join('') + '</div>';
    }).catch(function () {});
  }

  // ---------- registry ----------
  var wTimer;
  ['f-q', 'f-district', 'f-tier'].forEach(function (id) { $(id).addEventListener('input', function () { clearTimeout(wTimer); wTimer = setTimeout(loadWorkers, 200); }); });
  function loadWorkers() {
    var qs = new URLSearchParams({ q: $('f-q').value, district: $('f-district').value, tier: $('f-tier').value });
    api('/api/workers?' + qs).then(function (list) {
      $('tbl-workers').innerHTML = '<tr><th>Risk</th><th>Worker</th><th>Village · District</th><th>Work</th><th class="num">Years</th><th>Mine / employer</th><th>Last screened</th><th class="num">Visits</th></tr>' +
        list.map(function (w) {
          return '<tr class="click" data-id="' + esc(w.workerId) + '"><td>' + tier(w.latestTier, w.latestScore) + '</td><td><b>' + esc(w.name) + '</b><div class="muted">' + esc(w.workerId) + ' · ' + esc(w.age) + w.sex + '</div></td>' +
            '<td>' + esc(w.village) + '<div class="muted">' + esc(w.block) + ', ' + esc(w.district) + '</div></td><td>' + esc(occLabel(w.occupation)) + '<div class="muted">' + esc(matLabel(w.material)) + '</div></td>' +
            '<td class="num">' + w.exposureYears + '</td><td>' + esc(w.employer) + '</td><td>' + date(w.lastScreenedAt) + '</td><td class="num">' + (w.screeningCount || 0) + '</td></tr>';
        }).join('') + (list.length ? '' : '<tr><td colspan="8" class="muted">No workers match.</td></tr>');
      bindRows('tbl-workers');
    }).catch(function () {});
  }
  function bindRows(id) {
    $(id).querySelectorAll('tr[data-id]').forEach(function (tr) { tr.onclick = function (e) { if (e.target.closest('select,button,input,a')) return; openWorker(tr.getAttribute('data-id')); }; });
  }
  $('exp-workers').onclick = function () { download('/api/export/workers.csv', 'silicosis-registry.csv'); };
  $('exp-dataset').onclick = function () { download('/api/export/dataset.csv', 'acoustic-dataset.csv'); };
  function download(path, name) {
    if (P) return api(path).then(function (blob) { return blob.text(); }).then(function (text) { P.showCsv(document, name, text); });
    api(path).then(function (blob) { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000); });
  }

  // ---------- referrals ----------
  ['rf-status', 'rf-district'].forEach(function (id) { $(id).addEventListener('input', loadRefs); });
  // ---------- ambulance ----------
  var AMB = { requested: 'Requested', dispatched: 'Ambulance on the way', picked_up: 'Picked up', at_hospital: 'At the hospital', closed: 'Closed', cancelled: 'Cancelled' };
  var ambTimer = null;
  function agoText(iso) {
    if (!iso) return '—';
    var s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
    return s < 60 ? s + ' s ago' : s < 3600 ? Math.round(s / 60) + ' min ago' : date(iso) + ' ' + iso.slice(11, 16);
  }
  function loadAmb() {
    clearTimeout(ambTimer);
    var all = $('af-show').value === 'all';
    api('/api/ambulances').then(function (list) {
      if (!all) list = list.filter(function (a) { return a.active; });
      $('tbl-amb').innerHTML = '<tr><th>Trip</th><th>Worker</th><th>Take to</th><th>Live location</th><th>Status</th><th>Vehicle</th><th></th></tr>' +
        list.map(function (a) {
          var w = a.worker || {}, loc = a.location, stale = a.active && loc && Date.now() - Date.parse(loc.at) > 60000;
          return '<tr><td class="nowrap"><b>' + esc(a.id) + '</b><div class="muted">' + esc(agoText(a.createdAt)) + '</div>' + (a.referralId ? '<div class="muted">' + esc(a.referralId) + '</div>' : '') + '</td>' +
            '<td><span class="click" data-w="' + esc(w.workerId) + '">' + esc(w.name) + '</span> ' + tier(a.risk && a.risk.tier, a.risk && a.risk.score) +
              '<div class="muted">' + esc([w.workerId, w.village, w.district].filter(Boolean).join(' · ')) + '</div><div class="muted">' + esc((a.screener || '') + (a.camp ? ' · ' + a.camp : '')) + '</div></td>' +
            '<td>' + (a.hospital ? esc(a.hospital.name) + (a.hospital.phone ? '<div class="muted">' + esc(a.hospital.phone) + '</div>' : '') : '—') + '</td>' +
            '<td class="nowrap">' + (loc ? '<span class="' + (stale ? 'urgent' : '') + '">' + esc(agoText(loc.at)) + '</span><div class="muted">±' + esc(loc.accuracy) + ' m · ' + esc(a.track.length) + ' points</div>' +
              '<a href="https://maps.google.com/?q=' + loc.lat + ',' + loc.lng + '" target="_blank" rel="noopener">Google Maps</a>' : '<span class="muted">No GPS yet</span>') + '</td>' +
            '<td><select data-amb="' + esc(a.id) + '">' + Object.keys(AMB).map(function (k) { return '<option value="' + k + '"' + (k === a.status ? ' selected' : '') + '>' + AMB[k] + '</option>'; }).join('') + '</select></td>' +
            '<td><input data-veh="' + esc(a.id) + '" value="' + esc(a.vehicle || '') + '" placeholder="e.g. RJ-34 108 0042" size="14"></td>' +
            '<td>' + (a.token ? '<button class="btn small ghost" data-map="' + esc(a.token) + '">Live map</button>' : '') + '</td></tr>';
        }).join('') + (list.length ? '' : '<tr><td colspan="7" class="muted">' + (all ? 'No ambulance trips yet.' : 'No ambulance trip going on now.') + '</td></tr>');
      $('amb-updated').textContent = 'Updated ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      $('tbl-amb').querySelectorAll('select[data-amb]').forEach(function (sel) {
        sel.onchange = function () { api('/api/ambulances/' + encodeURIComponent(sel.getAttribute('data-amb')), { method: 'PATCH', body: JSON.stringify({ status: sel.value, note: 'Status set from dashboard' }) }).then(loadAmb); };
      });
      $('tbl-amb').querySelectorAll('input[data-veh]').forEach(function (inp) {
        inp.onchange = function () { api('/api/ambulances/' + encodeURIComponent(inp.getAttribute('data-veh')), { method: 'PATCH', body: JSON.stringify({ vehicle: inp.value }) }).then(loadAmb); };
      });
      $('tbl-amb').querySelectorAll('button[data-map]').forEach(function (b) { b.onclick = function () { window.open('/track/' + b.getAttribute('data-map'), '_blank', 'noopener'); }; });
      $('tbl-amb').querySelectorAll('[data-w]').forEach(function (el) { el.onclick = function () { openWorker(el.getAttribute('data-w')); }; });
      ambPill(list);
    }).catch(function () {});
    // Live: refresh every 10 s while this page is open (not while someone is typing a vehicle number).
    ambTimer = setTimeout(function () {
      if (current === 'ambulance' && !(document.activeElement && document.activeElement.hasAttribute && document.activeElement.hasAttribute('data-veh'))) loadAmb();
      else if (current === 'ambulance') ambTimer = setTimeout(loadAmb, 10000);
    }, 10000);
  }
  $('af-show').onchange = loadAmb;
  function ambPill(list) {
    var n = (list || []).filter(function (a) { return a.active; }).length;
    $('nav-amb').textContent = n || '';
  }

  function loadRefs() {
    var st = $('rf-status').value, qs = new URLSearchParams({ district: $('rf-district').value });
    if (st && st !== 'all') qs.set('status', st);
    api('/api/referrals?' + qs).then(function (list) {
      if (!st) list = list.filter(function (r) { return r.status !== 'confirmed' && r.status !== 'ruled_out'; });
      $('tbl-refs').innerHTML = '<tr><th>Referral</th><th>Worker</th><th>Refer to hospital</th><th class="num">Current risk</th><th>Created</th><th>Status</th><th>Appointment</th><th>Report</th></tr>' +
        list.map(function (r) {
          return '<tr class="click" data-id="' + esc(r.workerId) + '"><td class="nowrap"><b>' + esc(r.id) + '</b>' + (r.priority === 'urgent' ? '<div class="urgent">URGENT</div>' : '') + '</td>' +
            '<td>' + esc(r.workerName) + '<div class="muted">' + esc(r.workerId) + ' · ' + esc(r.village) + '</div></td><td>' + hospLine(r.hospital) + '<div class="muted">' + esc(r.board.replace('District Pneumoconiosis Board, ', 'Board: ')) + '</div></td>' +
            '<td class="num">' + tier(r.latestTier, r.latestScore) + '</td><td class="nowrap">' + date(r.createdAt) + '</td>' +
            '<td><select data-ref="' + esc(r.id) + '">' + Object.keys(STATUS).map(function (k) { return '<option value="' + k + '"' + (k === r.status ? ' selected' : '') + '>' + STATUS[k] + '</option>'; }).join('') + '</select></td>' +
            '<td><input type="date" data-appt="' + esc(r.id) + '" value="' + esc(r.appointmentDate || '') + '"></td><td class="nowrap"><button class="btn small ghost" data-report="' + esc(r.id) + '">Report</button> <button class="btn small ghost" data-letter="' + esc(r.id) + '" title="For the worker, in their language">Worker letter</button></td></tr>';
        }).join('') + (list.length ? '' : '<tr><td colspan="8" class="muted">No referrals here.</td></tr>');
      bindRows('tbl-refs');
      $('tbl-refs').querySelectorAll('button[data-report]').forEach(function (b) { b.onclick = function () { openReport(b.getAttribute('data-report')); }; });
      $('tbl-refs').querySelectorAll('button[data-letter]').forEach(function (b) { b.onclick = function () { openLetter(b.getAttribute('data-letter')); }; });
      $('tbl-refs').querySelectorAll('select[data-ref]').forEach(function (s) {
        s.onchange = function () { patchRef(s.getAttribute('data-ref'), { status: s.value, note: 'Status set from dashboard' }).then(loadRefs); };
      });
      $('tbl-refs').querySelectorAll('input[data-appt]').forEach(function (inp) {
        inp.onchange = function () {
          var row = inp.closest('tr'), sel = row.querySelector('select');
          patchRef(inp.getAttribute('data-appt'), { appointmentDate: inp.value, status: sel.value === 'queued' ? 'scheduled' : sel.value, note: 'Appointment ' + inp.value }).then(loadRefs);
        };
      });
    }).catch(function () {});
  }
  function reportHref(id) { return '/report/' + encodeURIComponent(id) + '?t=' + token; }
  function openLetter(id) {
    if (P) { alert('The worker letter needs the server (it is translated by Sarvam AI). Run start.bat.'); return; }
    window.open('/letter/' + encodeURIComponent(id) + '?t=' + encodeURIComponent(token), '_blank', 'noopener');
  }
  function openReport(id) { if (P) P.showReport(document, id); else window.open(reportHref(id), '_blank', 'noopener'); }
  function hospLine(h) { return h ? esc(h.name) + (h.distanceKm !== null && h.distanceKm !== undefined ? ' · ~' + h.distanceKm + ' km' : '') : '<span class="muted">not set</span>'; }
  function patchRef(id, body) { return api('/api/referrals/' + encodeURIComponent(id), { method: 'PATCH', body: JSON.stringify(body) }); }

  // ---------- hospitals ----------
  var hospList = [];
  $('h-district').innerHTML = R.DISTRICTS.map(function (d) { return '<option>' + d + '</option>'; }).join('');
  function loadHospitals() {
    api('/api/hospitals').then(function (list) {
      hospList = list;
      $('tbl-hosp').innerHTML = '<tr><th>Hospital</th><th>District</th><th>Department</th><th>Phone</th><th>Location</th><th></th></tr>' +
        list.map(function (h) {
          return '<tr><td><b>' + esc(h.name) + '</b><div class="muted">' + esc(h.type) + (h.boardSite ? ' · Pneumoconiosis Board' : '') + (h.active === false ? ' · <b>inactive</b>' : '') + '</div>' +
            (h.note ? '<div class="muted" style="font-size:12px">' + esc(h.note) + '</div>' : '') + '</td><td>' + esc(h.district) + '</td><td>' + esc(h.department) + '</td><td class="nowrap">' + esc(h.phone || '—') + '</td>' +
            '<td class="nowrap">' + (typeof h.lat === 'number' ? h.lat.toFixed(3) + ', ' + h.lng.toFixed(3) : '<span class="muted">not set</span>') + '</td>' +
            '<td class="nowrap"><button class="btn small ghost" data-edit="' + esc(h.id) + '">Edit</button> <button class="btn small ghost" data-del="' + esc(h.id) + '">Delete</button></td></tr>';
        }).join('');
      $('tbl-hosp').querySelectorAll('[data-edit]').forEach(function (b) { b.onclick = function () { editHospital(b.getAttribute('data-edit')); }; });
      $('tbl-hosp').querySelectorAll('[data-del]').forEach(function (b) {
        b.onclick = function () {
          if (b.textContent !== 'Confirm delete') { b.textContent = 'Confirm delete'; return; }
          api('/api/hospitals/' + encodeURIComponent(b.getAttribute('data-del')), { method: 'DELETE' }).then(loadHospitals);
        };
      });
    }).catch(function () {});
  }
  function editHospital(id) {
    var h = hospList.filter(function (x) { return x.id === id; })[0] || { type: 'District hospital', department: 'Chest / TB OPD', active: true };
    $('h-id').value = h.id || ''; $('h-name').value = h.name || ''; $('h-type').value = h.type || ''; $('h-district').value = h.district || R.DISTRICTS[0];
    $('h-address').value = h.address || ''; $('h-phone').value = h.phone || ''; $('h-dept').value = h.department || '';
    $('h-lat').value = typeof h.lat === 'number' ? h.lat : ''; $('h-lng').value = typeof h.lng === 'number' ? h.lng : '';
    $('h-board').checked = !!h.boardSite; $('h-active').checked = h.active !== false;
    $('h-form-title').textContent = h.id ? 'Edit hospital' : 'Add hospital'; $('h-msg').textContent = '';
    $('h-form').hidden = false; $('h-name').focus();
  }
  $('h-add').onclick = function () { editHospital(null); };
  $('h-cancel').onclick = function () { $('h-form').hidden = true; };
  $('h-form').onsubmit = function (e) {
    e.preventDefault();
    var body = { id: $('h-id').value || undefined, name: $('h-name').value, type: $('h-type').value, district: $('h-district').value, address: $('h-address').value,
      phone: $('h-phone').value, department: $('h-dept').value, lat: $('h-lat').value, lng: $('h-lng').value, boardSite: $('h-board').checked, active: $('h-active').checked, note: '' };
    api('/api/hospitals', { method: 'POST', body: JSON.stringify(body) }).then(function () { $('h-form').hidden = true; loadHospitals(); })
      .catch(function (err) { $('h-msg').textContent = err.message; });
  };

  // ---------- data & portal ----------
  function loadData() {
    api('/api/stats').then(function (s) {
      var p = s.portal;
      $('portal-box').innerHTML = '<p>Mode: <b>' + (p.mode === 'live' ? 'Live' : 'Mock (no portal address configured)') + '</b></p>' +
        '<p>Messages delivered: <b>' + p.delivered + '</b> · waiting / failed: <b>' + p.pending + '</b></p>' +
        '<p class="muted">Each screening, referral and board result is sent to the state silicosis certification portal. Set <code>PORTAL_URL</code> and <code>PORTAL_TOKEN</code> on the server once the department provides API access.</p>' +
        (p.mode === 'live' ? '<button class="btn ghost" id="portal-retry">Retry failed now</button>' : '');
      if ($('portal-retry')) $('portal-retry').onclick = function () { api('/api/portal/retry', { method: 'POST' }).then(loadData); };
      $('label-count').textContent = (s.refByStatus.confirmed || 0) + ' confirmed and ' + (s.refByStatus.ruled_out || 0) + ' ruled-out board results available as labels.';
    });
    var C = R.CONFIG;
    $('rules').innerHTML = '<table class="tbl"><tr><th>Component</th><th>How it is scored</th></tr>' +
      '<tr><td>Exposure</td><td>Up to ' + C.exposureMaxPts + ' points for years in mining (full at ' + C.exposureYearsCap + ' years), × stone type (' + Object.keys(R.MATERIALS).map(function (k) { return R.MATERIALS[k].label + ' ' + R.MATERIALS[k].mult; }).join(', ') + '), × work done (' + Object.keys(R.OCCUPATIONS).map(function (k) { return R.OCCUPATIONS[k].label + ' ' + R.OCCUPATIONS[k].mult; }).join(', ') + '). Capped at ' + C.exposureCapPts + '.</td></tr>' +
      '<tr><td>Symptoms</td><td>' + Object.keys(R.SYMPTOMS).map(function (k) { return R.SYMPTOMS[k].label + ' +' + R.SYMPTOMS[k].pts; }).join(', ') + '. Capped at ' + C.symptomCapPts + '. Smoking +' + C.smokerPts + '.</td></tr>' +
      '<tr><td>Chest sounds</td><td>Acoustic anomaly (0–1, worst recorded site) × ' + C.acousticMaxPts + ' points.</td></tr>' +
      '<tr><td>Tiers</td><td>Tier 3 at ' + C.tiers.high + '+ (board referral), tier 2 at ' + C.tiers.moderate + '+ (re-screen in 3 months). Also tier 3 if anomaly ≥ ' + C.acousticEscalation.anomaly + ' with ' + C.acousticEscalation.minYears + '+ years of exposure. One tier up if the score rose ' + C.riseEscalationPts + '+ points since the last screening.</td></tr></table>' +
      '<p class="muted" style="margin-top:10px">Weights are a starting point for the pilot and should be re-set with the department\'s medical experts and board outcome data. They live in <code>public/lib/risk.js</code>.</p>';
  }

  // ---------- worker drawer ----------
  function closeDrawer() { $('drawer').hidden = true; $('drawer-bg').hidden = true; }
  $('drawer-bg').onclick = closeDrawer;
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeDrawer(); });

  function spark(scr) {
    var pts = scr.slice().reverse(); if (pts.length < 2) return '';
    var W = 560, H = 70, step = W / (pts.length - 1);
    var y = function (v) { return H - 6 - (v / 100) * (H - 12); };
    var line = pts.map(function (s, i) { return (i ? 'L' : 'M') + (i * step).toFixed(1) + ' ' + y(s.risk.score).toFixed(1); }).join(' ');
    return '<svg class="spark" viewBox="-6 0 ' + (W + 12) + ' ' + H + '" width="100%" height="' + H + '">' +
      '<rect x="-6" y="' + y(100) + '" width="' + (W + 12) + '" height="' + (y(R.CONFIG.tiers.high) - y(100)) + '" fill="#b42318" opacity=".07"/>' +
      '<path d="' + line + '" fill="none" stroke="#2b5079" stroke-width="2.5"/>' +
      pts.map(function (s, i) { return '<circle cx="' + i * step + '" cy="' + y(s.risk.score) + '" r="4.5" fill="' + ['', '#2f7d4f', '#c48a1c', '#b42318'][s.risk.tier] + '"><title>' + date(s.takenAt) + ': ' + s.risk.score + '</title></circle>'; }).join('') + '</svg>';
  }

  function openWorker(id) {
    api('/api/workers/' + encodeURIComponent(id)).then(function (d) {
      var w = d.worker;
      var html = '<button class="x" aria-label="Close">×</button><div class="eyebrow">Worker ' + esc(w.workerId) + '</div><h1>' + esc(w.name) + '</h1>' +
        '<div style="margin:8px 0">' + tier(w.latestTier, w.latestScore) + ' &nbsp;<a class="btn small ghost" id="passport-link" target="_blank" rel="noopener" href="/passport/' + encodeURIComponent(w.workerId) + '?t=' + token + '">Health passport ↗</a></div>' +
        '<dl class="dl"><dt>Age / sex</dt><dd>' + esc(w.age) + ' / ' + esc(w.sex) + '</dd><dt>Village</dt><dd>' + esc(w.village) + ', ' + esc(w.block) + ', ' + esc(w.district) + '</dd>' +
        '<dt>Mobile</dt><dd>' + esc(w.phone || '—') + '</dd><dt>Mine / employer</dt><dd>' + esc(w.employer) + '</dd><dt>Work</dt><dd>' + esc(occLabel(w.occupation)) + ' · ' + esc(matLabel(w.material)) + '</dd>' +
        '<dt>Exposure</dt><dd>' + w.exposureYears + ' years' + (w.smoker ? ' · smoker' : '') + '</dd></dl>';
      if (d.referrals.length) {
        html += '<h2>Referrals</h2>' + d.referrals.map(function (r) {
          return '<div class="scr"><div class="scr-head"><b>' + esc(r.id) + '</b><span class="st ' + r.status + '">' + STATUS[r.status] + '</span></div>' +
            '<div style="margin-top:6px"><b>Consultation:</b> ' + hospLine(r.hospital) + (r.hospital && r.hospital.phone ? ' · ' + esc(r.hospital.phone) : '') + '</div>' +
            '<div class="muted">' + esc(r.board) + (r.appointmentDate ? ' · appointment ' + esc(r.appointmentDate) : '') + '</div>' +
            '<div class="ref-edit"><button class="btn small" data-report="' + esc(r.id) + '">Referral report</button> <button class="btn small ghost" data-letter="' + esc(r.id) + '">Worker letter</button>' +
            '<select data-hosp="' + esc(r.id) + '" aria-label="Change hospital"><option value="">Change hospital…</option></select></div>' +
            '<div class="muted" style="font-size:12px;margin-top:6px">' + r.history.map(function (h) { return date(h.at) + ' · ' + esc(STATUS[h.status] || h.status) + (h.note ? ' — ' + esc(h.note) : ''); }).join('<br>') + '</div></div>';
        }).join('');
      } else if (w.latestTier === 3) html += '<div class="notice">High risk without an open referral.</div>';
      html += '<h2>Risk over time</h2>' + (spark(d.screenings) || '<p class="muted">One screening so far.</p>');
      html += '<h2>Screenings</h2>' + d.screenings.map(function (s) {
        var b = s.risk.breakdown;
        return '<div class="scr"><div class="scr-head"><div><b>' + date(s.takenAt) + '</b> <span class="muted">· ' + esc(s.camp) + ' · ' + esc(s.screener) + '</span></div>' + tier(s.risk.tier, s.risk.score) + '</div>' +
          '<div class="muted" style="font-size:12px;margin-top:4px">Exposure ' + b.exposure + ' + symptoms ' + b.symptoms + ' + smoking ' + b.smoking + ' + chest sounds ' + b.acoustic +
          (s.symptoms.length ? ' · reported: ' + s.symptoms.map(function (k) { return (R.SYMPTOMS[k] || {}).label || k; }).join(', ') : '') + '</div>' +
          (s.risk.reasons.length ? '<div class="muted" style="font-size:12px">' + s.risk.reasons.map(esc).join(' · ') + '</div>' : '') +
          s.sites.map(function (site) {
            var a = site.analysis || {}, f = a.features || {}, q = a.quality || {};
            return '<div style="margin-top:10px"><b style="font-size:13px">' + esc(site.site) + '</b> ' + (q.ok ? '' : '<span class="urgent">poor quality</span>') +
              (site.audio ? '<audio controls preload="none" src="' + (P ? P.audioUrl(site.audio) : '/recordings/' + encodeURIComponent(site.audio) + '?t=' + token) + '"></audio>' : '') +
              '<div class="feat"><div><span>Anomaly</span> ' + (a.anomaly === null || a.anomaly === undefined ? '—' : a.anomaly.toFixed(2)) + '</div><div><span>Crackles/breath</span> ' + (f.cracklesPerCycle !== undefined ? f.cracklesPerCycle : '—') + '</div>' +
              '<div><span>Wheeze</span> ' + (f.wheezeRatio !== undefined ? f.wheezeRatio : '—') + '</div><div><span>Hi/lo band</span> ' + (f.hfRatio !== undefined ? f.hfRatio : '—') + '</div>' +
              '<div><span>Breaths/min</span> ' + (f.respRate || '—') + '</div><div><span>SNR</span> ' + (q.snrDb !== undefined ? q.snrDb + ' dB' : '—') + '</div></div></div>';
          }).join('') + '</div>';
      }).join('');
      html += '<h2>Portal sync</h2><div class="muted" style="font-size:12px">' + (d.portal.map(function (m) { return date(m.createdAt) + ' · ' + esc(m.type) + ' · ' + esc(m.status) + (m.error ? ' (' + esc(m.error) + ')' : ''); }).join('<br>') || 'Nothing sent') + '</div>';
      $('drawer').innerHTML = html; $('drawer').hidden = false; $('drawer-bg').hidden = false; $('drawer').scrollTop = 0;
      $('drawer').querySelector('.x').onclick = closeDrawer;
      if (P) $('passport-link').onclick = function (e) { e.preventDefault(); P.showPassport(document, w.workerId); };
      $('drawer').querySelectorAll('button[data-report]').forEach(function (b) { b.onclick = function () { openReport(b.getAttribute('data-report')); }; });
      $('drawer').querySelectorAll('button[data-letter]').forEach(function (b) { b.onclick = function () { openLetter(b.getAttribute('data-letter')); }; });
      var hs = $('drawer').querySelectorAll('select[data-hosp]');
      if (hs.length) api('/api/hospitals').then(function (list) {
        hs.forEach(function (sel) {
          sel.innerHTML += list.filter(function (h) { return h.active !== false; }).map(function (h) { return '<option value="' + esc(h.id) + '">' + esc(h.name) + ' (' + esc(h.district) + ')</option>'; }).join('');
          sel.onchange = function () { if (sel.value) patchRef(sel.getAttribute('data-hosp'), { hospitalId: sel.value }).then(function () { openWorker(w.workerId); }); };
        });
      });
    });
  }

  function refreshPill() {
    api('/api/stats').then(function (s) { $('nav-ref').textContent = s.refByStatus.queued || ''; }).catch(function () {});
    api('/api/ambulances').then(ambPill).catch(function () {});
  }
  setInterval(function () { if (token) api('/api/ambulances').then(ambPill).catch(function () {}); }, 20000);
  function start() {
    $('login').hidden = true; $('app').hidden = false;
    if (P) $('open-field').hidden = true;
    route(); refreshPill();
  }
  if (token) start(); else logout();
})();
