/*
 * Referral report for a tier-3 (high risk) worker: a printable letter to the hospital
 * for a chest consultation, with the screening findings and a section for the doctor.
 * Pure function -> HTML string. Used by the server (/report/:id) and by the preview.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PMReport = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function d10(s) { return s ? String(s).slice(0, 10) : '—'; }
  function fmt(n, digits) { return typeof n === 'number' && isFinite(n) ? n.toFixed(digits === undefined ? 2 : digits) : '—'; }

  /**
   * @param {object} o  { referral, worker, screenings (newest first), risk (PMRisk), logo (img src), verify (code), generatedAt }
   */
  function referralReport(o) {
    var R = o.risk, r = o.referral, w = o.worker, scr = o.screenings || [];
    var s = scr.filter(function (x) { return x.id === r.screeningId; })[0] || scr[0] || null;
    var h = r.hospital || {};
    var tierColor = { 1: '#2f7d4f', 2: '#b7791f', 3: '#b42318' };
    var mat = (R.MATERIALS[w.material] || {}).label || w.material;
    var occ = (R.OCCUPATIONS[w.occupation] || {}).label || w.occupation;
    var b = s ? s.risk.breakdown : {};
    var symptoms = s && s.symptoms.length ? s.symptoms.map(function (k) { return (R.SYMPTOMS[k] || {}).label || k; }).join(', ') : 'None reported';
    var status = { queued: 'Queued', scheduled: 'Appointment scheduled', examined: 'Examined', confirmed: 'Silicosis confirmed', ruled_out: 'Ruled out' }[r.status] || r.status;

    var sites = s ? s.sites.map(function (site) {
      var a = site.analysis || {}, f = a.features || {}, q = a.quality || {};
      return '<tr><td>' + esc(site.site) + '</td><td>' + (q.ok ? 'Good' : 'Poor') + (q.snrDb !== undefined ? ' (' + fmt(q.snrDb, 1) + ' dB)' : '') + '</td><td class="n">' +
        fmt(f.cracklesPerCycle) + '</td><td class="n">' + fmt(f.wheezeRatio, 3) + '</td><td class="n">' + fmt(f.respRate, 1) + '</td><td class="n">' + fmt(a.anomaly) + '</td></tr>';
    }).join('') : '';

    var history = scr.slice(0, 6).map(function (x) {
      return '<tr><td>' + d10(x.takenAt) + '</td><td>' + esc(x.camp) + '</td><td class="n">' + x.risk.score + '</td><td>Tier ' + x.risk.tier + '</td></tr>';
    }).join('');

    return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>Referral report ' + esc(r.id) + ' — ' + esc(w.name) + '</title><style>' +
      '@page{size:A4;margin:14mm}' +
      'body{font:13px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#1b2430;max-width:780px;margin:18px auto;padding:0 18px}' +
      'header{display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #1d3b5c;padding-bottom:10px;gap:12px}' +
      '.brand{display:flex;align-items:center;gap:10px}.brand img{width:39px;height:39px;border-radius:50%;box-shadow:0 0 0 1px #d6dce3}' +
      '.brand b{font-size:18px;font-weight:500;color:#1d3b5c;display:block}.brand span{font-size:12px;color:#5b6675}' +
      '.meta{text-align:right;font-size:12px;color:#5b6675}.meta b{color:#1b2430;font-size:14px}' +
      'h1{font-size:20px;margin:16px 0 4px;color:#1d3b5c}h2{font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:#7a3b12;margin:18px 0 6px}' +
      '.to{border:1px solid #d6dce3;border-radius:8px;padding:10px 14px;margin:10px 0;background:#fbfaf7}.to b{font-size:15px}' +
      '.grid{display:grid;grid-template-columns:150px 1fr 150px 1fr;gap:4px 12px}.grid dt{color:#5b6675}.grid dd{margin:0;font-weight:500}' +
      'table{width:100%;border-collapse:collapse;margin:4px 0}td,th{text-align:left;padding:5px 7px;border-bottom:1px solid #e3e7ec;vertical-align:top}th{font-size:11px;color:#5b6675;text-transform:uppercase;letter-spacing:.04em}.n{text-align:right;font-variant-numeric:tabular-nums}' +
      '.tier{display:inline-block;padding:3px 10px;border-radius:999px;color:#fff;font-weight:700}' +
      '.req li{margin:3px 0}.box{border:1px solid #c9d2dc;border-radius:8px;padding:10px 14px;margin-top:6px}' +
      '.line{border-bottom:1px solid #9aa7b5;height:26px;margin:2px 0 8px}.chk{display:inline-block;margin-right:16px}' +
      '.sign{display:grid;grid-template-columns:1fr 1fr;gap:28px;margin-top:22px}.sign div{border-top:1px solid #1b2430;padding-top:4px;font-size:12px;color:#5b6675}' +
      '.note{font-size:11px;color:#5b6675;border-top:1px solid #e3e7ec;margin-top:18px;padding-top:8px}' +
      '.bar{display:flex;gap:8px;justify-content:flex-end;margin:6px 0}.bar button{font:inherit;font-weight:600;padding:8px 14px;border-radius:8px;border:1px solid #1d3b5c;background:#1d3b5c;color:#fff;cursor:pointer}' +
      '@media print{.bar{display:none}body{margin:0}}@media(max-width:620px){.grid{grid-template-columns:120px 1fr}}' +
      '</style></head><body>' +
      '<div class="bar"><button onclick="window.print()">Print / Save as PDF</button></div>' +
      '<header><div class="brand">' + (o.logo ? '<img src="' + esc(o.logo) + '" alt="Plinkmind">' : '') + '<div><b>Plinkmind</b><span>AI-Acoustic Silicosis Screening Programme</span></div></div>' +
      '<div class="meta">Referral <b>' + esc(r.id) + '</b><br>Date ' + d10(r.createdAt) + '<br>Priority: <b style="color:#b42318">' + esc(String(r.priority || 'high').toUpperCase()) + '</b></div></header>' +

      '<h1>Referral for chest consultation — suspected silicosis</h1>' +
      '<div class="to">To: <b>' + esc(h.name || 'Hospital not set') + '</b>' + (h.department ? ' · ' + esc(h.department) : '') +
      '<br>' + esc(h.address || '') + (h.phone ? ' · Phone ' + esc(h.phone) : '') +
      (h.distanceKm !== undefined && h.distanceKm !== null ? '<br><span style="color:#5b6675">About ' + h.distanceKm + ' km from the screening camp (' + esc(h.how || '') + ')</span>' : (h.how ? '<br><span style="color:#5b6675">Chosen as the ' + esc(h.how) + '</span>' : '')) +
      '<br>Copy to: ' + esc(r.board) + '</div>' +

      '<h2>Worker</h2><dl class="grid">' +
      '<dt>Name</dt><dd>' + esc(w.name) + '</dd><dt>Worker ID</dt><dd>' + esc(w.workerId) + '</dd>' +
      '<dt>Age / sex</dt><dd>' + esc(w.age) + ' / ' + esc(w.sex) + '</dd><dt>Mobile</dt><dd>' + esc(w.phone || '—') + '</dd>' +
      '<dt>Village</dt><dd>' + esc([w.village, w.block, w.district].filter(Boolean).join(', ')) + '</dd><dt>Mine / employer</dt><dd>' + esc(w.employer || '—') + '</dd>' +
      '<dt>Work</dt><dd>' + esc(occ) + '</dd><dt>Stone</dt><dd>' + esc(mat) + '</dd>' +
      '<dt>Exposure</dt><dd>' + esc(w.exposureYears) + ' years</dd><dt>Smoking</dt><dd>' + (w.smoker ? 'Yes' : 'No') + '</dd></dl>' +

      '<h2>Screening findings</h2>' +
      (s ? '<p><span class="tier" style="background:' + tierColor[s.risk.tier] + '">Tier ' + s.risk.tier + ' · ' + esc(s.risk.label) + ' · score ' + s.risk.score + ' / 100</span>' +
        ' &nbsp;Screened ' + d10(s.takenAt) + ' at ' + esc(s.camp || '—') + ' by ' + esc(s.screener || '—') + '</p>' +
        '<table><tr><th>Exposure</th><th>Symptoms</th><th>Smoking</th><th>Chest sounds</th><th class="n">Total</th></tr>' +
        '<tr><td>' + b.exposure + '</td><td>' + b.symptoms + '</td><td>' + b.smoking + '</td><td>' + b.acoustic + '</td><td class="n"><b>' + s.risk.score + '</b></td></tr></table>' +
        '<p><b>Reported symptoms:</b> ' + esc(symptoms) + '</p>' +
        (s.risk.reasons.length ? '<p><b>Why high risk:</b> ' + s.risk.reasons.map(esc).join('; ') + '</p>' : '') +
        (sites ? '<table><tr><th>Chest site</th><th>Recording</th><th class="n">Crackles / breath</th><th class="n">Wheeze</th><th class="n">Breaths / min</th><th class="n">Anomaly</th></tr>' + sites + '</table>' : '')
        : '<p>No screening record found.</p>') +

      (scr.length > 1 ? '<h2>Screening history</h2><table><tr><th>Date</th><th>Camp</th><th class="n">Score</th><th>Tier</th></tr>' + history + '</table>' : '') +

      '<h2>Requested</h2><ol class="req">' +
      '<li>Clinical chest examination by a chest physician.</li>' +
      '<li>Chest X-ray (PA view), read using the ILO classification for pneumoconioses.</li>' +
      '<li>Spirometry (lung function test), if available.</li>' +
      '<li>Sputum test for tuberculosis, to rule out or treat TB.</li>' +
      '<li>If silicosis is likely: refer for certification by the ' + esc(r.board) + '.</li></ol>' +

      '<h2>For the examining doctor</h2><div class="box">' +
      'Date seen: <span class="line" style="display:inline-block;width:160px;height:16px"></span>' +
      '<p>Findings / X-ray (ILO):</p><div class="line"></div><div class="line"></div>' +
      '<p>Impression: <span class="chk">☐ Silicosis likely</span><span class="chk">☐ Tuberculosis</span><span class="chk">☐ Other lung disease</span><span class="chk">☐ No abnormality</span></p>' +
      '<p>Advice / next step:</p><div class="line"></div>' +
      '<div class="sign"><div>Doctor\'s name, signature and stamp</div><div>Hospital registration / OPD number</div></div></div>' +

      '<p style="margin-top:14px"><b>Referral status:</b> ' + esc(status) + (r.appointmentDate ? ' · appointment ' + esc(r.appointmentDate) : '') + '</p>' +
      '<div class="note">This is a screening referral, not a diagnosis. Silicosis can only be confirmed by chest X-ray and the District Pneumoconiosis Board. ' +
      'The chest-sound score comes from a pilot model that is not yet clinically validated.<br>' +
      'Verification code ' + esc(o.verify || '') + ' · Generated ' + esc(o.generatedAt || new Date().toISOString().slice(0, 16).replace('T', ' ')) + ' UTC</div>' +
      '</body></html>';
  }

  return { referralReport: referralReport };
});
