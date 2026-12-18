/*
 * Ambulance for a high-risk (tier-3) worker, with live location.
 *
 * On the result screen of a tier-3 worker the health worker taps the red Ambulance button (or says
 * "ambulance"). This screen then:
 *   - calls 108 (the phone's dialer: that call is what sends the ambulance),
 *   - sends an ambulance request to the dashboard (worker, risk, nearest hospital, location),
 *   - shares the phone's live GPS position every few seconds while the screen is open,
 *   - shares a tracking link by WhatsApp / SMS / the phone's share menu with the crew, hospital or family.
 * Works without signal too: 108 can be called, and an SMS with the map position can be sent; the
 * request goes to the server as soon as there is signal.
 * The trip is remembered on the phone, so it continues after the app is closed and opened again.
 */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var LS = window.PMStorage || {
    getItem: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    setItem: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* full or blocked */ } },
    removeItem: function (k) { try { localStorage.removeItem(k); } catch (e) { /* blocked */ } }
  };
  var esc = function (s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  // ---------- words (English, Hindi, Gujarati, Punjabi, Bengali; other languages fall back) ----------
  var W = {
    en: {
      btn: '🚑 Ambulance: take to hospital now', title: '🚑 Ambulance', call: '📞 Call 108 ambulance',
      sending: 'Sending the request to the dashboard…', sent: 'Request {id} is on the dashboard.',
      offline: 'No signal: the request is sent as soon as there is signal. Call 108 now.',
      gpsWait: 'Finding the location…', gps: 'Live location shared {s} s ago (within {m} m).', gpsQueued: 'Location found (within {m} m). It is sent when there is signal.',
      gpsNo: 'Location is off. Allow location for this app, or tell 108 the village name.',
      share: 'Share live location', wa: 'WhatsApp', sms: 'SMS',
      shareText: 'Ambulance needed for {name}, {age} yrs (silicosis screening, high risk). Take to: {h}. Live location: {url}',
      end: 'Stop sharing: patient handed over', endAsk: 'Stop sharing the location now?', ended: 'Location sharing stopped.',
      keepOpen: 'Keep this screen open: the location is shared while it is on.', active: '🚑 Ambulance trip on: open',
      to: 'Take to', status: 'Status', local: 'This link opens only on this computer. To share it, use the app from its online (https) address.',
      back: '← Back',
      st: { requested: 'Requested', dispatched: 'Ambulance on the way', picked_up: 'Picked up', at_hospital: 'At the hospital', closed: 'Closed', cancelled: 'Cancelled' }
    },
    hi: {
      btn: '🚑 एम्बुलेंस: अभी अस्पताल ले जाएँ', title: '🚑 एम्बुलेंस', call: '📞 108 एम्बुलेंस को फ़ोन करें',
      sending: 'डैशबोर्ड को अनुरोध भेजा जा रहा है…', sent: 'अनुरोध {id} डैशबोर्ड पर है।',
      offline: 'नेटवर्क नहीं है: नेटवर्क आते ही अनुरोध चला जाएगा। अभी 108 पर फ़ोन करें।',
      gpsWait: 'लोकेशन ढूँढी जा रही है…', gps: 'लाइव लोकेशन {s} सेकंड पहले भेजी गई ({m} मीटर तक सही)।', gpsQueued: 'लोकेशन मिल गई ({m} मीटर तक)। नेटवर्क आने पर भेजी जाएगी।',
      gpsNo: 'लोकेशन बंद है। इस ऐप को लोकेशन की अनुमति दें, या 108 को गाँव का नाम बताएँ।',
      share: 'लाइव लोकेशन भेजें', wa: 'व्हाट्सऐप', sms: 'एसएमएस',
      shareText: '{name}, {age} वर्ष के लिए एम्बुलेंस चाहिए (सिलिकोसिस जाँच, उच्च जोखिम)। अस्पताल: {h}। लाइव लोकेशन: {url}',
      end: 'लोकेशन भेजना बंद करें: मरीज़ सौंप दिया', endAsk: 'क्या अब लोकेशन भेजना बंद करें?', ended: 'लोकेशन भेजना बंद हो गया।',
      keepOpen: 'यह स्क्रीन खुली रखें: जब तक खुली है, लोकेशन जाती रहेगी।', active: '🚑 एम्बुलेंस यात्रा चालू: खोलें',
      to: 'ले जाएँ', status: 'स्थिति', local: 'यह लिंक सिर्फ़ इसी कंप्यूटर पर खुलेगा। भेजने के लिए ऐप को उसके ऑनलाइन (https) पते से खोलें।',
      back: '← वापस',
      st: { requested: 'अनुरोध भेजा', dispatched: 'एम्बुलेंस रास्ते में', picked_up: 'मरीज़ को ले लिया', at_hospital: 'अस्पताल पहुँचे', closed: 'बंद', cancelled: 'रद्द' }
    },
    gu: {
      btn: '🚑 ઍમ્બ્યુલન્સ: હમણાં હૉસ્પિટલ લઈ જાઓ', title: '🚑 ઍમ્બ્યુલન્સ', call: '📞 108 ઍમ્બ્યુલન્સને ફોન કરો',
      sending: 'ડૅશબોર્ડને વિનંતી મોકલાઈ રહી છે…', sent: 'વિનંતી {id} ડૅશબોર્ડ પર છે.',
      offline: 'નેટવર્ક નથી: નેટવર્ક આવતાં જ વિનંતી જશે. હમણાં 108 પર ફોન કરો.',
      gpsWait: 'લોકેશન શોધાઈ રહ્યું છે…', gps: 'લાઇવ લોકેશન {s} સેકન્ડ પહેલાં મોકલ્યું ({m} મીટર સુધી).', gpsQueued: 'લોકેશન મળ્યું ({m} મીટર સુધી). નેટવર્ક આવતાં મોકલાશે.',
      gpsNo: 'લોકેશન બંધ છે. આ ઍપને લોકેશનની પરવાનગી આપો, અથવા 108ને ગામનું નામ કહો.',
      share: 'લાઇવ લોકેશન મોકલો', wa: 'વૉટ્સઍપ', sms: 'SMS',
      shareText: '{name}, {age} વર્ષ માટે ઍમ્બ્યુલન્સ જોઈએ (સિલિકોસિસ તપાસ, ઊંચું જોખમ). હૉસ્પિટલ: {h}. લાઇવ લોકેશન: {url}',
      end: 'લોકેશન મોકલવું બંધ કરો: દર્દી સોંપ્યો', endAsk: 'હવે લોકેશન મોકલવું બંધ કરીએ?', ended: 'લોકેશન મોકલવું બંધ થયું.',
      keepOpen: 'આ સ્ક્રીન ખુલ્લી રાખો: ખુલ્લી હોય ત્યાં સુધી લોકેશન જાય છે.', active: '🚑 ઍમ્બ્યુલન્સ યાત્રા ચાલુ: ખોલો',
      to: 'લઈ જાઓ', status: 'સ્થિતિ', local: 'આ લિંક ફક્ત આ કમ્પ્યુટર પર ખુલશે. મોકલવા માટે ઍપને તેના ઑનલાઇન (https) સરનામેથી ખોલો.',
      back: '← પાછા',
      st: { requested: 'વિનંતી મોકલી', dispatched: 'ઍમ્બ્યુલન્સ રસ્તામાં', picked_up: 'દર્દીને લીધા', at_hospital: 'હૉસ્પિટલ પહોંચ્યા', closed: 'બંધ', cancelled: 'રદ' }
    },
    pa: {
      btn: '🚑 ਐਂਬੂਲੈਂਸ: ਹੁਣੇ ਹਸਪਤਾਲ ਲੈ ਜਾਓ', title: '🚑 ਐਂਬੂਲੈਂਸ', call: '📞 108 ਐਂਬੂਲੈਂਸ ਨੂੰ ਫ਼ੋਨ ਕਰੋ',
      sending: 'ਡੈਸ਼ਬੋਰਡ ਨੂੰ ਬੇਨਤੀ ਭੇਜੀ ਜਾ ਰਹੀ ਹੈ…', sent: 'ਬੇਨਤੀ {id} ਡੈਸ਼ਬੋਰਡ ਉੱਤੇ ਹੈ।',
      offline: 'ਨੈੱਟਵਰਕ ਨਹੀਂ: ਨੈੱਟਵਰਕ ਆਉਂਦੇ ਹੀ ਬੇਨਤੀ ਜਾਵੇਗੀ। ਹੁਣੇ 108 ਉੱਤੇ ਫ਼ੋਨ ਕਰੋ।',
      gpsWait: 'ਲੋਕੇਸ਼ਨ ਲੱਭੀ ਜਾ ਰਹੀ ਹੈ…', gps: 'ਲਾਈਵ ਲੋਕੇਸ਼ਨ {s} ਸਕਿੰਟ ਪਹਿਲਾਂ ਭੇਜੀ ({m} ਮੀਟਰ ਤੱਕ)।', gpsQueued: 'ਲੋਕੇਸ਼ਨ ਮਿਲ ਗਈ ({m} ਮੀਟਰ ਤੱਕ)। ਨੈੱਟਵਰਕ ਆਉਣ ਉੱਤੇ ਭੇਜੀ ਜਾਵੇਗੀ।',
      gpsNo: 'ਲੋਕੇਸ਼ਨ ਬੰਦ ਹੈ। ਇਸ ਐਪ ਨੂੰ ਲੋਕੇਸ਼ਨ ਦੀ ਇਜਾਜ਼ਤ ਦਿਓ, ਜਾਂ 108 ਨੂੰ ਪਿੰਡ ਦਾ ਨਾਂ ਦੱਸੋ।',
      share: 'ਲਾਈਵ ਲੋਕੇਸ਼ਨ ਭੇਜੋ', wa: 'ਵਟਸਐਪ', sms: 'SMS',
      shareText: '{name}, {age} ਸਾਲ ਲਈ ਐਂਬੂਲੈਂਸ ਚਾਹੀਦੀ ਹੈ (ਸਿਲੀਕੋਸਿਸ ਜਾਂਚ, ਉੱਚ ਖ਼ਤਰਾ)। ਹਸਪਤਾਲ: {h}। ਲਾਈਵ ਲੋਕੇਸ਼ਨ: {url}',
      end: 'ਲੋਕੇਸ਼ਨ ਭੇਜਣਾ ਬੰਦ ਕਰੋ: ਮਰੀਜ਼ ਸੌਂਪ ਦਿੱਤਾ', endAsk: 'ਕੀ ਹੁਣ ਲੋਕੇਸ਼ਨ ਭੇਜਣਾ ਬੰਦ ਕਰੀਏ?', ended: 'ਲੋਕੇਸ਼ਨ ਭੇਜਣਾ ਬੰਦ ਹੋ ਗਿਆ।',
      keepOpen: 'ਇਹ ਸਕਰੀਨ ਖੁੱਲ੍ਹੀ ਰੱਖੋ: ਜਦ ਤੱਕ ਖੁੱਲ੍ਹੀ ਹੈ, ਲੋਕੇਸ਼ਨ ਜਾਂਦੀ ਰਹੇਗੀ।', active: '🚑 ਐਂਬੂਲੈਂਸ ਯਾਤਰਾ ਚਾਲੂ: ਖੋਲ੍ਹੋ',
      to: 'ਲੈ ਜਾਓ', status: 'ਸਥਿਤੀ', local: 'ਇਹ ਲਿੰਕ ਸਿਰਫ਼ ਇਸ ਕੰਪਿਊਟਰ ਉੱਤੇ ਖੁੱਲ੍ਹੇਗਾ। ਭੇਜਣ ਲਈ ਐਪ ਨੂੰ ਉਸਦੇ ਔਨਲਾਈਨ (https) ਪਤੇ ਤੋਂ ਖੋਲ੍ਹੋ।',
      back: '← ਵਾਪਸ',
      st: { requested: 'ਬੇਨਤੀ ਭੇਜੀ', dispatched: 'ਐਂਬੂਲੈਂਸ ਰਸਤੇ ਵਿੱਚ', picked_up: 'ਮਰੀਜ਼ ਨੂੰ ਲੈ ਲਿਆ', at_hospital: 'ਹਸਪਤਾਲ ਪਹੁੰਚੇ', closed: 'ਬੰਦ', cancelled: 'ਰੱਦ' }
    },
    bn: {
      btn: '🚑 অ্যাম্বুলেন্স: এখনই হাসপাতালে নিন', title: '🚑 অ্যাম্বুলেন্স', call: '📞 108 অ্যাম্বুলেন্সে ফোন করুন',
      sending: 'ড্যাশবোর্ডে অনুরোধ পাঠানো হচ্ছে…', sent: 'অনুরোধ {id} ড্যাশবোর্ডে আছে।',
      offline: 'নেটওয়ার্ক নেই: নেটওয়ার্ক এলেই অনুরোধ যাবে। এখনই 108-এ ফোন করুন।',
      gpsWait: 'লোকেশন খোঁজা হচ্ছে…', gps: 'লাইভ লোকেশন {s} সেকেন্ড আগে পাঠানো হয়েছে ({m} মিটার পর্যন্ত)।', gpsQueued: 'লোকেশন পাওয়া গেছে ({m} মিটার পর্যন্ত)। নেটওয়ার্ক এলে পাঠানো হবে।',
      gpsNo: 'লোকেশন বন্ধ। এই অ্যাপকে লোকেশনের অনুমতি দিন, অথবা 108-কে গ্রামের নাম বলুন।',
      share: 'লাইভ লোকেশন পাঠান', wa: 'হোয়াটসঅ্যাপ', sms: 'SMS',
      shareText: '{name}, {age} বছরের জন্য অ্যাম্বুলেন্স দরকার (সিলিকোসিস পরীক্ষা, উচ্চ ঝুঁকি)। হাসপাতাল: {h}। লাইভ লোকেশন: {url}',
      end: 'লোকেশন পাঠানো বন্ধ করুন: রোগী হস্তান্তর হয়েছে', endAsk: 'এখন লোকেশন পাঠানো বন্ধ করবেন?', ended: 'লোকেশন পাঠানো বন্ধ হয়েছে।',
      keepOpen: 'এই স্ক্রিন খোলা রাখুন: যতক্ষণ খোলা, লোকেশন যাবে।', active: '🚑 অ্যাম্বুলেন্স যাত্রা চলছে: খুলুন',
      to: 'নিয়ে যান', status: 'অবস্থা', local: 'এই লিংক শুধু এই কম্পিউটারে খুলবে। পাঠাতে অ্যাপটি তার অনলাইন (https) ঠিকানা থেকে খুলুন।',
      back: '← ফিরে যান',
      st: { requested: 'অনুরোধ পাঠানো হয়েছে', dispatched: 'অ্যাম্বুলেন্স পথে', picked_up: 'রোগীকে নেওয়া হয়েছে', at_hospital: 'হাসপাতালে পৌঁছেছে', closed: 'বন্ধ', cancelled: 'বাতিল' }
    }
  };
  var FALLBACK = { raj: 'hi', mai: 'hi', doi: 'hi', brx: 'hi', sa: 'hi', sat: 'hi', ne: 'hi', mr: 'hi', kok: 'hi', ur: 'hi', sd: 'hi', ks: 'hi', as: 'bn', mni: 'bn' };
  function L() { var l = (window.PMI18n && window.PMI18n.lang) || 'en'; return W[l] || W[FALLBACK[l]] || W.en; }
  function t(key, vars) {
    var s = L()[key]; if (s === undefined) s = W.en[key];
    return String(s).replace(/\{(\w+)\}/g, function (m, k) { return vars && vars[k] !== undefined ? vars[k] : m; });
  }
  function stLabel(st) { return (L().st || W.en.st)[st] || W.en.st[st] || st; }

  // ---------- the trip, kept on the phone ----------
  var KEY = 'pm-amb';
  var trip = null, watchId = null, lastSentAt = 0, sending = false, wakeLock = null, tick = null;
  function load() { try { trip = JSON.parse(LS.getItem(KEY) || 'null'); } catch (e) { trip = null; } return trip; }
  function save() { if (trip) LS.setItem(KEY, JSON.stringify(trip)); else LS.removeItem(KEY); }
  function F() { return window.PMField || {}; }
  function cfg() { return (F().cfg && F().cfg()) || {}; }
  function server() { return cfg().server || location.origin; }
  function headers() { return { 'Content-Type': 'application/json', 'x-field-key': cfg().key || '', 'x-device-id': (F().deviceId || '') }; }
  function post(path, body) {
    return fetch(server() + path, { method: 'POST', headers: headers(), body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) { var e = new Error(j.error || r.status); e.status = r.status; throw e; } return j; }); });
  }
  function trackUrl() { return trip && trip.trackPath ? server() + trip.trackPath : ''; }
  function mapsUrl() { return trip && trip.loc ? 'https://maps.google.com/?q=' + trip.loc.lat + ',' + trip.loc.lng : ''; }
  function shareText() {
    var w = trip.worker;
    return t('shareText', { name: w.name, age: w.age || '?', h: (trip.hospital && trip.hospital.name) || '—', url: trackUrl() || mapsUrl() || '—' });
  }

  // ---------- server ----------
  function createRequest() {
    if (!trip || trip.id || sending) return;
    sending = true; render();
    post('/api/ambulance', {
      clientId: trip.clientId, worker: trip.worker, risk: trip.risk, screener: trip.screener, camp: trip.camp,
      location: trip.loc || null, reason: trip.reason || ''
    }).then(function (j) {
      trip.id = j.id; trip.token = j.token; trip.trackPath = j.trackPath; trip.status = j.status;
      if (j.hospital) trip.hospital = j.hospital;
      trip.err = ''; lastSentAt = trip.loc ? Date.now() : 0; trip.sentAt = trip.loc ? Date.now() : 0;
      save();
    }).catch(function (e) { trip.err = e.status ? e.message : 'offline'; })
      .then(function () { sending = false; render(); });
  }
  function sendLocation(force) {
    if (!trip || !trip.loc || sending) return;
    if (!trip.id) return createRequest();
    if (!force && Date.now() - lastSentAt < 5000) return;
    sending = true; lastSentAt = Date.now();
    post('/api/ambulance/' + encodeURIComponent(trip.id) + '/location', { token: trip.token, lat: trip.loc.lat, lng: trip.loc.lng, accuracy: trip.loc.accuracy })
      .then(function (j) {
        trip.status = j.status; trip.sentAt = Date.now(); trip.err = '';
        if (j.hospital) trip.hospital = j.hospital;
        if (j.vehicle) trip.vehicle = j.vehicle;
        save();
        if (!j.active) stopGps();
      }).catch(function (e) { trip.err = e.status ? e.message : 'offline'; })
      .then(function () { sending = false; render(); });
  }

  // ---------- GPS and screen ----------
  function startGps() {
    if (watchId !== null || !navigator.geolocation) { if (!navigator.geolocation && trip) { trip.gpsErr = true; render(); } return; }
    watchId = navigator.geolocation.watchPosition(function (p) {
      if (!trip) return;
      trip.loc = { lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6), accuracy: Math.round(p.coords.accuracy || 0) };
      trip.gpsErr = false; save();
      sendLocation(false); render();
    }, function () { if (trip) { trip.gpsErr = !trip.loc; render(); } }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
    // Keep the screen on while sharing: a locked phone stops sending the location.
    try { if (navigator.wakeLock) navigator.wakeLock.request('screen').then(function (w) { wakeLock = w; }).catch(function () {}); } catch (e) { /* not supported */ }
    if (!tick) tick = setInterval(function () {
      if (!trip) return;
      if (!trip.id) createRequest(); else if (trip.loc && Date.now() - lastSentAt > 15000) sendLocation(true); // keep alive / retry
      render();
    }, 3000);
  }
  function stopGps() {
    if (watchId !== null && navigator.geolocation) navigator.geolocation.clearWatch(watchId);
    watchId = null;
    if (tick) { clearInterval(tick); tick = null; }
    try { if (wakeLock) wakeLock.release(); } catch (e) { /* gone */ }
    wakeLock = null;
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && trip && watchId !== null && navigator.wakeLock && !wakeLock) {
      navigator.wakeLock.request('screen').then(function (w) { wakeLock = w; }).catch(function () {});
    }
  });
  window.addEventListener('online', function () { if (trip) { if (!trip.id) createRequest(); else sendLocation(true); } });

  // ---------- screen ----------
  function view() {
    var v = $('v-amb');
    if (v) return v;
    v = document.createElement('section'); v.id = 'v-amb'; v.className = 'view'; v.hidden = true;
    document.querySelector('main').appendChild(v);
    v.addEventListener('click', function (e) {
      var id = e.target && e.target.id;
      if (id === 'amb-share') { e.preventDefault(); share(); }
      if (id === 'amb-end') { e.preventDefault(); end(); }
      if (id === 'amb-back') { e.preventDefault(); back(); }
    });
    return v;
  }
  function render() {
    var v = view();
    if (!trip || v.hidden) { homeBanner(); return; }
    var w = trip.worker, h = trip.hospital, txt = encodeURIComponent(shareText());
    var gps = trip.gpsErr ? '<p class="msg err">' + esc(t('gpsNo')) + '</p>' :
      !trip.loc ? '<p class="msg">' + esc(t('gpsWait')) + '</p>' :
        trip.id && trip.sentAt ? '<p class="msg ok">' + esc(t('gps', { s: Math.max(0, Math.round((Date.now() - trip.sentAt) / 1000)), m: trip.loc.accuracy })) + '</p>' :
          '<p class="msg">' + esc(t('gpsQueued', { m: trip.loc.accuracy })) + '</p>';
    var req = trip.id ? '<p class="msg ok">' + esc(t('sent', { id: trip.id })) + '</p>' :
      trip.err === 'offline' ? '<p class="msg err">' + esc(t('offline')) + '</p>' :
        trip.err ? '<p class="msg err">' + esc(trip.err) + '</p>' : '<p class="msg">' + esc(t('sending')) + '</p>';
    var localOnly = trip.trackPath && /^(http:\/\/)?(localhost|127\.0\.0\.1)/.test(server());
    v.innerHTML =
      '<div class="steps">' + esc(t('title')) + '</div>' +
      '<a class="btn big amb" id="amb-call" href="tel:108">' + esc(t('call')) + '</a>' +
      '<div class="card amb-card"><div><b>' + esc(w.name) + '</b>' + (w.age ? ', ' + esc(w.age) : '') + ' · ' + esc(w.workerId) +
        (trip.risk ? ' <span class="tier t' + trip.risk.tier + '">T' + trip.risk.tier + ' · ' + trip.risk.score + '</span>' : '') + '</div>' +
        (h ? '<div class="sub">' + esc(t('to')) + ': <b>' + esc(h.name) + '</b>' + (h.phone ? ' · <a href="tel:' + esc(h.phone) + '">' + esc(h.phone) + '</a>' : '') + '</div>' : '') +
        '<div class="sub">' + esc(t('status')) + ': <b>' + esc(stLabel(trip.status || 'requested')) + '</b>' + (trip.vehicle ? ' · ' + esc(trip.vehicle) : '') + '</div>' +
      '</div>' + req + gps +
      '<div class="row"><button class="btn" id="amb-share" type="button">' + esc(t('share')) + '</button></div>' +
      '<div class="row"><a class="btn ghost" id="amb-wa" target="_blank" rel="noopener" href="https://wa.me/?text=' + txt + '">' + esc(t('wa')) + '</a>' +
        '<a class="btn ghost" id="amb-sms" href="sms:?&body=' + txt + '">' + esc(t('sms')) + '</a></div>' +
      (localOnly ? '<div class="notice">' + esc(t('local')) + '</div>' : '') +
      '<div class="notice">' + esc(t('keepOpen')) + '</div>' +
      '<div class="row"><button class="btn ghost small" id="amb-back" type="button">' + esc(t('back')) + '</button>' +
        '<button class="btn small" id="amb-end" type="button">' + esc(t('end')) + '</button></div>';
  }
  function homeBanner() {
    var home = $('v-home'); if (!home) return;
    var b = $('amb-open');
    if (!trip) { if (b) b.hidden = true; return; }
    if (!b) {
      b = document.createElement('button'); b.id = 'amb-open'; b.type = 'button'; b.className = 'btn big amb';
      b.addEventListener('click', open);
      home.insertBefore(b, home.firstChild);
    }
    b.hidden = false; b.textContent = t('active');
  }
  function showView() {
    var v = view();
    document.querySelectorAll('.view').forEach(function (x) { x.hidden = x !== v; });
    window.scrollTo(0, 0);
    render();
  }

  // ---------- actions ----------
  function share() {
    var url = trackUrl() || mapsUrl(), text = shareText();
    if (navigator.share) {
      navigator.share({ title: t('title'), text: text }).catch(function () {});
    } else {
      try { navigator.clipboard.writeText(text); } catch (e) { /* no clipboard */ }
      window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
    }
    return url;
  }
  function end() {
    if (!trip) return;
    if (!window.confirm(t('endAsk'))) return;
    var done = trip;
    stopGps(); trip = null; save();
    if (done.id) post('/api/ambulance/' + encodeURIComponent(done.id) + '/end', { token: done.token, status: 'closed' }).catch(function () {});
    if (F().show) F().show('home'); else back();
  }
  function back() {
    var c = F().cur && F().cur();
    if (F().show) F().show(c && c.risk && trip && c.clientId === trip.clientId ? 'result' : 'home');
    homeBanner();
  }
  /** From the result screen: start a trip for this worker (or open the one already on). */
  function start(info) {
    if (!trip || trip.clientId !== info.clientId) {
      trip = {
        clientId: info.clientId, worker: info.worker, risk: info.risk, screener: info.screener, camp: info.camp,
        hospital: info.hospitalName ? { name: info.hospitalName } : null, loc: info.location ? { lat: info.location.lat, lng: info.location.lng, accuracy: Math.round(info.location.accuracy || 0) } : null,
        reason: info.reason || '', status: 'requested', startedAt: Date.now()
      };
      save();
    }
    showView(); startGps(); createRequest();
  }
  function open() { if (!load()) return; showView(); startGps(); if (!trip.id) createRequest(); else sendLocation(true); }

  window.PMAmb = { start: start, open: open, label: function () { return t('btn'); }, active: function () { return !!trip; } };

  // A trip that was on when the app closed goes on (the home screen shows a red button to open it).
  if (load()) { startGps(); setTimeout(homeBanner, 0); }
  document.addEventListener('pm-home', homeBanner);
})();
