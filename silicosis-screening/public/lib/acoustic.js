/*
 * Plinkmind Silicosis Screening — acoustic chest-sound pipeline.
 * Pure JavaScript, no dependencies. Runs on the phone (offline) and in Node (tests, re-analysis).
 *
 *  1. Band-pass 100–1500 Hz (lung sound band) and resample to 4 kHz
 *  2. Recording quality checks (length, clipping, loudness, signal-to-noise)
 *  3. Spectral noise gating against the recording's own noise floor (mine machinery hum, wind)
 *  4. Features: breathing rate, crackle rate, wheeze ratio, high/low band ratio, spectral centroid
 *  5. Anomaly score 0..1
 *
 * IMPORTANT: step 5 is a HEURISTIC PLACEHOLDER ("heuristic-0.1"). It is not trained on
 * clinical data and is not a diagnosis. Replace `anomalyFromFeatures` with a model trained on
 * recordings paired with X-ray / Pneumoconiosis Board outcomes. Every recording is kept for that.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PMAcoustic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var TARGET_SR = 4000;
  var MODEL_VERSION = 'heuristic-0.1';

  // ---------- filters ----------
  function biquad(type, f0, sr, q) {
    var w0 = 2 * Math.PI * f0 / sr, cw = Math.cos(w0), alpha = Math.sin(w0) / (2 * (q || Math.SQRT1_2));
    var b0, b1, b2, a0 = 1 + alpha, a1 = -2 * cw, a2 = 1 - alpha;
    if (type === 'lowpass') { b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = b0; }
    else { b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = b0; }
    return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0 };
  }
  function applyBiquad(x, c) {
    var y = new Float32Array(x.length), x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (var i = 0; i < x.length; i++) {
      var v = c.b0 * x[i] + c.b1 * x1 + c.b2 * x2 - c.a1 * y1 - c.a2 * y2;
      x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
    }
    return y;
  }

  /** Band-pass and resample any input to 4 kHz. */
  function preprocess(samples, sr) {
    var x = Float32Array.from(samples);
    // remove DC
    var mean = 0; for (var i = 0; i < x.length; i++) mean += x[i]; mean /= x.length || 1;
    for (i = 0; i < x.length; i++) x[i] -= mean;
    // anti-alias + band limit (two passes = 4th order)
    var lp = biquad('lowpass', Math.min(1500, sr * 0.45), sr);
    x = applyBiquad(applyBiquad(x, lp), lp);
    var hp = biquad('highpass', 100, sr);
    x = applyBiquad(applyBiquad(x, hp), hp);
    if (sr === TARGET_SR) return x;
    var ratio = sr / TARGET_SR, n = Math.floor(x.length / ratio), out = new Float32Array(n);
    for (i = 0; i < n; i++) {
      var p = i * ratio, k = Math.floor(p), f = p - k;
      out[i] = x[k] * (1 - f) + (x[k + 1] !== undefined ? x[k + 1] : x[k]) * f;
    }
    return out;
  }

  // ---------- FFT (radix-2, in place) ----------
  function fft(re, im) {
    var n = re.length, i, j = 0, k, len, t;
    for (i = 1; i < n; i++) {
      var bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) { t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
    }
    for (len = 2; len <= n; len <<= 1) {
      var ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
      for (i = 0; i < n; i += len) {
        var cr = 1, ci = 0;
        for (k = 0; k < len / 2; k++) {
          var ur = re[i + k], ui = im[i + k];
          var vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci;
          var vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
          re[i + k] = ur + vr; im[i + k] = ui + vi;
          re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
          t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
        }
      }
    }
  }

  function stft(x, win, hop) {
    var frames = [], w = new Float32Array(win);
    for (var i = 0; i < win; i++) w[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (win - 1));
    for (var s = 0; s + win <= x.length; s += hop) {
      var re = new Float64Array(win), im = new Float64Array(win);
      for (i = 0; i < win; i++) re[i] = x[s + i] * w[i];
      fft(re, im);
      var mag = new Float32Array(win / 2 + 1);
      for (i = 0; i <= win / 2; i++) mag[i] = Math.sqrt(re[i] * re[i] + im[i] * im[i]);
      frames.push(mag);
    }
    return frames;
  }

  function percentile(arr, p) {
    if (!arr.length) return 0;
    var a = Array.prototype.slice.call(arr).sort(function (m, n) { return m - n; });
    return a[Math.min(a.length - 1, Math.max(0, Math.floor(p * (a.length - 1))))];
  }
  function median(arr) { return percentile(arr, 0.5); }
  function db(v) { return 20 * Math.log10(Math.max(v, 1e-9)); }
  function sigmoid(z) { return 1 / (1 + Math.exp(-z)); }

  // ---------- quality ----------
  function quality(raw, x) {
    var issues = [], clipped = 0, peak = 0, sumsq = 0, i;
    for (i = 0; i < raw.length; i++) { var a = Math.abs(raw[i]); if (a > peak) peak = a; if (a >= 0.99) clipped++; }
    for (i = 0; i < x.length; i++) sumsq += x[i] * x[i];
    var rms = Math.sqrt(sumsq / (x.length || 1));
    var duration = x.length / TARGET_SR;
    // SNR: loud 100 ms frames vs quiet ones
    var fl = TARGET_SR / 10, energies = [];
    for (i = 0; i + fl <= x.length; i += fl) {
      var e = 0; for (var j = 0; j < fl; j++) e += x[i + j] * x[i + j];
      energies.push(Math.sqrt(e / fl));
    }
    var snrDb = db(percentile(energies, 0.9)) - db(percentile(energies, 0.1));
    var clipRatio = clipped / (raw.length || 1);
    if (duration < 6) issues.push('Recording too short (need at least 6 seconds)');
    if (clipRatio > 0.01) issues.push('Sound is distorted (too loud). Hold the phone less tightly or move it slightly away');
    if (db(rms) < -70) issues.push('Almost no sound captured. Press the microphone firmly against the chest');
    if (snrDb < 6) issues.push('Breathing not distinguishable from background noise. Ask the worker to breathe deeply through the mouth, or move away from machinery');
    return {
      ok: issues.length === 0, issues: issues, duration: +duration.toFixed(1),
      rmsDb: +db(rms).toFixed(1), peak: +peak.toFixed(3), clipRatio: +clipRatio.toFixed(4), snrDb: +snrDb.toFixed(1)
    };
  }

  // ---------- features ----------
  function features(x) {
    var win = 256, hop = 128, frames = stft(x, win, hop), nb = win / 2 + 1, hzPerBin = TARGET_SR / win;
    var res = { frames: frames.length };
    if (frames.length < 10) return res;

    // Noise floor per bin = 20th percentile over time; spectral gating
    var floor = new Float32Array(nb), b, f;
    for (b = 0; b < nb; b++) {
      var col = new Float32Array(frames.length);
      for (f = 0; f < frames.length; f++) col[f] = frames[f][b];
      floor[b] = percentile(col, 0.2);
    }
    var clean = frames.map(function (m) {
      var c = new Float32Array(nb);
      for (var k = 0; k < nb; k++) c[k] = Math.max(m[k] - 1.5 * floor[k], 0.05 * m[k]);
      return c;
    });

    var bLow0 = Math.round(100 / hzPerBin), bSplit = Math.round(400 / hzPerBin), bHigh1 = Math.round(1500 / hzPerBin);
    var energy = [], hfRatios = [], centroids = [], tonal = 0, active = 0;
    for (f = 0; f < clean.length; f++) {
      var lo = 0, hi = 0, tot = 0, wsum = 0, mx = 0, logSum = 0, cnt = 0;
      for (b = bLow0; b <= bHigh1; b++) {
        var p = clean[f][b] * clean[f][b];
        if (b < bSplit) lo += p; else hi += p;
        tot += p; wsum += p * b * hzPerBin;
        if (clean[f][b] > mx) mx = clean[f][b];
        logSum += Math.log(clean[f][b] + 1e-9); cnt++;
      }
      energy.push(tot);
      var amean = 0; for (b = bLow0; b <= bHigh1; b++) amean += clean[f][b]; amean /= cnt;
      var flatness = Math.exp(logSum / cnt) / (amean + 1e-12);
      var isActive = tot > 0;
      energy[f] = tot;
      if (isActive) {
        hfRatios.push(hi / (lo + 1e-12)); centroids.push(wsum / (tot + 1e-12));
      }
      frames[f].flat = flatness; frames[f].peakToMean = mx / (amean + 1e-12);
    }
    var eThresh = percentile(energy, 0.6);
    for (f = 0; f < clean.length; f++) {
      if (energy[f] >= eThresh) {
        active++;
        if (frames[f].flat < 0.6 && frames[f].peakToMean > 8) tonal++;
      }
    }

    // Breathing rate: dominant period (2–8 s, i.e. 7.5–30 breaths/min) of the energy envelope
    var fps = TARGET_SR / hop, smoothN = Math.max(1, Math.round(0.25 * fps)), env = [];
    for (f = 0; f < energy.length; f++) {
      var s = 0, n = 0;
      for (var k = Math.max(0, f - smoothN); k <= Math.min(energy.length - 1, f + smoothN); k++) { s += energy[k]; n++; }
      env.push(s / n);
    }
    var em = 0; for (f = 0; f < env.length; f++) em += env[f]; em /= env.length;
    var lags = [], acs = [], best = -Infinity, bestLag = 0;
    for (var lag = Math.round(2 * fps); lag <= Math.min(Math.round(8 * fps), env.length - 2); lag++) {
      var ac = 0; for (f = 0; f + lag < env.length; f++) ac += (env[f] - em) * (env[f + lag] - em);
      ac /= (env.length - lag); lags.push(lag); acs.push(ac);
      if (ac > best) best = ac;
    }
    // shortest local peak close to the best one (avoids picking a multiple of the true period)
    for (var li = 1; li < acs.length - 1; li++) {
      if (acs[li] >= acs[li - 1] && acs[li] >= acs[li + 1] && acs[li] >= 0.8 * best) { bestLag = lags[li]; break; }
    }
    if (!bestLag && acs.length) bestLag = lags[acs.indexOf(best)];
    var duration = x.length / TARGET_SR;
    var period = bestLag ? bestLag / fps : 4;
    var cycles = Math.max(1, duration / period);

    // Crackles: short (<20 ms) sharp transients in the >200 Hz band, well above local level
    var hpC = biquad('highpass', 200, TARGET_SR), xh = applyBiquad(x, hpC), sub = 40 /* 10 ms */, se = [];
    for (var i = 0; i + sub <= xh.length; i += sub) {
      var m = 0; for (var j = 0; j < sub; j++) { var v = Math.abs(xh[i + j]); if (v > m) m = v; }
      se.push(m);
    }
    var crackles = 0, half = 25; // compare to median of +/- 250 ms
    for (i = 2; i < se.length - 2; i++) {
      var w = se.slice(Math.max(0, i - half), Math.min(se.length, i + half)), md = median(w);
      if (se[i] > 4 * md && se[i - 1] < 2.5 * md && se[i + 2] < 2.5 * md) { crackles++; i += 2; }
    }

    res.durationSec = +duration.toFixed(1);
    res.breathCycles = +cycles.toFixed(1);
    res.respRate = +(60 / period).toFixed(1);
    res.crackles = crackles;
    res.cracklesPerCycle = +(crackles / cycles).toFixed(2);
    res.wheezeRatio = +(active ? tonal / active : 0).toFixed(3);
    res.hfRatio = +median(hfRatios).toFixed(3);
    res.centroidHz = Math.round(median(centroids));
    res.noiseFloorDb = +db(median(floor)).toFixed(1);
    return res;
  }

  /**
   * HEURISTIC PLACEHOLDER — not clinically validated.
   * Fine end-inspiratory crackles and harsher (higher-frequency) breath sounds are
   * associated with lung fibrosis; wheeze is weighted lower (more typical of airway disease).
   */
  function anomalyFromFeatures(ft) {
    if (!ft || ft.cracklesPerCycle === undefined) return null;
    var z = -3.0
      + 1.4 * Math.min(ft.cracklesPerCycle, 4)
      + 2.0 * Math.min(ft.hfRatio, 1.5)
      + 2.5 * Math.min(ft.wheezeRatio, 0.6)
      + (ft.respRate > 24 ? 0.6 : 0);
    return +sigmoid(z).toFixed(3);
  }

  /**
   * Full pipeline.
   * @param {Float32Array|number[]} samples mono PCM in [-1, 1]
   * @param {number} sampleRate
   */
  function analyze(samples, sampleRate) {
    var x = preprocess(samples, sampleRate);
    var q = quality(samples, x);
    var ft = features(x);
    var anomaly = q.ok ? anomalyFromFeatures(ft) : null;
    return { modelVersion: MODEL_VERSION, quality: q, features: ft, anomaly: anomaly };
  }

  /** Combine several chest sites into one anomaly value (worst usable site). */
  function combine(results) {
    var usable = results.filter(function (r) { return r && r.quality && r.quality.ok && typeof r.anomaly === 'number'; });
    if (!usable.length) return null;
    return Math.max.apply(null, usable.map(function (r) { return r.anomaly; }));
  }

  // ---------- WAV helpers (16-bit mono) ----------
  function encodeWav(samples, sr) {
    var n = samples.length, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
    function str(o, s) { for (var i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); }
    str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    str(36, 'data'); v.setUint32(40, n * 2, true);
    for (var i = 0; i < n; i++) { var s = Math.max(-1, Math.min(1, samples[i])); v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
    return buf;
  }
  function decodeWav(buf) {
    var v = new DataView(buf), sr = v.getUint32(24, true), bits = v.getUint16(34, true), ch = v.getUint16(22, true);
    var off = 12, dataOff = 44, dataLen = buf.byteLength - 44;
    while (off < buf.byteLength - 8) {
      var id = String.fromCharCode(v.getUint8(off), v.getUint8(off + 1), v.getUint8(off + 2), v.getUint8(off + 3));
      var len = v.getUint32(off + 4, true);
      if (id === 'data') { dataOff = off + 8; dataLen = len; break; }
      off += 8 + len;
    }
    if (bits !== 16) throw new Error('Only 16-bit WAV supported');
    var n = Math.floor(dataLen / 2 / ch), out = new Float32Array(n);
    for (var i = 0; i < n; i++) out[i] = v.getInt16(dataOff + i * 2 * ch, true) / 32768;
    return { samples: out, sampleRate: sr };
  }

  return {
    TARGET_SR: TARGET_SR, MODEL_VERSION: MODEL_VERSION,
    preprocess: preprocess, quality: quality, features: features, anomalyFromFeatures: anomalyFromFeatures,
    analyze: analyze, combine: combine, encodeWav: encodeWav, decodeWav: decodeWav
  };
});
