/*
 * Plinkmind Silicosis Screening — shared risk engine.
 * Runs in the browser (field app, offline) and in Node (server, authoritative).
 *
 * Risk Score = f(Exposure Years, Mine Material Type, Acoustic Anomaly Multiplier)
 * plus occupation and reported symptoms. All weights live in CONFIG so they can be
 * re-tuned once clinical outcome data (X-ray / Pneumoconiosis Board results) exists.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PMRisk = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DISTRICTS = [
    'Ajmer', 'Alwar', 'Bharatpur', 'Bhilwara', 'Bikaner', 'Bundi', 'Chittorgarh', 'Dausa',
    'Dholpur', 'Jaipur', 'Jhunjhunu', 'Jodhpur', 'Karauli', 'Kota', 'Nagaur', 'Pali',
    'Rajsamand', 'Sikar', 'Sirohi', 'Udaipur'
  ];

  // Multiplier reflects typical free-silica (quartz) content of the dust.
  var MATERIALS = {
    sandstone: { label: 'Sandstone', mult: 1.0 },
    quartzite: { label: 'Quartz / Quartzite', mult: 1.25 },
    granite: { label: 'Granite', mult: 0.85 },
    slate: { label: 'Slate / Kota stone', mult: 0.75 },
    marble: { label: 'Marble', mult: 0.55 },
    limestone: { label: 'Limestone', mult: 0.5 },
    other: { label: 'Other / Mixed', mult: 0.8 }
  };

  var OCCUPATIONS = {
    driller: { label: 'Driller / Blaster', mult: 1.2 },
    cutter: { label: 'Stone cutter / Dresser (gadai)', mult: 1.25 },
    crusher: { label: 'Crusher operator', mult: 1.15 },
    loader: { label: 'Loader / Transport', mult: 0.95 },
    supervisor: { label: 'Supervisor / Other', mult: 0.7 }
  };

  var SYMPTOMS = {
    breathless: { label: 'Breathlessness on exertion', pts: 6 },
    cough3w: { label: 'Cough for more than 3 weeks', pts: 4 },
    chestpain: { label: 'Chest pain or tightness', pts: 3 },
    weightloss: { label: 'Unexplained weight loss', pts: 3 },
    pastTB: { label: 'Was treated for TB before', pts: 6 }
  };

  var CONFIG = {
    exposureYearsCap: 25,      // years beyond this add no more points
    exposureMaxPts: 45,        // before material/occupation multipliers
    exposureCapPts: 55,        // after multipliers
    symptomCapPts: 15,
    acousticMaxPts: 35,        // anomaly 0..1 scaled to this
    smokerPts: 3,
    tiers: { moderate: 35, high: 60 },
    // Escalate to tier 3 even below the score threshold when the acoustic
    // signal is strong in someone with meaningful exposure.
    acousticEscalation: { anomaly: 0.75, minYears: 5 },
    // A sharp rise since the last screening is itself a warning sign.
    riseEscalationPts: 15
  };

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function round1(v) { return Math.round(v * 10) / 10; }

  /**
   * @param {object} input
   *   exposureYears, material, occupation, symptoms: string[], smoker: bool,
   *   anomaly: 0..1 (from acoustic pipeline, null if no usable recording),
   *   previousScore: number|null
   */
  function score(input) {
    var years = clamp(Number(input.exposureYears) || 0, 0, 60);
    var mat = MATERIALS[input.material] || MATERIALS.other;
    var occ = OCCUPATIONS[input.occupation] || OCCUPATIONS.loader;

    var exposure = (Math.min(years, CONFIG.exposureYearsCap) / CONFIG.exposureYearsCap) * CONFIG.exposureMaxPts;
    exposure = Math.min(exposure * mat.mult * occ.mult, CONFIG.exposureCapPts);

    var symptomPts = 0;
    (input.symptoms || []).forEach(function (s) { if (SYMPTOMS[s]) symptomPts += SYMPTOMS[s].pts; });
    symptomPts = Math.min(symptomPts, CONFIG.symptomCapPts);
    var smokerPts = input.smoker ? CONFIG.smokerPts : 0;

    var hasAcoustic = typeof input.anomaly === 'number' && isFinite(input.anomaly);
    var anomaly = hasAcoustic ? clamp(input.anomaly, 0, 1) : 0;
    var acousticPts = anomaly * CONFIG.acousticMaxPts;

    var total = clamp(exposure + symptomPts + smokerPts + acousticPts, 0, 100);
    var reasons = [];
    var tier = total >= CONFIG.tiers.high ? 3 : total >= CONFIG.tiers.moderate ? 2 : 1;
    if (tier === 3) reasons.push('Score at or above ' + CONFIG.tiers.high);

    if (tier < 3 && hasAcoustic && anomaly >= CONFIG.acousticEscalation.anomaly && years >= CONFIG.acousticEscalation.minYears) {
      tier = 3; reasons.push('Strong acoustic anomaly with ' + years + ' years of exposure');
    }
    if (tier < 3 && typeof input.previousScore === 'number' && total - input.previousScore >= CONFIG.riseEscalationPts) {
      tier = Math.min(3, tier + 1); reasons.push('Score rose ' + round1(total - input.previousScore) + ' points since last screening');
    }
    if (!hasAcoustic) reasons.push('No usable chest-sound recording; score uses exposure and symptoms only');

    return {
      score: round1(total),
      tier: tier,
      label: tier === 3 ? 'High risk' : tier === 2 ? 'Moderate risk' : 'Low risk',
      action: tier === 3 ? 'Refer to District Pneumoconiosis Board' : tier === 2 ? 'Re-screen in 3 months' : 'Routine re-screen in 12 months',
      breakdown: {
        exposure: round1(exposure), symptoms: symptomPts, smoking: smokerPts,
        acoustic: round1(acousticPts), materialMult: mat.mult, occupationMult: occ.mult
      },
      reasons: reasons,
      engine: 'risk-1.0'
    };
  }

  function boardFor(district) {
    return 'District Pneumoconiosis Board, ' + (district || 'Unassigned');
  }

  return {
    DISTRICTS: DISTRICTS, MATERIALS: MATERIALS, OCCUPATIONS: OCCUPATIONS, SYMPTOMS: SYMPTOMS,
    CONFIG: CONFIG, score: score, boardFor: boardFor
  };
});
