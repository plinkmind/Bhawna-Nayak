/*
 * Understanding spoken answers for the field form, in any language.
 * Input: text from Whisper (transcribed in the spoken language, or translated to English).
 * Output: values in the form's format: Roman-script names, digits, option keys.
 * Pure functions, shared by the phone (voice.js) and the tests.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PMSpeech = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ------------------------------------------------------------ normalising
  function norm(t) {
    return String(t || '').normalize('NFC').replace(/़/g, '').replace(/ँ/g, 'ं').toLowerCase()
      .replace(/[।॥.,!?'"“”‘’()\[\]:;]/g, ' ').replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
  }
  // Digits of every Indian script (and Arabic-Indic) to 0-9
  var DIGIT_ZERO = [0x0966, 0x09E6, 0x0A66, 0x0AE6, 0x0B66, 0x0BE6, 0x0C66, 0x0CE6, 0x0D66, 0x0660, 0x06F0];
  function asciiDigits(t) {
    return String(t || '').replace(/[०-९০-৯੦-੯૦-૯୦-୯௦-௯౦-౯೦-೯൦-൯٠-٩۰-۹]/g, function (c) {
      var cp = c.charCodeAt(0);
      for (var i = 0; i < DIGIT_ZERO.length; i++) if (cp >= DIGIT_ZERO[i] && cp <= DIGIT_ZERO[i] + 9) return String(cp - DIGIT_ZERO[i]);
      return c;
    });
  }
  function script(t) {
    t = String(t || '');
    if (/[ऀ-ॿ]/.test(t)) return 'devanagari';
    if (/[a-z]/i.test(t) && !/[^\u0000-ɏ\s\d.,'"!?()\-]/.test(t)) return 'latin';
    if (/[^\u0000-ɏ\s\d]/.test(t)) return 'other';
    return 'latin';
  }

  // ------------------------------------------------------------ silence / hallucination guard
  var NOISE = /^(thank you|thanks for watching|thanks|you|bye|okay|ok|hmm+|uh+|um+|\.+|धन्यवाद|शुक्रिया|सब्सक्राइब.*|subscribe.*|\[.*\]|\(.*\)|♪.*)$/i;
  function cleanHeard(t) { t = String(t || '').trim(); return NOISE.test(t.replace(/[.!]+$/, '').trim()) ? '' : t; }

  // ------------------------------------------------------------ skip / yes / no
  var SKIP = ['ખબર નથી', 'નથી', 'ਪਤਾ ਨਹੀਂ', 'ਨਹੀਂ', 'জানি না', 'নেই', 'नहीं', 'नही', 'नहि', 'पता नहीं', 'मालूम नहीं', 'नहीं है', 'कोई नहीं', 'छोड़ो', 'छोडो', 'आगे',
    'nahi', 'nahin', 'nai', 'pata nahi', 'no', 'none', 'nothing', 'skip', 'next', "don't know", 'dont know', 'not available', 'no number', 'there is no', 'i do not have', "i don't have"];
  var YES = ['हो', 'होय', 'हय', 'हँ', 'आम्', 'হয়', 'ହଁ', 'ஆம்', 'ஆமாம்', 'అవును', 'ಹೌದು', 'അതെ', 'ہاں', 'جی', 'ها', 'ہا', 'હા', 'હાજી', 'ਹਾਂ', 'ਹਾਂਜੀ', 'ਜੀ', 'হ্যাঁ', 'হাঁ', 'হ্যা', 'हाँ', 'हां', 'हा', 'हाँजी', 'जी', 'जी हां', 'पीता', 'पीते', 'पीती', 'करता', 'haan', 'han', 'ha', 'ji', 'yes', 'yeah', 'yep', 'i do', 'smoke', 'smokes', 'peeta', 'peete',
    // "it is there", "a little", "sometimes": the symptom is there
    'ho', 'has it', 'have it', 'there is', 'it is there', 'he has', 'she has', 'sometimes', 'a little', 'little bit', 'thoda', 'thodi', 'थोड़ा', 'थोड़ी', 'kabhi kabhi', 'कभी कभी', 'है', 'hai'];
  var NO = ['இல்லை', 'இல்ல', 'வேண்டாம்', 'కాదు', 'లేదు', 'వద్దు', 'ಇಲ್ಲ', 'ಇಲ್ಲಾ', 'ಬೇಡ', 'ഇല്ല', 'വേണ്ട', 'ନାହିଁ', 'ନା', 'नाही', 'नको', 'نہیں', 'نہ', 'نئیں', 'নহয়', 'নাই', 'নহয়',
    'ના', 'નહીં', 'નથી', 'ਨਹੀਂ', 'ਨਾ', 'না', 'নেই', 'नहीं', 'नही', 'नहि', 'ना', 'nahi', 'nahin', 'nai', 'na', 'no', 'not', 'never', "don't", 'dont', 'nope'];
  function words(t) { return norm(t).split(' '); }
  function hasPhrase(t, list) {
    var n = ' ' + norm(t) + ' ';
    return list.some(function (w) { return n.indexOf(' ' + norm(w) + ' ') >= 0; });
  }
  function isSkip(t) { return !!t && hasPhrase(t, SKIP) && words(t).length <= 6; }
  function parseYesNo(t) {
    if (!t) return null;
    if (hasPhrase(t, NO)) return false;
    if (hasPhrase(t, YES)) return true;
    return null;
  }

  // ------------------------------------------------------------ numbers
  var HI_NUM = ['', 'एक', 'दो', 'तीन', 'चार', 'पांच', 'छह', 'सात', 'आठ', 'नौ', 'दस',
    'ग्यारह', 'बारह', 'तेरह', 'चौदह', 'पंद्रह', 'सोलह', 'सत्रह', 'अठारह', 'उन्नीस', 'बीस',
    'इक्कीस', 'बाईस', 'तेईस', 'चौबीस', 'पच्चीस', 'छब्बीस', 'सत्ताईस', 'अट्ठाईस', 'उनतीस', 'तीस',
    'इकतीस', 'बत्तीस', 'तैंतीस', 'चौंतीस', 'पैंतीस', 'छत्तीस', 'सैंतीस', 'अड़तीस', 'उनतालीस', 'चालीस',
    'इकतालीस', 'बयालीस', 'तैंतालीस', 'चवालीस', 'पैंतालीस', 'छियालीस', 'सैंतालीस', 'अड़तालीस', 'उनचास', 'पचास',
    'इक्यावन', 'बावन', 'तिरेपन', 'चौवन', 'पचपन', 'छप्पन', 'सत्तावन', 'अट्ठावन', 'उनसठ', 'साठ',
    'इकसठ', 'बासठ', 'तिरसठ', 'चौंसठ', 'पैंसठ', 'छियासठ', 'सड़सठ', 'अड़सठ', 'उनहत्तर', 'सत्तर',
    'इकहत्तर', 'बहत्तर', 'तिहत्तर', 'चौहत्तर', 'पचहत्तर', 'छिहत्तर', 'सतहत्तर', 'अठहत्तर', 'उन्यासी', 'अस्सी',
    'इक्यासी', 'बयासी', 'तिरासी', 'चौरासी', 'पचासी', 'छियासी', 'सत्तासी', 'अट्ठासी', 'नवासी', 'नब्बे',
    'इक्यानवे', 'बानवे', 'तिरानवे', 'चौरानवे', 'पचानवे', 'छियानवे', 'सत्तानवे', 'अट्ठानवे', 'निन्यानवे', 'सौ'];
  var NUM_WORDS = {};
  HI_NUM.forEach(function (w, n) { if (w) NUM_WORDS[norm(w)] = n; });
  [['पाँच', 5], ['छः', 6], ['छे', 6], ['पन्द्रह', 15], ['चवालिस', 44], ['शून्य', 0], ['जीरो', 0],
   ['ek', 1], ['do', 2], ['teen', 3], ['char', 4], ['chaar', 4], ['paanch', 5], ['panch', 5], ['chhe', 6], ['saat', 7], ['aath', 8],
   ['nau', 9], ['das', 10], ['gyarah', 11], ['barah', 12], ['terah', 13], ['chaudah', 14], ['pandrah', 15], ['solah', 16],
   ['satrah', 17], ['atharah', 18], ['unnis', 19], ['bees', 20], ['bis', 20], ['pachis', 25], ['pachchis', 25], ['tees', 30],
   ['tis', 30], ['paintis', 35], ['chalis', 40], ['chaalis', 40], ['paintalis', 45], ['pachas', 50], ['pachaas', 50],
   ['pachpan', 55], ['saath', 60], ['sattar', 70], ['assi', 80], ['nabbe', 90]].forEach(function (p) { NUM_WORDS[norm(p[0])] = p[1]; });

  var EN_UNITS = { zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
    eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
  var EN_TENS = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };

  function parseNumber(t) {
    var a = asciiDigits(t), m = a.match(/\d+/);
    if (m) return Number(m[0]);
    var w = words(a);
    for (var i = 0; i < w.length; i++) {
      if (EN_TENS[w[i]] !== undefined) return EN_TENS[w[i]] + (EN_UNITS[w[i + 1]] !== undefined && EN_UNITS[w[i + 1]] < 10 ? EN_UNITS[w[i + 1]] : 0);
      if (EN_UNITS[w[i]] !== undefined && w[i] !== 'oh') return EN_UNITS[w[i]];
      if (w[i] === 'hundred') return 100;
    }
    for (var len = 2; len >= 1; len--) {
      for (var j = 0; j + len <= w.length; j++) {
        var k = w.slice(j, j + len).join(' ');
        if (NUM_WORDS[k] !== undefined) return NUM_WORDS[k];
      }
    }
    return null;
  }

  // Digit-by-digit (phone numbers): "nine eight seven ..." / "नौ आठ सात ..." / "98 76 ..."
  var DIGIT_WORDS = { zero: 0, oh: 0, o: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
  for (var d = 0; d <= 9; d++) { if (HI_NUM[d]) DIGIT_WORDS[norm(HI_NUM[d])] = d; }
  ['shunya', 'शून्य', 'जीरो', 'ज़ीरो'].forEach(function (w) { DIGIT_WORDS[norm(w)] = 0; });
  ['ek', 'do', 'teen', 'char', 'paanch', 'chhe', 'saat', 'aath', 'nau'].forEach(function (w, i) { DIGIT_WORDS[w] = i + 1; });
  DIGIT_WORDS[norm('पाँच')] = 5; DIGIT_WORDS[norm('छः')] = 6;
  function parseMobile(t) {
    var w = words(asciiDigits(t)), out = '';
    for (var i = 0; i < w.length; i++) {
      var x = w[i];
      if (/^\d+$/.test(x)) out += x;
      else if ((x === 'double' || x === 'डबल') && i + 1 < w.length) {
        var nx = /^\d$/.test(w[i + 1]) ? w[i + 1] : DIGIT_WORDS[w[i + 1]];
        if (nx !== undefined) { out += String(nx) + String(nx); i++; }
      } else if ((x === 'triple' || x === 'ट्रिपल') && i + 1 < w.length) {
        var tx = /^\d$/.test(w[i + 1]) ? w[i + 1] : DIGIT_WORDS[w[i + 1]];
        if (tx !== undefined) { out += String(tx) + String(tx) + String(tx); i++; }
      } else if (DIGIT_WORDS[x] !== undefined) out += String(DIGIT_WORDS[x]);
    }
    out = out.replace(/^(91|0)(?=\d{10}$)/, '');
    return /^[6-9]\d{9}$/.test(out) ? out : null;
  }

  // ------------------------------------------------------------ Devanagari -> Roman (names, places)
  var CONS = { 'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n', 'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'n',
    'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n', 'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
    'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v', 'श': 'sh', 'ष': 'sh',
    'स': 's', 'ह': 'h', 'ळ': 'l' };
  var NUKTA = { 'क': 'q', 'ख': 'kh', 'ग': 'g', 'ज': 'z', 'ड': 'r', 'ढ': 'rh', 'फ': 'f' };
  var VOW = { 'अ': 'a', 'आ': 'a', 'इ': 'i', 'ई': 'i', 'उ': 'u', 'ऊ': 'u', 'ऋ': 'ri', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'ऑ': 'o' };
  var MATRA = { 'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o' };

  function translitWord(w) {
    w = w.normalize('NFD');
    var units = []; // {c: consonant roman, v: vowel roman or null(=inherent) or '' (halant), tail: ''}
    for (var i = 0; i < w.length; i++) {
      var ch = w[i];
      if (CONS[ch]) {
        var r = CONS[ch];
        if (w[i + 1] === '़') { r = NUKTA[ch] || r; i++; }
        units.push({ c: r, v: null, tail: '' });
      } else if (MATRA[ch] !== undefined && units.length) units[units.length - 1].v = MATRA[ch];
      else if (ch === '्' && units.length) units[units.length - 1].v = '';
      else if (VOW[ch] !== undefined) units.push({ c: '', v: VOW[ch], tail: '' });
      else if ((ch === 'ं' || ch === 'ँ') && units.length) units[units.length - 1].tail += 'n';
      else if (ch === 'ः' && units.length) units[units.length - 1].tail += 'h';
      else if (/[a-z0-9]/i.test(ch)) units.push({ c: ch, v: '', tail: '' });
    }
    // schwa deletion: last inherent vowel, and V C(a) C V patterns
    var has = function (u) { return u && (u.v === null || (u.v && u.v.length)); };
    if (units.length > 1 && units[units.length - 1].v === null) units[units.length - 1].v = '';
    for (var k = units.length - 2; k >= 1; k--) {
      if (units[k].v === null && !units[k].tail && has(units[k - 1]) && units[k + 1].c && has(units[k + 1])) units[k].v = '';
    }
    var out = units.map(function (u) {
      var v = u.v === null ? 'a' : u.v, t = u.tail;
      if (t === 'n' && v === '' ) t = 'n';
      return u.c + v + t;
    }).join('');
    // anusvara before a labial reads as m (Ambedkar, Champa)
    out = out.replace(/n(?=[bpm])/g, 'm');
    return out;
  }
  // Gujarati, Gurmukhi and Bengali letters sit at a fixed distance from Devanagari in Unicode:
  // shift them, then romanise like Hindi. (Gurmukhi tippi = anusvara; addak and Bengali-only marks are dropped.)
  // Letters of other Indian scripts without a direct Devanagari twin
  var SPECIAL = { 0x0BA9: '\u0928', 0x0BB1: '\u0930', 0x0BB4: '\u0933', 0x0C31: '\u0930', 0x0D31: '\u0930', 0x0D34: '\u0933',
    0x0B5F: '\u092F', 0x0B71: '\u0935',
    0x0D7A: '\u0923\u094D', 0x0D7B: '\u0928\u094D', 0x0D7C: '\u0930\u094D', 0x0D7D: '\u0932\u094D', 0x0D7E: '\u0933\u094D', 0x0D7F: '\u0915\u094D' };
  function toDevanagari(t) {
    return String(t || '').replace(/[\u0980-\u0D7F]/g, function (c) {
      var cp = c.charCodeAt(0);
      if (cp === 0x0A70) return '\u0902';               // Gurmukhi tippi
      if (cp === 0x0A71) return '';                      // Gurmukhi addak (doubling)
      if (cp === 0x09CE) return '\u0924\u094D';          // Bengali khanda ta
      if (cp === 0x09DF) return '\u092F';               // Bengali ya with dot
      if (cp === 0x09F0) return '\u0930';               // Assamese ra
      if (cp === 0x09F1) return '\u0935';               // Assamese wa
      if (SPECIAL[cp] !== undefined) return SPECIAL[cp];
      var low = cp & 0x7F;
      if (low >= 0x66 && low <= 0x6F) return c;              // digits are handled elsewhere
      if (low === 0x55 || low === 0x56 || low === 0x57) return ''; // length marks
      return String.fromCharCode(cp - (cp & 0xFF80) + 0x0900); // same position in the Devanagari block
    }).replace(/[\u200C\u200D]/g, '');
  }
  // Bengali/Assamese, Gurmukhi, Gujarati, Odia, Tamil, Telugu, Kannada, Malayalam: same layout as Devanagari
  function isBrahmicOther(t) { return /[\u0980-\u0D7F]/.test(t); }
  function transliterate(t) {
    if (isBrahmicOther(t)) t = toDevanagari(t);
    return String(t || '').split(/\s+/).filter(Boolean).map(function (w) {
      var r = /[ऀ-ॿ]/.test(w) ? translitWord(w) : w;
      return r ? r.charAt(0).toUpperCase() + r.slice(1) : r;
    }).join(' ');
  }
  function titleCase(t) { return String(t || '').toLowerCase().replace(/(^|\s)([a-z])/g, function (m, s, c) { return s + c.toUpperCase(); }); }

  // Filler words people say around a name or place, in Hindi, Rajasthani and English (and in Whisper's English translations)
  var FILLER = ['मेरा', 'मेरी', 'मेरे', 'नाम', 'है', 'हैं', 'हूं', 'हूँ', 'हु', 'इसका', 'उसका', 'इनका', 'उनका', 'का', 'की', 'के', 'जी', 'मैं', 'में', 'से',
    'गांव', 'गाँव', 'ग्राम', 'गाम', 'तहसील', 'ब्लॉक', 'ब्लाक', 'ज़िला', 'जिला', 'रहता', 'रहती', 'रहते', 'काम', 'करता', 'करती', 'करते', 'वाला', 'वाली', 'म्हारो', 'म्हारी', 'छै', 'छे',
    'mera', 'meri', 'naam', 'hai', 'hoon', 'hu', 'ka', 'ki', 'ke', 'ji', 'main', 'mein', 'se', 'gaon', 'gav', 'gram', 'tehsil', 'block', 'zila', 'jila', 'rehta', 'kaam', 'karta',
    'my', 'name', 'is', "name's", 'his', 'her', 'i', "i'm", 'am', 'from', 'the', 'village', 'of', 'in', 'live', 'lives', 'living', 'it', "it's", 'its', 'called', 'this',
    'work', 'works', 'working', 'at', 'for', 'a',
    // Rajasthani / Marwari, as Sarvam writes it in Roman letters or Devanagari
    'mhara', 'mharo', 'mhari', 'mharu', 'maro', 'mero', 'mera', 'mhane', 'thharo', 'chhe', 'che', 'hun', 'म्हारा', 'म्हारे', 'मारो', 'मेरो', 'म्हाणो',
    'મારું', 'મારુ', 'નામ', 'છે', 'ગામ', 'હું', 'થી', 'માં', 'ਮੇਰਾ', 'ਨਾਮ', 'ਹੈ', 'ਪਿੰਡ', 'ਮੈਂ', 'ਤੋਂ', 'ਵਿੱਚ', 'ਦਾ', 'আমার', 'নাম', 'গ্রাম', 'আমি', 'থেকে', 'এর', 'tehsil', 'district', 'block', 'and', 'sir', 'madam', 'brother', 'sister'];
  // Fillers of other languages, written in their own script (converted to Devanagari before comparing)
  ['माझे', 'माझं', 'नाव', 'आहे', 'मेरो', 'हो', 'छ', 'तुमचें', 'म्हजें', 'नांव', 'आसा', 'हमर', 'अछि', 'मेरा', 'ऐ', 'मम', 'नाम', 'अस्ति', 'थांरो', 'म्हारो',
    'నా', 'పేరు', 'నేను', 'ನನ್ನ', 'ಹೆಸರು', 'ನಾನು', 'என்', 'என்னுடைய', 'பெயர்', 'நான்', 'എന്റെ', 'പേര്', 'ഞാൻ', 'ମୋ', 'ମୋର', 'ନାମ', 'ମୁଁ',
    'মোৰ', 'নাম', 'মই', 'আমাৰ', 'ગામ'].forEach(function (w) { FILLER.push(isBrahmicOther(w) ? toDevanagari(w) : w); });
  var FILLER_SET = {};
  FILLER.forEach(function (w) { FILLER_SET[norm(w)] = true; });
  function stripFiller(t) {
    return String(t || '').replace(/[।॥.,!?"“”()]/g, ' ').split(/\s+/).filter(function (w) { return w && !FILLER_SET[norm(w)]; }).join(' ').trim();
  }
  /** A name / place / company kept in the script it was spoken in (रमेश कुमार, ರಮೇಶ್), without the filler words
   *  around it ("मेरा नाम … है"). Null for Roman letters (parseText handles those) or nothing left. */
  function parseNative(t) {
    var ws = String(t || '').replace(/[।॥.,!?"“”()'‘’؟۔،]/g, ' ').split(/\s+/).filter(function (w) {
      if (!w) return false;
      if (FILLER_SET[norm(w)]) return false;
      if (isBrahmicOther(w) && FILLER_SET[norm(toDevanagari(w))]) return false;
      return true;
    });
    var s = ws.join(' ').trim();
    if (!s || s.length > 60 || /^\d+$/.test(s) || script(s) === 'latin') return null;
    if (s.replace(/[^\p{L}\p{M}]/gu, '').length < 2) return null;
    return s;
  }
  /** A name / place / company in Roman script. kind: 'name' | 'place' | 'org' */
  function parseText(t) {
    var s = stripFiller(t);
    if (!s || s.length > 60 || /^\d+$/.test(s)) return null;
    var sc = script(s);
    if (sc === 'latin') return titleCase(s);
    if (sc === 'devanagari') { var r = transliterate(s); return /[a-z]/i.test(r) ? r : null; }
    if (isBrahmicOther(s)) { var r2 = transliterate(stripFiller(toDevanagari(s))); return /[a-z]/i.test(r2) ? r2 : null; }
    return null; // other scripts: use the English translation instead
  }

  // English letters spelled out in Hindi ("आर जे 1234" = RJ1234)
  var LETTERS = { 'ए': 'A', 'बी': 'B', 'सी': 'C', 'डी': 'D', 'ई': 'E', 'एफ': 'F', 'जी': 'G', 'एच': 'H', 'आई': 'I', 'जे': 'J', 'के': 'K', 'एल': 'L',
    'एम': 'M', 'एन': 'N', 'ओ': 'O', 'पी': 'P', 'क्यू': 'Q', 'आर': 'R', 'एस': 'S', 'टी': 'T', 'यू': 'U', 'वी': 'V', 'डब्ल्यू': 'W', 'एक्स': 'X', 'वाई': 'Y', 'जेड': 'Z' };
  var ID_FILLER = {};
  ['card', 'number', 'no', 'id', 'is', 'my', 'the', 'नंबर', 'नम्बर', 'कार्ड', 'आईडी', 'मेरा', 'है', 'का', 'की'].forEach(function (w) { ID_FILLER[norm(w)] = 1; });
  var LETTER_KEYS = {};
  Object.keys(LETTERS).forEach(function (k) { LETTER_KEYS[norm(k)] = LETTERS[k]; });
  function parseId(t) {
    var s = asciiDigits(String(t || '')).replace(/[।.,!?"]/g, ' ').split(/\s+/).filter(Boolean)
      .filter(function (w) { return !ID_FILLER[norm(w)]; })
      .map(function (w) { return LETTER_KEYS[norm(w)] || w; }).join(' ');
    if (/[\u0900-\u097F\u0980-\u0AFF]/.test(s)) s = transliterate(s);
    s = s.toUpperCase().replace(/[^A-Z0-9]/g, '');
    return s.length >= 3 && /\d/.test(s) && s.length <= 20 ? s : null;
  }

  // ------------------------------------------------------------ choices
  var SEX = {
    F: ['பெண்', 'பெண்மணி', 'స్త్రీ', 'మహిళ', 'ఆడ', 'ಹೆಂಗಸು', 'ಮಹಿಳೆ', 'ಹೆಣ್ಣು', 'സ്ത്രീ', 'പെൺ', 'ସ୍ତ୍ରୀ', 'ମହିଳା', 'عورت', 'خاتون', 'মহিলা', 'নাৰী', 'মহিলা', 'স্ত্রী', 'ਔਰਤ', 'ਇਸਤਰੀ', 'સ્ત્રી', 'મહિલા', 'બાઈ',
      'महिला', 'औरत', 'स्त्री', 'लड़की', 'लडकी', 'बाई', 'लुगाई', 'female', 'woman', 'women', 'lady', 'girl', 'mahila', 'aurat', 'stri', 'ladki', 'she'],
    M: ['ஆண்', 'ஆண்மகன்', 'పురుషుడు', 'మగ', 'ಗಂಡಸು', 'ಪುರುಷ', 'ಗಂಡು', 'പുരുഷൻ', 'ആൺ', 'ପୁରୁଷ', 'مرد', 'آدمی', 'পুরুষ', 'পুৰুষ', 'ਮਰਦ', 'ਆਦਮੀ', 'ਪੁਰਸ਼', 'પુરુષ', 'માણસ',
      'पुरुष', 'आदमी', 'मर्द', 'लड़का', 'लडका', 'मरद', 'male', 'man', 'men', 'gent', 'boy', 'purush', 'aadmi', 'mard', 'ladka', 'he'],
    O: ['अन्य', 'other', 'transgender', 'ट्रांसजेंडर', 'किन्नर']
  };
  function parseChoice(t, table) {
    var n = ' ' + norm(t) + ' ';
    for (var key in table) {
      if (table[key].some(function (w) { var x = norm(w); return /^[a-z]{1,3}$/.test(x) ? n.indexOf(' ' + x + ' ') >= 0 : n.indexOf(x) >= 0; })) return key;
    }
    return null;
  }
  var MATERIAL = {
    quartzite: ['quartz', 'क्वार्ट्ज', 'क्वार्टज', 'क्वार्ट्स', 'क्वार्टजाइट', 'silica', 'सिलिका'],
    granite: ['granite', 'ग्रेनाइट', 'ग्रेनाईट'],
    slate: ['slate', 'स्लेट', 'kota', 'कोटा'],
    marble: ['marble', 'मार्बल', 'संगमरमर', 'मकराना'],
    limestone: ['lime', 'लाइम', 'चूना', 'चूने'],
    sandstone: ['sand', 'सैंड', 'सेंड', 'बलुआ', 'balua', 'लाल पत्थर', 'lal patthar', 'lal pathar', 'laal patthar', 'खंडा', 'khanda', 'red stone', 'sandstone'],
    other: ['other', 'mixed', 'दूसरा', 'अन्य', 'मिक्स', 'all kinds']
  };
  var OCCUPATION = {
    driller: ['drill', 'ड्रिल', 'blast', 'ब्लास्ट', 'बारूद', 'छेद', 'chhed', 'boring', 'बोरिंग'],
    crusher: ['crush', 'क्रश', 'क्रेशर', 'गिट्टी', 'gitti', 'तोड़', 'तोड', 'todna', 'todta', 'break'],
    cutter: ['cut', 'cutter', 'cutting', 'कटिंग', 'कट', 'कटाई', 'काट', 'kaat', 'katai', 'katta', 'gadhai', 'ghadai', 'tarash', 'gadai', 'गढ़ाई', 'गडाई', 'घड़ाई', 'घडाई', 'dress', 'ड्रेस', 'तराश', 'carv', 'chisel', 'polish', 'पॉलिश', 'chop'],
    loader: ['load', 'लोड', 'ढुलाई', 'dhulai', 'लदाई', 'ladai', 'लादना', 'ladna', 'ढोना', 'dhona', 'uthata', 'uthana', 'transport', 'ट्रांसपोर्ट', 'ट्रक', 'truck', 'driver', 'ड्राइवर', 'carry', 'उठाना', 'मजदूर', 'labour', 'labor', 'helper'],
    supervisor: ['supervis', 'सुपरवाइज', 'सुपरवाईज', 'मुंशी', 'munshi', 'manager', 'मैनेजर', 'mate', 'मेट', 'owner', 'मालिक', 'ठेकेदार', 'contractor']
  };

  var DISTRICT_HI = {
    Ajmer: 'अजमेर', Alwar: 'अलवर', Bharatpur: 'भरतपुर', Bhilwara: 'भीलवाड़ा', Bikaner: 'बीकानेर', Bundi: 'बूंदी',
    Chittorgarh: 'चित्तौड़गढ़', Dausa: 'दौसा', Dholpur: 'धौलपुर', Jaipur: 'जयपुर', Jhunjhunu: 'झुंझुनू', Jodhpur: 'जोधपुर',
    Karauli: 'करौली', Kota: 'कोटा', Nagaur: 'नागौर', Pali: 'पाली', Rajsamand: 'राजसमंद', Sikar: 'सीकर', Sirohi: 'सिरोही', Udaipur: 'उदयपुर'
  };
  function parseDistrict(t) {
    var n = norm(t);
    var keys = Object.keys(DISTRICT_HI);
    for (var i = 0; i < keys.length; i++) {
      if (n.indexOf(keys[i].toLowerCase()) >= 0 || n.indexOf(norm(DISTRICT_HI[keys[i]])) >= 0) return keys[i];
    }
    var ws = n.split(' ');
    for (var j = 0; j < keys.length; j++) {
      var h = norm(DISTRICT_HI[keys[j]]).slice(0, 3), e = keys[j].toLowerCase().slice(0, 4);
      if (ws.some(function (w) { return w.length >= 3 && (w.indexOf(h) === 0 || w.indexOf(e) === 0); })) return keys[j];
    }
    return null;
  }

  /**
   * Understand one answer for one field type.
   *  type: name | place | org | number | mobile | id | sex | district | material | occupation | yesno
   *  current: the field's current value (district: "yes" keeps it)
   */
  // Last resort for other scripts: compare consonant skeletons in Roman letters ("గ్రానైట్" → grnt = granite)
  // voicing is ignored too (Tamil has no g/d/b: கிரானைட் = kiranait ≈ granite)
  function skeleton(w) { return String(w || '').toLowerCase().replace(/[^a-z]/g, '').replace(/[aeiouyhw]/g, '').replace(/g/g, 'k').replace(/d/g, 't').replace(/b/g, 'p').replace(/j/g, 'c').replace(/(.)\1+/g, '$1'); }
  function fuzzyKey(text, table) {
    if (!isBrahmicOther(text) && !/[ऀ-ॿ]/.test(text)) return null;
    var ws = transliterate(toDevanagari(text)).split(/\s+/).map(skeleton).filter(function (w) { return w.length >= 3; });
    for (var key in table) {
      var cands = table[key].filter(function (w) { return /^[a-z ]+$/i.test(w); }).map(skeleton).filter(function (k) { return k.length >= 3; });
      if (ws.some(function (w) { return cands.indexOf(w) >= 0; })) return key;
    }
    return null;
  }
  function parseField(type, text, opts) {
    opts = opts || {};
    if (!text) return null;
    switch (type) {
      case 'name': case 'place': case 'org': return parseText(text);
      case 'number': { var n = parseNumber(text); return n !== null && n >= (opts.min || 0) && n <= (opts.max || 120) ? n : null; }
      case 'mobile': return parseMobile(text);
      case 'id': return parseId(text);
      case 'sex': return parseChoice(text, SEX);
      case 'material': return parseChoice(text, MATERIAL) || (isBrahmicOther(text) ? parseChoice(toDevanagari(text), MATERIAL) : null) || fuzzyKey(text, MATERIAL);
      case 'occupation': return parseChoice(text, OCCUPATION) || (isBrahmicOther(text) ? parseChoice(toDevanagari(text), OCCUPATION) : null) || fuzzyKey(text, OCCUPATION);
      case 'yesno': return parseYesNo(text);
      case 'district': {
        var dd = parseDistrict(text) || (isBrahmicOther(text) ? parseDistrict(toDevanagari(text)) : null);
        if (!dd) { var dt = {}; Object.keys(DISTRICT_HI).forEach(function (k) { dt[k] = [k]; }); dd = fuzzyKey(text, dt); }
        if (dd) return dd;
        return parseYesNo(text) === true && opts.current ? opts.current : null;
      }
    }
    return null;
  }

  return {
    norm: norm, asciiDigits: asciiDigits, script: script, cleanHeard: cleanHeard, isSkip: isSkip,
    parseNumber: parseNumber, parseMobile: parseMobile, transliterate: transliterate, toDevanagari: toDevanagari, parseText: parseText, parseNative: parseNative, parseId: parseId,
    parseYesNo: parseYesNo, parseDistrict: parseDistrict, parseField: parseField
  };
});
