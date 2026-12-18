/*
 * Builds the clickable prototype: dist/preview/index.html (+ seed.json).
 * Both real apps run inside it against an in-browser copy of the server (preview/mock.js).
 *   node scripts/seed.js && node preview/build.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const OUT = path.join(ROOT, 'dist', 'preview');
fs.mkdirSync(OUT, { recursive: true });

const libs = ['public/lib/risk.js', 'public/lib/acoustic.js', 'public/lib/synth.js', 'public/lib/hospitals.js', 'public/lib/report.js', 'public/lib/speech-parse.js', 'public/lib/batch.js'].map(f => [path.basename(f), read(f)]);
const iconData = 'data:image/svg+xml;base64,' + Buffer.from(read('public/field/icon.svg')).toString('base64');
const markData = 'data:image/png;base64,' + fs.readFileSync(path.join(ROOT, 'public/brand/plinkmind-logo.png')).toString('base64');

function inline(htmlFile, css, js, shim) {
  let h = read(htmlFile);
  h = h.replace(/<link rel="manifest"[^>]*>\n?/, '').replace(/<link rel="icon"[^>]*>\n?/, '');
  h = h.replace('<link rel="stylesheet" href="style.css">', '<style>' + css + '</style>');
  h = h.replace(/src="\.\.\/field\/icon\.svg"/g, 'src="' + iconData + '"');
  h = h.replace(/src="\.\.\/brand\/plinkmind-logo\.png"/g, 'src="' + markData + '"');
  for (const [name, code] of libs) h = h.replace(new RegExp('<script src="\\.\\./lib/' + name.replace('.', '\\.') + '"></script>'), () => '<script>' + code + '</script>');
  h = h.replace('<script src="app.js"></script>', () => '<script>' + js + '</script>');
  if (fs.existsSync(path.join(ROOT, path.dirname(htmlFile), 'i18n-auto.js'))) h = h.replace('<script src="i18n-auto.js"></script>', () => '<script>' + read(path.join(path.dirname(htmlFile), 'i18n-auto.js')) + '</script>');
  if (fs.existsSync(path.join(ROOT, path.dirname(htmlFile), 'ambulance.js'))) h = h.replace('<script src="ambulance.js"></script>', () => '<script>' + read(path.join(path.dirname(htmlFile), 'ambulance.js')) + '</script>');
  if (fs.existsSync(path.join(ROOT, path.dirname(htmlFile), 'i18n-extra.js'))) h = h.replace('<script src="i18n-extra.js"></script>', () => '<script>' + read(path.join(path.dirname(htmlFile), 'i18n-extra.js')) + '</script>');
  if (fs.existsSync(path.join(ROOT, path.dirname(htmlFile), 'i18n-voice.js'))) h = h.replace('<script src="i18n-voice.js"></script>', () => '<script>' + read(path.join(path.dirname(htmlFile), 'i18n-voice.js')) + '</script>');
  if (fs.existsSync(path.join(ROOT, path.dirname(htmlFile), 'i18n.js'))) h = h.replace('<script src="i18n.js"></script>', () => '<script>' + read(path.join(path.dirname(htmlFile), 'i18n.js')) + '</script>');
  h = h.replace('<head>', () => '<head><script>' + shim + '</script>');
  // the preview has no microphone: voice.js runs with simulated answers (PMPreview.voiceSim)
  h = h.replace('<script type="module" src="voice.js"></script>', () => '<script type="module">' + read('public/field/voice.js') + '</script>');
  if (/src="\.\.\/lib|href="style\.css"|src="app\.js"|src="i18n\.js"|src="i18n-extra\.js"|src="ambulance\.js"|src="i18n-auto\.js"/.test(h)) throw new Error('Unresolved asset in ' + htmlFile);
  return h;
}

const commonShim = `window.PMPreview=parent.PMPreview;window.fetch=parent.PMPreview.fetch;
document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[href^="#"]');if(a)e.preventDefault();},true);`;
const field = inline('public/field/index.html', read('public/field/style.css'), read('public/field/app.js'),
  commonShim + 'window.PMIDB=parent.PMPreview.field().idb;window.PMStorage=parent.PMPreview.field().storage;');
const dash = inline('public/dashboard/index.html', read('public/dashboard/style.css'), read('public/dashboard/app.js'),
  commonShim + 'window.PMSession=parent.PMPreview.session();');

// Seed: demo database without audio file references
const dbFile = path.join(ROOT, 'data', 'db.json');
if (!fs.existsSync(dbFile)) throw new Error('Run node scripts/seed.js first');
const seed = JSON.parse(fs.readFileSync(dbFile, 'utf8'));
seed.screenings.forEach(s => s.sites.forEach(site => { site.audio = null; }));
seed.portalOutbox = seed.portalOutbox.map(m => ({ id: m.id, workerId: m.workerId, type: m.type, status: m.status, createdAt: m.createdAt, deliveredAt: m.deliveredAt }));
fs.writeFileSync(path.join(OUT, 'seed.json'), JSON.stringify(seed));

const js = s => JSON.stringify(s).replace(/<\//g, '<\\/').replace(/<!--/g, '<\\!--');
let page = read('preview/shell.html');
page = page.replace('/*LIBS*/', () => libs.map(l => l[1]).join('\n') + '\n' + read('preview/mock.js'));
page = page.replace('/*FIELD_SRC*/null', () => js(field)).replace('/*DASH_SRC*/null', () => js(dash));
page = page.replace(/__ICON__/g, markData);
fs.writeFileSync(path.join(OUT, 'index.html'), page);
console.log('Built', path.join(OUT, 'index.html'), (page.length / 1024).toFixed(0) + ' KB; seed', (fs.statSync(path.join(OUT, 'seed.json')).size / 1024).toFixed(0) + ' KB');
