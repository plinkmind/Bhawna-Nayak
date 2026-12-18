/* In-browser stand-in for server.js, used only by the clickable preview (dist/preview). Same rules, data kept in memory. */
(function () {
  'use strict';
  var R = window.PMRisk, A = window.PMAcoustic, H = window.PMHospitals;
  var db, audio = {}, fieldMem, listeners = [];

  function rid(p, n) { var a = new Uint8Array(n); crypto.getRandomValues(a); return p + Array.prototype.map.call(a, function (b) { return b.toString(16).padStart(2, '0'); }).join('').toUpperCase(); }
  function str(v, max) { return (v === undefined || v === null ? '' : String(v)).trim().slice(0, max || 120); }
  function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var CLOSED = ['confirmed', 'ruled_out'];

  function cleanWorker(w) {
    return {
      workerId: str(w.workerId, 40).toUpperCase(), name: str(w.name, 80), age: Math.max(0, Math.min(100, Number(w.age) || 0)),
      sex: ['M', 'F', 'O'].indexOf(w.sex) >= 0 ? w.sex : 'O', phone: str(w.phone, 15).replace(/[^\d+]/g, ''),
      village: str(w.village, 80), block: str(w.block, 80), district: R.DISTRICTS.indexOf(w.district) >= 0 ? w.district : '',
      employer: str(w.employer, 120), material: R.MATERIALS[w.material] ? w.material : 'other',
      occupation: R.OCCUPATIONS[w.occupation] ? w.occupation : 'loader',
      exposureYears: Math.max(0, Math.min(60, Number(w.exposureYears) || 0)), smoker: !!w.smoker
    };
  }
  function outbox(type, worker, data) {
    db.portalOutbox.push({ id: rid('MSG-', 5), workerId: worker.workerId, type: type, status: 'delivered', createdAt: new Date().toISOString(), deliveredAt: new Date().toISOString(), note: 'mock mode' });
    void data;
  }

  function cleanLocation(l) {
    if (!l || typeof l !== 'object') return null;
    var lat = Number(l.lat), lng = Number(l.lng);
    if (!isFinite(lat) || !isFinite(lng) || lat < 20 || lat > 32 || lng < 67 || lng > 80) return null;
    return { lat: lat, lng: lng, accuracy: Math.round(Number(l.accuracy) || 0) };
  }
  function hospitalFor(district, loc) {
    var h = H.nearest(db.hospitals, district, loc);
    return h ? { id: h.id, name: h.name, type: h.type, department: h.department, address: h.address, phone: h.phone, district: h.district,
      distanceKm: h.distanceKm === undefined ? null : h.distanceKm, how: h.how } : null;
  }
  function ingest(item) {
    if (!item || !item.clientId || !item.worker) throw new Error('clientId and worker are required');
    if (db.screenings.some(function (s) { return s.clientId === item.clientId; })) return {};
    var w = cleanWorker(item.worker);
    if (!w.workerId || !w.name) throw new Error('workerId and name are required');
    if (!item.consent || !item.consent.given) throw new Error('Consent is required');
    var now = new Date().toISOString();
    var worker = db.workers.filter(function (x) { return x.workerId === w.workerId; })[0];
    if (!worker) { worker = Object.assign({ createdAt: now }, w); db.workers.push(worker); } else Object.assign(worker, w);
    worker.updatedAt = now;
    var prev = db.screenings.filter(function (s) { return s.workerId === w.workerId; }).sort(function (a, b) { return b.takenAt.localeCompare(a.takenAt); })[0];
    var symptoms = (item.symptoms || []).filter(function (s) { return R.SYMPTOMS[s]; });
    var sites = (item.sites || []).slice(0, 6).map(function (s, i) {
      var site = { site: str(s.site, 40) || 'site-' + (i + 1), analysis: null, audio: null, analysedBy: 'device' };
      if (s.wavBase64) {
        var bin = atob(s.wavBase64), bytes = new Uint8Array(bin.length);
        for (var k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k);
        var name = item.clientId + '-' + i + '.wav';
        audio[name] = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
        site.audio = name;
        try { var wav = A.decodeWav(bytes.buffer); site.analysis = A.analyze(wav.samples, wav.sampleRate); site.analysedBy = 'server'; } catch (e) { site.analysis = null; }
      }
      if (!site.analysis && s.analysis) site.analysis = s.analysis;
      return site;
    });
    var anomaly = A.combine(sites.map(function (s) { return s.analysis; }));
    var risk = R.score({ exposureYears: w.exposureYears, material: w.material, occupation: w.occupation, symptoms: symptoms, smoker: w.smoker, anomaly: anomaly, previousScore: prev ? prev.risk.score : null });
    var screening = {
      id: rid('SCR-', 5), clientId: str(item.clientId, 64), workerId: w.workerId, takenAt: item.takenAt || now, receivedAt: now,
      screener: str(item.screener, 80), camp: str(item.camp, 120), district: w.district, symptoms: symptoms, sites: sites, anomaly: anomaly,
      consent: { given: true, by: str(item.consent.by, 80), at: item.consent.at || now }, location: cleanLocation(item.location), risk: risk
    };
    db.screenings.push(screening);
    worker.latestScore = risk.score; worker.latestTier = risk.tier; worker.lastScreenedAt = screening.takenAt;
    worker.screeningCount = db.screenings.filter(function (s) { return s.workerId === w.workerId; }).length;
    var referral = null;
    if (risk.tier === 3) {
      var open = db.referrals.filter(function (r) { return r.workerId === w.workerId && CLOSED.indexOf(r.status) < 0; })[0];
      if (!open) {
        referral = { id: rid('REF-', 4), workerId: w.workerId, screeningId: screening.id, board: R.boardFor(w.district), district: w.district, hospital: hospitalFor(w.district, screening.location),
          priority: risk.score >= 80 ? 'urgent' : 'high', status: 'queued', createdAt: screening.takenAt,
          history: [{ at: screening.takenAt, status: 'queued', note: 'Auto-created from tier-3 screening ' + screening.id }] };
        db.referrals.push(referral);
      } else open.history.push({ at: now, status: open.status, note: 'New tier-3 screening ' + screening.id });
    }
    outbox('screening', worker); if (referral) outbox('referral', worker);
    return { referral: referral };
  }

  function stats() {
    var since = Date.now() - 30 * 864e5, byTier = { 1: 0, 2: 0, 3: 0 }, byDistrict = {}, refByStatus = {}, weekly = {};
    db.workers.forEach(function (w) {
      if (w.latestTier) byTier[w.latestTier]++;
      var d = w.district || 'Unassigned';
      byDistrict[d] = byDistrict[d] || { district: d, workers: 0, t1: 0, t2: 0, t3: 0, openReferrals: 0 };
      byDistrict[d].workers++; if (w.latestTier) byDistrict[d]['t' + w.latestTier]++;
    });
    db.referrals.forEach(function (r) {
      refByStatus[r.status] = (refByStatus[r.status] || 0) + 1;
      if (CLOSED.indexOf(r.status) < 0 && byDistrict[r.district || 'Unassigned']) byDistrict[r.district || 'Unassigned'].openReferrals++;
    });
    db.screenings.forEach(function (s) {
      var d = new Date(s.takenAt); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() - d.getUTCDay());
      var k = d.toISOString().slice(0, 10); weekly[k] = (weekly[k] || 0) + 1;
    });
    return {
      workers: db.workers.length, screenings: db.screenings.length,
      screenings30d: db.screenings.filter(function (s) { return Date.parse(s.takenAt) >= since; }).length,
      byTier: byTier, refByStatus: refByStatus,
      openReferrals: db.referrals.filter(function (r) { return CLOSED.indexOf(r.status) < 0; }).length,
      confirmed: db.referrals.filter(function (r) { return r.status === 'confirmed'; }).length,
      byDistrict: Object.keys(byDistrict).map(function (k) { return byDistrict[k]; }).sort(function (a, b) { return b.t3 - a.t3 || b.workers - a.workers; }),
      weekly: Object.keys(weekly).sort().slice(-12).map(function (k) { return { week: k, count: weekly[k] }; }),
      portal: { mode: 'mock', delivered: db.portalOutbox.length, pending: 0 }
    };
  }

  function csv(rows) {
    return rows.map(function (r) { return r.map(function (v) { var s = String(v === undefined || v === null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(','); }).join('\n');
  }

  function passportHtml(w) {
    var scr = db.screenings.filter(function (s) { return s.workerId === w.workerId; }).sort(function (a, b) { return b.takenAt.localeCompare(a.takenAt); });
    var refs = db.referrals.filter(function (r) { return r.workerId === w.workerId; }), latest = scr[0];
    var col = { 1: '#2f7d4f', 2: '#b7791f', 3: '#b42318' };
    return '<!doctype html><html><head><meta charset="utf-8"><style>body{font-family:system-ui,sans-serif;color:#1b2430;max-width:720px;margin:20px auto;padding:0 20px}' +
      'header{border-bottom:3px solid #1d3b5c;padding-bottom:10px}h1{font-size:22px;margin:0;color:#1d3b5c}.sub{color:#5b6675;font-size:13px}' +
      'table{width:100%;border-collapse:collapse;font-size:14px;margin:10px 0}td,th{text-align:left;padding:7px 8px;border-bottom:1px solid #e3e7ec}th{color:#5b6675;font-size:12px}' +
      '.tier{display:inline-block;padding:3px 10px;border-radius:999px;color:#fff;font-weight:600;font-size:13px}.note{font-size:12px;color:#5b6675;margin-top:18px;border-top:1px solid #e3e7ec;padding-top:10px}</style></head><body>' +
      '<header><div class="sub">Digital Health Passport · Silicosis Screening Programme</div><h1>' + esc(w.name) + '</h1><div class="sub">Worker ID ' + esc(w.workerId) + ' · ' + esc(w.age) + ' yrs · ' + esc(w.village) + ', ' + esc(w.block) + ', ' + esc(w.district) + '</div></header>' +
      '<table><tr><th>Occupation</th><td>' + esc((R.OCCUPATIONS[w.occupation] || {}).label) + '</td><th>Material</th><td>' + esc((R.MATERIALS[w.material] || {}).label) + '</td></tr>' +
      '<tr><th>Exposure</th><td>' + esc(w.exposureYears) + ' years</td><th>Employer</th><td>' + esc(w.employer) + '</td></tr>' +
      '<tr><th>Current risk</th><td colspan="3">' + (latest ? '<span class="tier" style="background:' + col[latest.risk.tier] + '">Tier ' + latest.risk.tier + ' · ' + esc(latest.risk.label) + ' · ' + latest.risk.score + '</span> ' + esc(latest.risk.action) : 'Not screened') + '</td></tr></table>' +
      '<h3>Screening history</h3><table><tr><th>Date</th><th>Camp</th><th>Score</th><th>Tier</th><th>Acoustic</th></tr>' +
      scr.map(function (s) { return '<tr><td>' + esc(s.takenAt.slice(0, 10)) + '</td><td>' + esc(s.camp) + '</td><td>' + s.risk.score + '</td><td>' + s.risk.tier + '</td><td>' + (s.anomaly === null ? '—' : s.anomaly.toFixed(2)) + '</td></tr>'; }).join('') + '</table>' +
      '<h3>Referrals</h3>' + (refs.length ? '<table><tr><th>Ref</th><th>Board</th><th>Status</th></tr>' + refs.map(function (r) { return '<tr><td>' + esc(r.id) + '</td><td>' + esc(r.board) + '</td><td>' + esc(r.status.replace('_', ' ')) + (r.appointmentDate ? ' · ' + esc(r.appointmentDate) : '') + '</td></tr>'; }).join('') + '</table>' : '<p class="sub">None</p>') +
      '<div class="note">This is a screening record, not a diagnosis. Silicosis can only be confirmed by a chest X-ray and the District Pneumoconiosis Board. Acoustic scores come from an unvalidated pilot model.</div></body></html>';
  }

  function json(status, body) { return { status: status, body: JSON.stringify(body), type: 'application/json' }; }

  function handle(method, url, body) {
    var p = url.pathname, q = url.searchParams, m;
    if (p === '/api/field/check') return json(200, { ok: true });
    // Ambulance (preview: kept in memory only; the dashboard Ambulance page lists it)
    if (p === '/api/ambulance' && method === 'POST') {
      db.ambulances = db.ambulances || [];
      var a0 = { id: 'AMB-' + Math.random().toString(16).slice(2, 10).toUpperCase(), token: '', status: 'requested', statusLabel: 'Requested', active: true,
        createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), worker: body.worker, risk: body.risk, screener: body.screener, camp: body.camp,
        location: body.location || null, track: body.location ? [body.location] : [], history: [{ at: new Date().toISOString(), status: 'requested', note: '108 called from the field app' }], hospital: null };
      db.ambulances.unshift(a0); notify('sync');
      return json(200, { id: a0.id, token: 'preview', status: 'requested', hospital: null, trackPath: '' });
    }
    if ((m = p.match(/^\/api\/ambulance\/([\w-]+)\/(location|end)$/)) && method === 'POST') {
      var a1 = (db.ambulances || []).filter(function (x) { return x.id === m[1]; })[0];
      if (!a1) return json(404, { error: 'Unknown ambulance request' });
      if (m[2] === 'end') { a1.status = 'closed'; a1.active = false; a1.statusLabel = 'Closed'; }
      else { a1.location = { lat: body.lat, lng: body.lng, accuracy: body.accuracy, at: new Date().toISOString() }; a1.track.push(a1.location); }
      return json(200, { status: a1.status, statusLabel: a1.statusLabel, active: a1.active, hospital: a1.hospital, vehicle: '' });
    }
    if (p === '/api/ambulances' && method === 'GET') return json(200, db.ambulances || []);
    if ((m = p.match(/^\/api\/ambulances\/([\w-]+)$/)) && method === 'PATCH') {
      var a2 = (db.ambulances || []).filter(function (x) { return x.id === m[1]; })[0];
      if (!a2) return json(404, { error: 'Not found' });
      var LBL = { requested: 'Requested', dispatched: 'Ambulance on the way', picked_up: 'Picked up', at_hospital: 'At the hospital', closed: 'Closed', cancelled: 'Cancelled' };
      if (body.status) { a2.status = body.status; a2.statusLabel = LBL[body.status]; a2.active = ['closed', 'cancelled'].indexOf(body.status) < 0; }
      if (body.vehicle !== undefined) a2.vehicle = body.vehicle;
      a2.history.push({ at: new Date().toISOString(), status: a2.status, note: body.note || '' });
      return json(200, a2);
    }
    if (p === '/api/login') return json(200, { token: 'preview' });
    if (p === '/api/sync' && method === 'POST') {
      if (R.DISTRICTS.indexOf(body.district) < 0) return json(400, { error: 'District missing or unknown. Set the district in Settings on the phone.', code: 'district' });
      var accepted = [], rejected = [], referrals = [];
      (body.screenings || []).forEach(function (it) {
        try { var r = ingest(it); accepted.push(it.clientId); if (r.referral) referrals.push({ clientId: it.clientId, id: r.referral.id, board: r.referral.board, hospital: r.referral.hospital && r.referral.hospital.name }); }
        catch (e) { rejected.push({ clientId: it && it.clientId, error: e.message }); }
      });
      if (accepted.length) notify('sync');
      if (body.withRegistry === false) return json(200, { accepted: accepted, rejected: rejected, referrals: referrals });
      var registry = db.workers.filter(function (w) { return w.district === body.district; });
      return json(200, { accepted: accepted, rejected: rejected, referrals: referrals, registry: JSON.parse(JSON.stringify(registry)), hospitals: JSON.parse(JSON.stringify(db.hospitals)) });
    }
    if (p === '/api/stats') return json(200, stats());
    if (p === '/api/admin/sarvam-key') return method === 'GET' ? json(200, { status: 'ok', detail: '', at: new Date().toISOString(), key: '(preview: no real key)', from: 'clickable preview' }) : json(400, { status: 'unchecked', error: 'The clickable preview has no server: paste the key in the dashboard of the app running on your computer.' });
    if (p === '/api/workers') {
      var qq = (q.get('q') || '').toLowerCase(), d = q.get('district'), t = Number(q.get('tier'));
      return json(200, db.workers.filter(function (w) { return (!d || w.district === d) && (!t || w.latestTier === t) && (!qq || (w.name + ' ' + w.workerId + ' ' + w.village + ' ' + w.employer).toLowerCase().indexOf(qq) >= 0); })
        .sort(function (a, b) { return (b.latestScore || 0) - (a.latestScore || 0); }));
    }
    if ((m = p.match(/^\/api\/workers\/([\w-]+)$/))) {
      var w = db.workers.filter(function (x) { return x.workerId === m[1]; })[0];
      if (!w) return json(404, { error: 'Not found' });
      return json(200, { worker: w, screenings: db.screenings.filter(function (s) { return s.workerId === w.workerId; }).sort(function (a, b) { return b.takenAt.localeCompare(a.takenAt); }),
        referrals: db.referrals.filter(function (r) { return r.workerId === w.workerId; }),
        portal: db.portalOutbox.filter(function (x) { return x.workerId === w.workerId; }) });
    }
    if (p === '/api/referrals' && method === 'GET') {
      var st = q.get('status'), dd = q.get('district');
      return json(200, db.referrals.filter(function (r) { return (!st || r.status === st) && (!dd || r.district === dd); }).map(function (r) {
        var wk = db.workers.filter(function (x) { return x.workerId === r.workerId; })[0] || {};
        return Object.assign({ workerName: wk.name, latestScore: wk.latestScore, latestTier: wk.latestTier, village: wk.village }, r);
      }).sort(function (a, b) { return (a.priority === 'urgent' ? 0 : 1) - (b.priority === 'urgent' ? 0 : 1) || a.createdAt.localeCompare(b.createdAt); }));
    }
    if ((m = p.match(/^\/api\/referrals\/([\w-]+)$/)) && method === 'PATCH') {
      var r = db.referrals.filter(function (x) { return x.id === m[1]; })[0];
      if (!r) return json(404, { error: 'Not found' });
      if (body.status) r.status = body.status;
      if (body.appointmentDate !== undefined) r.appointmentDate = str(body.appointmentDate, 20);
      if (body.hospitalId) {
        var hh = db.hospitals.filter(function (x) { return x.id === body.hospitalId; })[0];
        if (!hh) return json(400, { error: 'Unknown hospital' });
        r.hospital = { id: hh.id, name: hh.name, type: hh.type, department: hh.department, address: hh.address, phone: hh.phone, district: hh.district, distanceKm: null, how: 'chosen in the dashboard' };
        body.note = body.note || 'Hospital changed to ' + hh.name;
      }
      r.history.push({ at: new Date().toISOString(), status: r.status, note: str(body.note, 300) });
      if (CLOSED.indexOf(r.status) >= 0) { var ww = db.workers.filter(function (x) { return x.workerId === r.workerId; })[0]; if (ww) outbox('board_outcome', ww); }
      return json(200, r);
    }
    if (p === '/api/hospitals' && method === 'GET') return json(200, db.hospitals);
    if (p === '/api/hospitals' && method === 'POST') {
      var num = function (v) { return v === '' || v === null || v === undefined || !isFinite(Number(v)) ? null : Number(v); };
      var nh = { id: body.id && db.hospitals.some(function (x) { return x.id === body.id; }) ? body.id : rid('HOSP-', 4),
        name: str(body.name, 120), type: str(body.type, 60) || 'Hospital', district: R.DISTRICTS.indexOf(body.district) >= 0 ? body.district : '',
        address: str(body.address, 200), phone: str(body.phone, 20), department: str(body.department, 80) || 'Chest / TB OPD',
        lat: num(body.lat), lng: num(body.lng), boardSite: !!body.boardSite, active: body.active !== false, note: '' };
      if (!nh.name || !nh.district) return json(400, { error: 'Name and district are needed' });
      if ((nh.lat === null) !== (nh.lng === null)) return json(400, { error: 'Location must have both latitude and longitude' });
      var ix = -1; db.hospitals.forEach(function (x, i) { if (x.id === nh.id) ix = i; });
      if (ix >= 0) db.hospitals[ix] = nh; else db.hospitals.push(nh);
      return json(200, nh);
    }
    if ((m = p.match(/^\/api\/hospitals\/([\w-]+)$/)) && method === 'DELETE') {
      db.hospitals = db.hospitals.filter(function (x) { return x.id !== m[1]; });
      return json(200, { ok: true });
    }
    if (p === '/api/export/workers.csv') {
      var rows = [['Worker ID', 'Name', 'Age', 'Village', 'District', 'Material', 'Occupation', 'Exposure years', 'Latest score', 'Latest tier', 'Last screened']];
      db.workers.forEach(function (w) { rows.push([w.workerId, w.name, w.age, w.village, w.district, w.material, w.occupation, w.exposureYears, w.latestScore, w.latestTier, (w.lastScreenedAt || '').slice(0, 10)]); });
      return { status: 200, body: csv(rows), type: 'text/csv' };
    }
    if (p === '/api/export/dataset.csv') {
      var out = [['screening_id', 'worker_id', 'site', 'quality_ok', 'crackles_per_cycle', 'wheeze_ratio', 'hf_ratio', 'resp_rate', 'anomaly', 'exposure_years', 'board_outcome']];
      db.screenings.forEach(function (s) {
        var w = db.workers.filter(function (x) { return x.workerId === s.workerId; })[0] || {};
        var ref = db.referrals.filter(function (r) { return r.workerId === s.workerId && CLOSED.indexOf(r.status) >= 0; })[0];
        s.sites.forEach(function (site) { var a = site.analysis || {}, f = a.features || {}, qq2 = a.quality || {}; out.push([s.id, s.workerId, site.site, qq2.ok, f.cracklesPerCycle, f.wheezeRatio, f.hfRatio, f.respRate, a.anomaly, w.exposureYears, ref ? ref.status : '']); });
      });
      return { status: 200, body: csv(out), type: 'text/csv' };
    }
    return json(404, { error: 'Unknown endpoint' });
  }

  function notify(kind) { listeners.forEach(function (fn) { try { fn(kind); } catch (e) { /* frame gone */ } }); }

  function makeFetch() {
    return function (input, opts) {
      opts = opts || {};
      var url = new URL(String(input), 'https://preview.local/');
      var method = (opts.method || 'GET').toUpperCase(), body = {};
      try { body = opts.body ? JSON.parse(opts.body) : {}; } catch (e) { body = {}; }
      return new Promise(function (resolve) {
        setTimeout(function () {
          var r;
          try { r = handle(method, url, body); } catch (e) { r = json(500, { error: e.message }); }
          if (method === 'PATCH') notify('update');
          resolve(new Response(r.body, { status: r.status, headers: { 'content-type': r.type } }));
        }, 120);
      });
    };
  }

  function memStorage(init) {
    var m = Object.assign({}, init || {});
    return { getItem: function (k) { return k in m ? m[k] : null; }, setItem: function (k, v) { m[k] = String(v); }, removeItem: function (k) { delete m[k]; } };
  }
  function memIDB() {
    var stores = { screenings: {}, workers: {} }, keys = { screenings: 'clientId', workers: 'workerId' };
    var clone = function (v) { return JSON.parse(JSON.stringify(v)); };
    return {
      all: function (s) { return Promise.resolve(Object.keys(stores[s]).map(function (k) { return clone(stores[s][k]); })); },
      put: function (s, v) { stores[s][v[keys[s]]] = clone(v); return Promise.resolve(); },
      putMany: function (s, arr) { arr.forEach(function (v) { stores[s][v[keys[s]]] = clone(v); }); return Promise.resolve(); }
    };
  }

  function modal(doc, title, inner) {
    var old = doc.getElementById('pm-modal'); if (old) old.remove();
    var wrap = doc.createElement('div'); wrap.id = 'pm-modal';
    wrap.setAttribute('style', 'position:fixed;inset:0;z-index:50;background:rgba(15,25,40,.45);display:flex;align-items:center;justify-content:center;padding:20px');
    wrap.innerHTML = '<div style="background:#fff;border-radius:14px;width:min(820px,100%);max-height:100%;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.3)">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;padding:12px 16px;border-bottom:1px solid #e1e5ea"><b style="color:#1d3b5c">' + esc(title) + '</b>' +
      '<span><button data-copy style="display:none;margin-right:8px" class="btn small ghost">Copy</button><button data-close class="btn small">Close</button></span></div>' + inner + '</div>';
    wrap.addEventListener('click', function (e) { if (e.target === wrap || e.target.hasAttribute('data-close')) wrap.remove(); });
    doc.body.appendChild(wrap);
    return wrap;
  }

  window.PMPreview = {
    fetch: makeFetch(),
    audioUrl: function (name) { return audio[name] || ''; },
    showPassport: function (doc, id) {
      var w = db.workers.filter(function (x) { return x.workerId === id; })[0]; if (!w) return;
      var m = modal(doc, 'Digital health passport · ' + w.name, '<iframe title="Health passport" style="border:0;width:100%;height:min(70vh,640px)"></iframe>');
      m.querySelector('iframe').srcdoc = passportHtml(w);
    },
    showReport: function (doc, id) {
      var r = db.referrals.filter(function (x) { return x.id === id; })[0]; if (!r) return;
      var w = db.workers.filter(function (x) { return x.workerId === r.workerId; })[0]; if (!w) return;
      var scr = db.screenings.filter(function (s) { return s.workerId === w.workerId; }).sort(function (a, b) { return b.takenAt.localeCompare(a.takenAt); });
      var html = window.PMReport.referralReport({ referral: r, worker: w, screenings: scr, risk: R, logo: window.PMPreview.logo, verify: 'PREVIEW' });
      var mm = modal(doc, 'Referral report · ' + r.id + ' (printing is off in this preview)', '<iframe title="Referral report" style="border:0;width:100%;height:min(75vh,760px)"></iframe>');
      mm.querySelector('iframe').srcdoc = html;
    },
    showCsv: function (doc, name, text) {
      var m = modal(doc, name + ' — downloads are off in this preview; here is the content', '<pre style="margin:0;padding:14px 16px;overflow:auto;font-size:12px;max-height:65vh"></pre>');
      m.querySelector('pre').textContent = text;
      var b = m.querySelector('[data-copy]'); b.style.display = '';
      b.onclick = function () { navigator.clipboard.writeText(text).then(function () { b.textContent = 'Copied'; }, function () { b.textContent = 'Copy blocked'; }); };
    },
    onChange: function (fn) { listeners.push(fn); },
    reset: function (seed) {
      db = JSON.parse(JSON.stringify(seed)); db.portalOutbox = db.portalOutbox || [];
      if (!db.hospitals || !db.hospitals.length) db.hospitals = H.defaults();
      audio = {}; listeners = [];
      fieldMem = { idb: memIDB(), storage: memStorage({ 'pm-device': 'preview-phone', 'pm-cfg': JSON.stringify({ screener: 'ASHA Sunita Devi', district: 'Karauli', camp: 'Hindaun mining camp', key: 'preview', server: '' }) }) };
    },
    field: function () { return fieldMem; },
    // Typical spoken answers for the voice demo (the preview cannot use the microphone)
    voiceSim: (function () {
      // Typical answers, in different languages, as Sarvam AI would return them (text as spoken, en in English).
      var people = [
        { 'w-id': { text: 'नहीं है' }, 'w-name': { text: 'मेरा नाम रमेश कुमार है' }, 'w-age': { text: 'पैंतालीस साल' }, 'w-sex': { text: 'पुरुष' },
          'w-phone': { text: 'नौ आठ दो आठ तीन चार पांच छह सात आठ' }, 'w-village': { text: 'मसालपुर गांव' }, 'w-block': { text: 'हिंडौन' },
          'w-district': { text: 'करौली' }, 'w-employer': { text: 'अंबे सैंडस्टोन माइंस', en: 'Ambe Sandstone Mines' }, 'w-material': { text: 'सैंडस्टोन' },
          'w-occupation': { text: 'कटिंग का काम करता हूं' }, 'w-years': { text: 'बीस साल से' }, 'w-smoker': { text: 'नहीं' } },
        { 'w-id': { text: 'RJ 4471' }, 'w-name': { text: 'સીતા દેવી', en: 'Sita Devi.' }, 'w-age': { text: 'આડત્રીસ', en: 'Thirty eight.' }, 'w-sex': { text: 'સ્ત્રી', en: 'Woman.' },
          'w-phone': { text: 'pata nahi' }, 'w-village': { text: 'કોટડી ગામ', en: 'Kotdi village.' }, 'w-block': { text: 'nahi' },
          'w-district': { text: 'Haan' }, 'w-employer': { text: 'self employed' }, 'w-material': { text: 'It is granite.' },
          'w-occupation': { text: 'ઘડાઈનું કામ', en: 'Stone dressing work.' }, 'w-years': { text: 'twelve years' }, 'w-smoker': { text: 'No.' } },
        { 'w-id': { text: 'nahi' }, 'w-name': { text: 'म्हारो नाम भंवरलाल मीणा है' }, 'w-age': { text: 'पचपन' }, 'w-sex': { text: 'मर्द' },
          'w-phone': { text: '98290 11223' }, 'w-village': { text: 'मैं बिजोलिया से हूं' }, 'w-block': { text: 'माण्डलगढ़' },
          'w-district': { text: 'भीलवाड़ा' }, 'w-employer': { text: 'ঠিকাদারের খনি', en: "The contractor's mine." }, 'w-material': { text: 'क्वार्ट्ज' },
          'w-occupation': { text: 'ड्रिल चलाता हूं' }, 'w-years': { text: 'तीस साल' }, 'w-smoker': { text: 'हां बीड़ी पीता हूं' } }
      ];
      var setup = { 'cfg-screener': { text: 'आशा' }, 'cfg-district': { text: 'भरतपुर' }, 'cfg-camp': { text: 'अजमेर कैंप' } };
      var turn = 0;
      return {
        answer: function (fieldId, visible) {
          if (fieldId && setup[fieldId]) return setup[fieldId];
          var person = people[turn % people.length];
          if (fieldId && fieldId.indexOf('gate:') === 0) { // "fill it? yes/no": yes when this person has an answer for it
            var g = person[fieldId.slice(5)];
            return { text: g && !/^(nahi|नहीं है|pata nahi)$/i.test(g.text) ? 'हाँ' : 'नहीं' };
          }
          if (fieldId && fieldId.indexOf('sym-') === 0) return { text: fieldId === 'sym-breathless' || fieldId === 'sym-cough3w' ? 'हाँ' : 'नहीं' };
          if (fieldId === 'c-given') return { text: 'हाँ' };
          if (fieldId) { var a = person[fieldId] || { text: '' }; if (fieldId === 'w-id') turn++; return a; }
          if (visible('v-record')) return 'छोड़ो'; // the preview has no microphone for chest sounds
          if (visible('v-home')) return 'नया स्क्रीनिंग';
          if (visible('v-setup') || visible('v-result')) return 'सेव';
          if (visible('v-worker') || visible('v-symptoms') || visible('v-consent')) return 'अगला';
          return 'अपलोड';
        }
      };
    })(),
    session: function () { return memStorage({ 'pm-token': 'preview' }); }
  };
})();
