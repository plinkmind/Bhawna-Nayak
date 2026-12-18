/*
 * Hospital directory for consultation referrals, and "nearest hospital" logic.
 * Shared by the field app (offline), the server and the preview.
 *
 * DEFAULTS: one Government District Hospital per district, located at the district
 * headquarters town. Coordinates are APPROXIMATE (town centre). The department should
 * correct names, addresses, phone numbers and coordinates in the dashboard (Hospitals page),
 * and add CHCs, medical colleges and TB centres that run Pneumoconiosis Board sessions.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PMHospitals = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var HQ = {
    Ajmer: [26.45, 74.64], Alwar: [27.55, 76.60], Bharatpur: [27.22, 77.49], Bhilwara: [25.35, 74.63],
    Bikaner: [28.02, 73.31], Bundi: [25.44, 75.64], Chittorgarh: [24.88, 74.62], Dausa: [26.89, 76.34],
    Dholpur: [26.70, 77.89], Jaipur: [26.91, 75.79], Jhunjhunu: [28.13, 75.40], Jodhpur: [26.24, 73.02],
    Karauli: [26.50, 77.02], Kota: [25.18, 75.83], Nagaur: [27.20, 73.73], Pali: [25.77, 73.32],
    Rajsamand: [25.07, 73.88], Sikar: [27.61, 75.14], Sirohi: [24.89, 72.86], Udaipur: [24.58, 73.71]
  };

  function defaults() {
    return Object.keys(HQ).map(function (d) {
      return {
        id: 'HOSP-' + d.toUpperCase().slice(0, 6),
        name: 'Government District Hospital, ' + d,
        type: 'District hospital',
        district: d,
        address: d + ' (district headquarters)',
        phone: '',
        department: 'Chest / TB OPD',
        lat: HQ[d][0], lng: HQ[d][1],
        boardSite: true,
        note: 'Default entry: check name, address, phone and location'
      };
    });
  }

  function km(a, b) {
    var R = 6371, toRad = Math.PI / 180;
    var dLat = (b.lat - a.lat) * toRad, dLng = (b.lng - a.lng) * toRad;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(a.lat * toRad) * Math.cos(b.lat * toRad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  function hasPoint(p) { return p && typeof p.lat === 'number' && typeof p.lng === 'number' && isFinite(p.lat) && isFinite(p.lng); }

  /**
   * Pick the hospital for a consultation referral.
   *  1. If the screening camp's location is known: the nearest hospital with coordinates (straight-line km).
   *  2. Otherwise: a hospital in the worker's district (district hospital first).
   *  3. Otherwise: the first hospital in the list.
   * Returns a copy with `distanceKm` (when known) and `how` (why it was chosen).
   */
  function nearest(list, district, loc) {
    list = (list || []).filter(function (h) { return h && h.name && h.active !== false; });
    if (!list.length) return null;
    if (hasPoint(loc)) {
      var best = null, bestKm = Infinity;
      list.forEach(function (h) {
        if (!hasPoint(h)) return;
        var d = km(loc, h);
        if (d < bestKm) { bestKm = d; best = h; }
      });
      if (best) return Object.assign({}, best, { distanceKm: Math.round(bestKm), how: 'nearest to the screening camp' });
    }
    var inDistrict = list.filter(function (h) { return h.district === district; });
    if (inDistrict.length) {
      var pick = inDistrict.filter(function (h) { return /district/i.test(h.type || ''); })[0] || inDistrict[0];
      return Object.assign({}, pick, { how: 'hospital in the worker\'s district' });
    }
    return Object.assign({}, list[0], { how: 'default hospital' });
  }

  return { defaults: defaults, nearest: nearest, km: km, HQ: HQ };
});
