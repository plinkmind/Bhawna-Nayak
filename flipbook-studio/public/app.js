{
/* ================= helpers ================= */
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
function h(tag,attrs,...kids){const e=document.createElement(tag);for(const k in attrs||{}){const v=attrs[k];if(v==null||v===false)continue;
  if(k==='class')e.className=v;else if(k==='style')e.style.cssText=v;else if(k==='text')e.textContent=v;else if(k.startsWith('on'))e.addEventListener(k.slice(2),v);else e.setAttribute(k,v===true?'':v)}
  for(const c of kids.flat(9)){if(c==null||c===false)continue;e.append(c.nodeType?c:String(c))}return e}
const IC={prev:'<path d="M15 18l-6-6 6-6"/>',next:'<path d="M9 6l6 6-6 6"/>',zin:'<circle cx="11" cy="11" r="7"/><path d="M21 21l-4-4M11 8v6M8 11h6"/>',zout:'<circle cx="11" cy="11" r="7"/><path d="M21 21l-4-4M8 11h6"/>',
 search:'<circle cx="11" cy="11" r="7"/><path d="M21 21l-4-4"/>',grid:'<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>',
 share:'<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>',dl:'<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
 full:'<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',x:'<path d="M6 6l12 12M18 6L6 18"/>',url:'<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
 page:'<path d="M6 3h9l3 3v15H6z"/><path d="M10 13h6M13 10l3 3-3 3"/>',video:'<polygon points="8 5 19 12 8 19"/>',audio:'<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 0 1 0 6"/>',
 image:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 17l-5-5-9 8"/>',note:'<path d="M4 4h16v12H8l-4 4z"/>',iframe:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18"/>',
 mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',tel:'<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',pin:'<path d="M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 turn:'<path d="M4 19v-3a6 6 0 0 1 6-6h10"/><path d="M15 5l5 5-5 5"/>',
 vol:'<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>',mute:'<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9l5 6M22 9l-5 6"/>',
 chart:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',lock:'<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',phone:'<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',palette:'<circle cx="12" cy="12" r="9"/><circle cx="8" cy="10" r="1.5"/><circle cx="12" cy="7" r="1.5"/><circle cx="16" cy="10" r="1.5"/><path d="M12 21a3 3 0 0 1 0-6h3"/>',code:'<path d="M8 7l-5 5 5 5M16 7l5 5-5 5"/>',fire:'<path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-7 1 2 2 3 3 3 0-3-1-5 0-8z"/>',shelf:'<path d="M3 20h18M5 20V6h3v14M10 20V4h3v16M15 20l2-13 3 .5-2 12.5"/>',form:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
 book:'<path d="M2 5c3-1 7-1 10 1 3-2 7-2 10-1v14c-3-1-7-1-10 1-3-2-7-2-10-1z"/><path d="M12 6v14"/>',trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'};
function icon(n){const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('class','i');s.innerHTML=IC[n]||'';return s}
const newId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const clone=o=>JSON.parse(JSON.stringify(o));
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const safeUrl=u=>typeof u==='string'&&/^https:\/\/[^\s"'<>]+$/i.test(u);
const fixUrl=u=>{u=(u||'').trim();if(!u)return '';if(!/^https?:\/\//i.test(u))u='https://'+u;return u.replace(/^http:/i,'https:')};
const ART_URL='https://claude.ai/artifact/S1bsLpRoLbvHUGZpDDrcP3';
const fmtDate=t=>t?new Date(t).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}):'';
let toastT;function toast(m){const t=$('#toast');t.textContent=m;t.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>t.hidden=true,3200)}
function ask(msg,ok='OK'){return new Promise(r=>{$('#askTxt').textContent=msg;$('#askYes').textContent=ok;$('#askOv').hidden=false;
  const done=v=>{$('#askOv').hidden=true;$('#askYes').onclick=$('#askNo').onclick=null;r(v)};$('#askYes').onclick=()=>done(true);$('#askNo').onclick=()=>done(false)})}
function prog(t,f,sub){$('#progOv').hidden=false;$('#progTxt').textContent=t;$('#progBar').style.width=Math.round((f||0)*100)+'%';$('#progSub').textContent=sub||''}
const progDone=()=>$('#progOv').hidden=true;
async function copy(text){try{await navigator.clipboard.writeText(text);toast('Copied.')}catch(e){toast('Copy is blocked here. Select the text and copy it.')}}
const loaded=new Set();function loadScript(src){return new Promise((ok,no)=>{if(loaded.has(src)){ok();return}const s=h('script',{src});s.onload=()=>{loaded.add(src);ok()};s.onerror=()=>{s.remove();no(new Error('A library could not load. Check your connection and try again.'))};document.head.append(s)})}
const LIB={qr:'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js',pdflib:'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js',zip:'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js'};
async function sha(t){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}
const devType=()=>/iPad|Tablet/i.test(navigator.userAgent)?'Tablet':/Mobi|Android|iPhone/i.test(navigator.userAgent)?'Mobile':'Desktop';
const tzName=()=>{try{return Intl.DateTimeFormat().resolvedOptions().timeZone||'Unknown'}catch(e){return 'Unknown'}};
const ls={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}}};

/* ================= self-hosted server mode ================= */
const API=!!(window.FLIP&&window.FLIP.api),BOOT=window.FLIP||{},ROOT=API?'/':'';
let me=null,readerTok=null;
async function api(method,url,body,type){
  const o={method,headers:{'X-Requested-With':'flip'},credentials:'same-origin'};
  if(body!==undefined){if(type){o.body=body;o.headers['Content-Type']=type}else{o.body=JSON.stringify(body);o.headers['Content-Type']='application/json'}}
  const r=await fetch(url,o);let d=null;try{d=await r.json()}catch(e){}
  if(!r.ok)throw Object.assign(new Error((d&&d.error)||('Request failed ('+r.status+')')),{status:r.status});return d}
const tq=()=>readerTok?'?k='+encodeURIComponent(readerTok):'';
const homeHref=API?'/':'#';let lastShelf=null;
const backBtn=(label='Home')=>h('a',{class:'btn sm back',href:homeHref,'aria-label':label},icon('prev'),h('span',{text:label}));
const bookHref=id=>API?'/flip-book/'+id+'.html':'#b-'+id,shelfHref=id=>API?'/s/'+id:'#s-'+id,shelfLink=id=>API?location.origin+'/s/'+id:ART_URL+'#s-'+id;

/* ================= platform capabilities ================= */
let db=null,assets=null,user=null,dl=null,uid=null,canEdit=false;
const localAssets=new Map(),local={books:new Map(),shelves:new Map(),leads:[],visits:{}};
const ready=(async()=>{
  if(API){try{me=await api('GET','/api/me')}catch(e){me={}}canEdit=!!(me&&me.user);$('#topUpload').hidden=!canEdit;navUser();return}
  const use=n=>window.claude&&claude.use?claude.use(n).catch(()=>null):Promise.resolve(null);
  [db,assets,user,dl]=await Promise.all(['db','assets','user','downloads'].map(use));
  if(user){try{uid=await user.id()}catch(e){}try{canEdit=!!(await user.canEdit())}catch(e){}}
  if(!db){canEdit=true;$('#localBanner').hidden=false}
  if(db&&!assets)canEdit=false;
  $('#topUpload').hidden=!canEdit;
})();
const src=id=>id?(localAssets.get(id)||(API?'/files/'+id+tq():'/_blob/'+id)):'';
async function upload(blob,type){
  if(API)return (await api('POST','/api/files',blob,type||blob.type||'application/octet-stream')).id;
  if(!assets){const id='L'+newId();localAssets.set(id,URL.createObjectURL(blob));return id}
  for(let t=0;t<3;t++){try{return (await assets.upload(blob,type?{type}:undefined)).id}
    catch(e){if(['store_unavailable','rate_limited','upstream_error'].includes(e&&e.code)&&t<2){await new Promise(r=>setTimeout(r,900*(t+1)+Math.random()*400));continue}
      throw new Error(e&&e.code==='too_large'?'That file is over the 20 MB limit.':e&&e.code==='unsupported_type'?'That file type is not supported.':e&&e.code==='quota_or_state'?'Storage is full. Delete some flipbooks first.':'Upload failed ('+((e&&e.code)||'error')+').')}}
}

/* ================= data store ================= */
const DEF={style:'magazine',rtl:false,sound:false,snd:true,shadow:true,bgType:'color',bg:'#2340c9',grad:0,bgImg:null,logo:null,ctrl:'dark',pager:true,thumbs:true,search:true,dl:true,share:true,fs:true,zoom:true,hl:'hover',
  overlay:{on:false,text:'Click to open'},cta:{on:false,text:'Shop now',url:''},lead:{on:false,after:3,title:'Get the full catalogue',msg:'Leave your details to keep reading.',name:true,email:true,phone:false,req:true},
  pw:{on:false,users:[]},domain:'',credit:true,arrows:true};
function norm(b){b.s=Object.assign(clone(DEF),b.s||{});for(const k of ['overlay','cta','lead','pw'])b.s[k]=Object.assign(clone(DEF[k]),(b.s||{})[k]||{});
  b.items=b.items||[];b.pages=b.pages||[];if(b.published==null)b.published=true;return b}
let chain=Promise.resolve();
const queue=fn=>(chain=chain.then(fn).catch(e=>{console.warn(e);toast('Could not save: '+((e&&e.message)||e&&e.code||'error'))}));
const S={
  async books(){if(!db)return [...local.books.values()];const q=await db.collection('books').get();return q.docs.map(d=>norm({id:d.id,...clone(d.data())}))},
  async book(id){if(!db)return local.books.get(id)||null;const d=await db.doc('books/'+id).get();return d.exists?norm({id,...clone(d.data())}):null},
  save(b){const {id,_text,...rest}=b;const body=clone(rest);body.updated=Date.now();b.updated=body.updated;
    if(!db){local.books.set(id,b);return Promise.resolve()}return queue(()=>db.doc('books/'+id).set(body))},
  async saveText(b,texts){if(!db){b._text=texts;return}const chunks=[];let c={},n=0;
    texts.forEach((t,i)=>{t=(t||'').slice(0,3000);if(n+t.length>150000){chunks.push(c);c={};n=0}c[i]=t;n+=t.length});chunks.push(c);
    for(let k=0;k<chunks.length;k++)await queue(()=>db.doc(`books/${b.id}/text/c${k}`).set({p:chunks[k]}))},
  async text(b){if(b._text)return b._text;if(!db)return [];const q=await db.collection(`books/${b.id}/text`).get();const out=[];q.docs.forEach(d=>Object.entries(d.data().p||{}).forEach(([i,t])=>out[+i]=t));b._text=out;return out},
  async del(b,all){if(!db){local.books.delete(b.id);return}const q=await db.collection(`books/${b.id}/text`).get();for(const d of q.docs)await queue(()=>db.doc(`books/${b.id}/text/${d.id}`).delete());
    await queue(()=>db.doc('books/'+b.id).delete());
    if(assets){const used=new Set();all.filter(x=>x.id!==b.id).forEach(x=>assetIds(x).forEach(a=>used.add(a)));for(const a of assetIds(b))if(!used.has(a))try{await assets.delete(a)}catch(e){}}},
  async shelves(){if(!db)return [...local.shelves.values()];const q=await db.collection('shelves').get();return q.docs.map(d=>({id:d.id,...clone(d.data())}))},
  async shelf(id){if(!db)return local.shelves.get(id)||null;const d=await db.doc('shelves/'+id).get();return d.exists?{id,...clone(d.data())}:null},
  saveShelf(s){const {id,...rest}=s;if(!db){local.shelves.set(id,s);return Promise.resolve()}return queue(()=>db.doc('shelves/'+id).set(clone(rest)))},
  delShelf(s){if(!db){local.shelves.delete(s.id);return Promise.resolve()}return queue(()=>db.doc('shelves/'+s.id).delete())}
};
S.shelfView=async id=>{const sh=await S.shelf(id);if(!sh)return null;const books=(await S.books()).filter(b=>(sh.books||[]).includes(b.id)&&(b.published||canEdit));
  return {title:sh.title,bg:sh.bg,books:books.map(b=>({id:b.id,title:b.title,cover:b.pages[0]&&b.pages[0].a}))}};
if(API)Object.assign(S,{
  async books(){return (await api('GET','/api/books')).map(norm)},
  async book(id){try{return norm(await api('GET','/api/books/'+id))}catch(e){if(e.status===404)return null;throw e}},
  pub(id){return api('GET','/api/public/books/'+id+tq())},
  save(b){const {id,_text,...rest}=b;const body=clone(rest);return queue(async()=>{const r=await api('PUT','/api/books/'+id,body);b.updated=r.updated;if(r.s&&r.s.pw)b.s.pw.users=r.s.pw.users})},
  saveText(b,texts){b._text=texts;return queue(()=>api('PUT','/api/books/'+b.id+'/text',{texts}))},
  async text(b){if(b._text)return b._text;const r=await api('GET','/api/public/books/'+b.id+'/text'+tq());b._text=r.texts||[];return b._text},
  del(b){return queue(()=>api('DELETE','/api/books/'+b.id))},
  shelves(){return api('GET','/api/shelves')},
  async shelfView(id){try{return await api('GET','/api/public/shelves/'+id)}catch(e){return null}},
  saveShelf(s){const {id,...rest}=s;return queue(()=>api('PUT','/api/shelves/'+id,rest))},
  delShelf(s){return queue(()=>api('DELETE','/api/shelves/'+s.id))}
});
const assetIds=b=>[...b.pages.map(p=>p.a),...b.items.map(i=>i.asset),b.s.logo,b.s.bgImg,b.pdf].filter(Boolean);
let saveT;function saveSoon(b){$('#saveState').textContent='Saving…';clearTimeout(saveT);saveT=setTimeout(()=>S.save(b).then(()=>$('#saveState').textContent=(db||API)?'All changes saved':'Not saved (this view)'),700)}

/* ================= PDF import ================= */
const pdfjs=window.pdfjsLib||window['pdfjs-dist/build/pdf'];
if(pdfjs)pdfjs.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
async function importPdf(file){
  if(!pdfjs)throw new Error('The PDF engine did not load. Check your connection and reload.');
  prog('Reading '+file.name,0);
  const buf=await file.arrayBuffer();let pdf;
  try{pdf=await pdfjs.getDocument({data:buf.slice(0)}).promise}catch(e){throw new Error(e&&e.name==='PasswordException'?'This PDF is password-protected. Remove the password and try again.':'That file could not be read as a PDF.')}
  const n=pdf.numPages,pages=[],texts=[],items=[];
  for(let i=1;i<=n;i++){
    prog(`Converting page ${i} of ${n}`,(i-1)/n,'Rendering and uploading pages');
    const pg=await pdf.getPage(i),v1=pg.getViewport({scale:1}),vp=pg.getViewport({scale:Math.min(3,1500/Math.max(v1.height,v1.width*0.75))});
    const c=h('canvas',{width:Math.round(vp.width),height:Math.round(vp.height)}),ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);
    await pg.render({canvasContext:ctx,viewport:vp}).promise;
    const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.85));
    pages.push({a:await upload(blob,'image/jpeg'),w:Math.round(vp.width),h:Math.round(vp.height)});
    try{texts.push((await pg.getTextContent()).items.map(t=>t.str).join(' ').replace(/\s+/g,' '))}catch(e){texts.push('')}
    try{for(const an of await pg.getAnnotations()){
      if(an.subtype!=='Link')continue;const r=vp.convertToViewportRectangle(an.rect),x=Math.min(r[0],r[2]),y=Math.min(r[1],r[3]);
      const it={id:newId(),p:i-1,x:x/vp.width,y:y/vp.height,w:Math.abs(r[2]-r[0])/vp.width,h:Math.abs(r[3]-r[1])/vp.height};
      if(an.url&&/^https?:/i.test(an.url)){it.type='url';it.url=fixUrl(an.url)}
      else if(an.dest){let d=an.dest;if(typeof d==='string')d=await pdf.getDestination(d);
        if(d&&typeof d[0]==='object'){it.type='page';it.page=await pdf.getPageIndex(d[0])+1}else if(d&&Number.isInteger(d[0])){it.type='page';it.page=d[0]+1}}
      if(it.type)items.push(it)}}catch(e){}
    c.width=c.height=0;
  }
  let pdfA=null;if(file.size<=20*1048576){prog('Saving the original PDF',1);try{pdfA=await upload(new Blob([buf],{type:'application/pdf'}),'application/pdf')}catch(e){}}
  return {pages,texts,items,pdf:pdfA};
}
async function createFromPdf(file){
  await ready;if(!canEdit){toast('Only editors can create flipbooks.');return}
  try{const r=await importPdf(file);
    const b=norm({id:newId(),title:file.name.replace(/\.pdf$/i,''),subtitle:'',created:Date.now(),published:true,pages:r.pages,items:r.items,pdf:r.pdf,s:{}});
    prog('Saving flipbook',1);await S.save(b);await S.saveText(b,r.texts);progDone();logEvent('convert',b.id);location.hash='e-'+b.id;
  }catch(e){progDone();toast(e.message||'Something went wrong.')}
}
async function replacePdf(b,file){
  try{const r=await importPdf(file);const keep=b.items.filter(it=>it.p<r.pages.length&&!it.fromPdf);
    b.pages=r.pages;b.pdf=r.pdf;b.items=[...keep,...r.items.map(i=>({...i,fromPdf:true}))];
    prog('Saving flipbook',1);await S.save(b);await S.saveText(b,r.texts);b._text=r.texts;progDone();toast('PDF replaced. Your link and settings stay the same.');openEditor(b.id);
  }catch(e){progDone();toast(e.message)}
}
/* sample book, drawn on canvas */
const SAMPLE=[['Spring Catalogue 2027','Northwind Outdoor','#1f6f5c',[]],['Trail jackets','Light shells for wet mornings','#e9e4da',[['Ridge Shell','₹6,499'],['Mistral Wind','₹4,299'],['Alder Rain','₹7,899'],['Kestrel Light','₹5,199']]],
 ['Day packs','Carry less, go further','#f1e7d3',[['Scout 18L','₹2,999'],['Summit 24L','₹3,799'],['Tarn 12L','₹2,199'],['Pika Sling','₹1,499']]],['Footwear','Grip for loose ground','#dde6ea',[['Scree Low','₹8,999'],['Talus Mid','₹10,499'],['Brook Sandal','₹3,299'],['Cairn Trail','₹7,499']]],
 ['Camp kitchen','Hot food anywhere','#efe0d6',[['Ember Stove','₹4,599'],['Ladle Pot Set','₹2,899'],['Spork Duo','₹399'],['Canyon Mug','₹699']]],['Shelter','Two-season tents','#e4e8dc',[['Bivy One','₹9,999'],['Meadow Two','₹14,499'],['Lark UL','₹18,999'],['Tarp 3x3','₹3,499']]],
 ['Sale picks','Up to 30% off this season','#f6dcd3',[['Ridge Shell','₹4,549'],['Scout 18L','₹2,099'],['Scree Low','₹6,299'],['Ember Stove','₹3,219']]],['Thank you','Visit a store or order online','#1f6f5c',[]]];
async function createSample(){
  await ready;if(!canEdit)return;const pages=[],texts=[];
  try{for(let i=0;i<SAMPLE.length;i++){prog('Drawing sample page '+(i+1),i/SAMPLE.length);const [t,sub,bg,items]=SAMPLE[i];
    const c=h('canvas',{width:800,height:1080}),x=c.getContext('2d'),dark=i===0||i===SAMPLE.length-1;x.fillStyle=bg;x.fillRect(0,0,800,1080);
    if(dark){x.fillStyle='#f4c95d';x.beginPath();x.arc(560,330,150,0,7);x.fill();x.fillStyle='#174f42';x.beginPath();x.moveTo(0,760);x.lineTo(260,420);x.lineTo(470,700);x.lineTo(620,520);x.lineTo(800,760);x.lineTo(800,1080);x.lineTo(0,1080);x.fill();
      x.fillStyle='#fff';x.font='600 28px sans-serif';x.fillText(sub.toUpperCase(),60,110);x.font='72px Georgia,serif';x.fillText(t,60,190);if(i===0){x.font='24px sans-serif';x.fillText('Sample catalogue. Not a real brand.',60,1010)}}
    else{x.fillStyle='#1d2320';x.font='60px Georgia,serif';x.fillText(t,60,130);x.font='26px sans-serif';x.fillStyle='#55605b';x.fillText(sub,60,175);
      items.forEach(([n,p],k)=>{const cx=60+(k%2)*350,cy=230+Math.floor(k/2)*400;x.fillStyle='#fff';x.fillRect(cx,cy,330,370);x.fillStyle=['#1f6f5c','#ff5a3c','#2340c9','#f4c95d'][k];x.beginPath();x.arc(cx+165,cy+140,90,0,7);x.fill();
        x.fillStyle='#1d2320';x.font='600 28px sans-serif';x.fillText(n,cx+24,cy+300);x.fillStyle='#55605b';x.font='26px sans-serif';x.fillText(p,cx+24,cy+340)});
      x.fillStyle='#55605b';x.font='22px sans-serif';x.fillText(String(i+1),730,1050);if(i===1){x.fillStyle='#ff5a3c';x.font='600 24px sans-serif';x.fillText('See this season’s sale on page 7 →',60,1050)}}
    const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.88));pages.push({a:await upload(blob,'image/jpeg'),w:800,h:1080});texts.push([t,sub,...items.flat()].join(' '))}
  const b=norm({id:newId(),title:'Northwind Spring Catalogue',subtitle:'Sample flipbook',created:Date.now(),published:true,pages,items:[{id:newId(),p:1,x:.06,y:.95,w:.55,h:.04,type:'page',page:7}],s:{cta:{on:true,text:'Shop the range',url:'https://example.com'}}});
  prog('Saving flipbook',1);await S.save(b);await S.saveText(b,texts);progDone();location.hash='e-'+b.id}catch(e){progDone();toast(e.message||'Could not create the sample.')}
}

/* ================= flipbook viewer ================= */
const SPREAD=new Set(['magazine','book','album','notebook']);
const GRADS=['linear-gradient(135deg,#2340c9,#7b2ff7)','linear-gradient(135deg,#0f2027,#2c5364)','linear-gradient(135deg,#ff5a3c,#ffb347)','radial-gradient(circle at 30% 20%,#3a3d46,#111216)','linear-gradient(160deg,#cfc6b4,#8f8470)','linear-gradient(135deg,#134e5e,#71b280)'];
function paintBg(el,s){el.style.background=s.bgType==='image'&&s.bgImg?`#222 center/cover no-repeat url("${src(s.bgImg)}")`:s.bgType==='gradient'?GRADS[s.grad]||GRADS[0]:s.bg}
let actx;function flipSound(){try{actx=actx||new AudioContext();if(actx.state==='suspended')actx.resume();const sr=actx.sampleRate,n=sr*.42|0,b=actx.createBuffer(1,n,sr),d=b.getChannelData(0);
  let last=0;for(let k=0;k<n;k++){const t=k/n,env=Math.pow(Math.sin(Math.PI*Math.min(1,t*1.15)),1.6)*(1-t*.6),w=Math.random()*2-1;last=last*.55+w*.45;d[k]=last*env*.9+(t>.72&&t<.76?(Math.random()*2-1)*.5*(1-(t-.72)/.04):0)}
  const s=actx.createBufferSource(),f=actx.createBiquadFilter(),hp=actx.createBiquadFilter(),g=actx.createGain(),now=actx.currentTime;
  f.type='bandpass';f.Q.value=.7;f.frequency.setValueAtTime(900,now);f.frequency.linearRampToValueAtTime(3200,now+.3);hp.type='highpass';hp.frequency.value=300;g.gain.value=.55;
  s.buffer=b;s.connect(hp).connect(f).connect(g).connect(actx.destination);s.start()}catch(e){}}

function makeViewer(root,book,o={}){
  const s=book.s,P=book.pages,N=P.length;let cur=0,zoom=1,busy=false,cfEls=null,audio=null,moved=false,px=null,draw=null;
  root.textContent='';
  const vw=h('div',{class:'vw'}),head=h('div',{class:'vhead'}),stage=h('div',{class:'vstage'}),bk=h('div',{class:'vbook'}),bar=h('div',{class:'vbar'}),th=h('div',{class:'vthumbs'}),
    sp=h('div',{class:'vsearch',hidden:true}),lay=h('div',{class:'vlayer',hidden:true});
  const tools=h('div',{class:'vtools'});
  let soundOn=(()=>{const v=ls.get('flip-sound');return v==null?s.snd!==false:v==='1'})();
  stage.append(bk);vw.append(head,tools,stage,bar,th,sp,lay);root.append(vw);
  if(!N){bk.append(h('p',{text:'This flipbook has no pages yet.'}));}
  const views=()=>SPREAD.has(s.style)?[[0],...Array.from({length:Math.ceil((N-1)/2)},(_,k)=>[1+2*k,2+2*k].filter(n=>n<N))]:P.map((_,i)=>[i]);
  const slotsOf=v=>!SPREAD.has(s.style)?{C:v[0]}:v.length===2?{L:v[0],R:v[1]}:v[0]===0?{R:0}:{L:v[0]};
  const cardT=k=>`translate(${k*14}px,${-k*10}px) scale(${1-k*.045})`;
  function size(){const a=P[0].w/P[0].h,st=s.style,cols=SPREAD.has(st)?2:1;
    let W=stage.clientWidth-(st==='album'?84:36)-(s.arrows&&N>1&&['slider','coverflow'].indexOf(st)<0?104:0),H=stage.clientHeight-(st==='album'?76:32);if(H<120)H=420;if(W<120)W=320;
    let ph=Math.min(H*(st==='coverflow'?.86:st==='cards'?.88:1),W/(cols*a)*(st==='coverflow'?.46:st==='cards'?.8:1));ph=Math.max(110,ph);
    if(['slider','coverflow','cards'].indexOf(st)<0)ph*=zoom;return {pw:ph*a,ph,cols}}
  function itemEl(it){const style=`left:${it.x*100}%;top:${it.y*100}%;width:${it.w*100}%;height:${it.h*100}%`;let e;
    const lab={url:'Open link',page:'Go to page '+it.page,video:'Play video',audio:'Play audio',image:'View image',note:'Read note',iframe:'Open embed',book:'Open another flipbook'}[it.type]||'';
    if(it.type==='url'&&safeUrl(it.url)&&!o.edit)e=h('a',{class:'it it-url',href:it.url,target:'_blank',rel:'noopener',title:it.url,style});
    else e=h('div',{class:'it it-'+it.type+(o.selId&&o.selId()===it.id?' sel':''),role:'button',tabindex:'0','aria-label':lab,title:lab,style});
    e.dataset.id=it.id;
    if(it.type==='image'&&it.inline&&it.asset){e.classList.add('inl');e.append(h('img',{src:src(it.asset),alt:it.text||''}))}
    else if(['video','audio','image','note','iframe','book'].includes(it.type))e.append(icon(it.type));
    return e}
  function pageEl(i,left,z,side){
    const cover=s.style==='book'&&(i===0||i===N-1);
    const d=h('div',{class:'pg'+(side?' '+side:'')+(cover?' cover':''),'data-i':i,style:`width:${z.pw}px;height:${z.ph}px`+(left!=null?`;left:${left}px`:'')});
    const inn=h('div',{class:'in'},h('img',{src:src(P[i].a),alt:'Page '+(i+1),draggable:'false',loading:s.style==='slider'&&i>3?'lazy':null}));
    book.items.filter(it=>it.p===i).forEach(it=>inn.append(itemEl(it)));
    if(i===0&&s.cta.on&&safeUrl(s.cta.url)&&s.cta.text)inn.append(h('a',{class:'cta',href:s.cta.url,target:'_blank',rel:'noopener',text:s.cta.text,onclick:e=>e.stopPropagation()}));
    d.append(inn);return d}
  function face(i,cls){const f=h('div',{class:cls});if(i!=null)f.append(h('div',{class:'in'},h('img',{src:src(P[i].a),alt:''})));return f}
  function deco(){
    vw.className='vw st-'+s.style+' ctrl-'+s.ctrl+(s.rtl?' rtl':'')+(s.shadow?' sh':'')+' hl-'+s.hl+(o.edit?' editing':'')+(o.drawing&&o.drawing()?' drawing':'');
    paintBg(vw,s);head.textContent='';
    if(o.home)head.append(h('a',{class:'vhome',href:o.home.href,'aria-label':o.home.label,title:o.home.label},icon('prev'),h('span',{text:o.home.label})));
    if(s.logo)head.append(h('img',{src:src(s.logo),alt:'Logo'}));
    if(book.title||book.subtitle)head.append(h('div',{},h('b',{text:book.title||''}),book.subtitle?h('small',{text:book.subtitle}):null));
    bar.textContent='';const B=(n,label,fn,id)=>{const b=h('button',{'aria-label':label,title:label,onclick:fn});if(id)b.dataset.k=id;b.append(icon(n));bar.append(b);return b};
    B('prev','Previous page',()=>flip(-1),'prev');if(s.pager)bar.append(h('span',{class:'pgl'}));B('next','Next page',()=>flip(1),'next');
    if(s.zoom&&(SPREAD.has(s.style)||s.style==='one')){B('zout','Zoom out',()=>{zoom=Math.max(1,zoom-.5);render()});B('zin','Zoom in',()=>{zoom=Math.min(3,zoom+.5);render()})}
    if(s.search)B('search','Search',()=>{sp.hidden=!sp.hidden;if(!sp.hidden)$('input',sp).focus()});
    if(s.thumbs)B('grid','Show or hide pages',()=>{th.hidden=!th.hidden;setTimeout(render,30)});
    if(s.share&&o.onShare)B('share','Share',()=>o.onShare());
    if(s.dl&&o.onDownload)B('dl','Download as PDF',()=>o.onDownload());
    if(s.fs)B('full','Fullscreen',async()=>{try{document.fullscreenElement?await document.exitFullscreen():await vw.requestFullscreen()}catch(e){toast('Fullscreen is not available here.')}});
    th.hidden=!s.thumbs;
    tools.textContent='';const T=(n,label,fn)=>{const b=h('button',{'aria-label':label,title:label,onclick:fn});b.append(icon(n));tools.append(b);return b};
    if(s.zoom&&(SPREAD.has(s.style)||s.style==='one'))T('zin','Zoom',()=>{zoom=zoom>=3?1:zoom+.5;render()});
    if(s.fs)T('full','Fullscreen',async()=>{try{document.fullscreenElement?await document.exitFullscreen():await vw.requestFullscreen()}catch(e){toast('Fullscreen is not available here.')}});
    const sb=T(soundOn?'vol':'mute',soundOn?'Turn page sound off':'Turn page sound on',()=>{soundOn=!soundOn;ls.set('flip-sound',soundOn?'1':'0');sb.textContent='';sb.append(icon(soundOn?'vol':'mute'));
      sb.setAttribute('aria-label',soundOn?'Turn page sound off':'Turn page sound on');sb.title=sb.getAttribute('aria-label');sb.setAttribute('aria-pressed',String(soundOn));if(soundOn)flipSound()});sb.setAttribute('aria-pressed',String(soundOn));
    th.textContent='';P.forEach((p,i)=>th.append(h('button',{'aria-label':'Page '+(i+1),onclick:()=>go(i)},h('img',{src:src(p.a),alt:'',loading:i>12?'lazy':null}))));
  }
  function render(){
    if(busy||!N)return;bk.textContent='';bk.style.cssText='';cfEls=null;const z=size(),st=s.style;
    if(st==='slider'){bk.className='vbook slider';bk.style.width=(stage.clientWidth-32)+'px';P.forEach((_,i)=>bk.append(pageEl(i,null,z)));requestAnimationFrame(()=>centerSlide(false))}
    else if(st==='coverflow'){bk.className='vbook cf';bk.style.width=(stage.clientWidth-32)+'px';bk.style.height=z.ph+'px';cfEls=P.map((_,i)=>{const e=pageEl(i,null,z);bk.append(e);return e});cfUpdate(z)}
    else if(st==='cards'){bk.className='vbook cards';bk.style.width=z.pw+'px';bk.style.height=z.ph+'px';for(let k=2;k>=0;k--){const i=cur+k;if(i<N){const e=pageEl(i,0,z);e.style.transform=cardT(k);e.style.zIndex=10-k;bk.append(e)}}}
    else{bk.className='vbook';bk.style.width=z.cols*z.pw+'px';bk.style.height=z.ph+'px';const sl=slotsOf(views()[cur]||[0]);
      if(sl.L!=null)bk.append(pageEl(sl.L,0,z,'L'));if(sl.R!=null)bk.append(pageEl(sl.R,z.pw,z,'R'));if(sl.C!=null)bk.append(pageEl(sl.C,0,z));shift(sl,z)}
    if(s.arrows&&N>1&&st!=='slider')bk.append(turnBtn(-1),turnBtn(1));
    ui()}
  function turnBtn(d){const b=h('button',{class:'turn '+(d>0?'n':'p'),'data-d':d,'aria-label':d>0?'Turn to the next page':'Turn to the previous page',title:d>0?'Next page':'Previous page',
      onclick:e=>{e.stopPropagation();flip(d)},onpointerdown:e=>e.stopPropagation()});b.append(icon('turn'));return b}
  function shift(sl,z){/* a lone cover or back page sits in the middle; the book slides open to a spread */
    const off=!SPREAD.has(s.style)||(sl.L!=null&&sl.R!=null)?0:sl.R!=null?-z.pw/2:z.pw/2;
    bk.style.transform=(s.rtl?'scaleX(-1) ':'')+`translateX(${off}px)`}
  function cfUpdate(z){cfEls&&cfEls.forEach((el,i)=>{const d=i-cur,a=Math.abs(d);if(a>4){el.style.display='none';return}el.style.display='';const sg=Math.sign(d);
    const x=d?sg*(z.pw*.62+(a-1)*z.pw*.3):0;el.style.transform=`translateX(calc(-50% + ${x}px)) rotateY(${-sg*48}deg) scale(${d?.8:1})`;el.style.zIndex=100-a;el.classList.toggle('dim',!!d)})}
  function centerSlide(smooth){const el=bk.children[cur];if(el)bk.scrollTo({left:el.offsetLeft-(bk.clientWidth-el.offsetWidth)/2,behavior:smooth?'smooth':'auto'})}
  function ui(){const vs=views(),v=vs[cur]||[0];const l=$('.pgl',bar);if(l)l.textContent=v.map(n=>n+1).join('–')+' / '+N;
    const pb=$('[data-k=prev]',bar),nb=$('[data-k=next]',bar);if(pb)pb.disabled=cur<=0;if(nb)nb.disabled=cur>=vs.length-1;
    $$('.turn',bk).forEach(t=>t.hidden=+t.dataset.d>0?cur>=vs.length-1:cur<=0);
    [...th.children].forEach((b,i)=>{const on=v.includes(i);b.classList.toggle('act',on);if(on&&i===v[0])th.scrollLeft=b.offsetLeft-th.clientWidth/2+b.offsetWidth/2});
    o.onPage&&o.onPage(v)}
  function after(cb){let done=false;const end=()=>{if(done)return;done=true;cb()};setTimeout(end,reduced?20:720)}
  function flip(dir){
    if(busy||!N)return;const vs=views(),nv=cur+dir;if(nv<0||nv>=vs.length)return;if(soundOn)flipSound();const st=s.style;
    if(st==='slider'){cur=nv;centerSlide(true);ui();return}
    if(st==='coverflow'){cur=nv;cfUpdate(size());ui();return}
    if(zoom>1){cur=nv;render();return}
    if(st==='cards'){
      if(dir>0){busy=true;const top=$(`.pg[data-i="${cur}"]`,bk);top.style.transform='translateX(-125%) rotate(-10deg)';top.style.opacity='0';
        [...bk.children].forEach(el=>{const k=+el.dataset.i-cur;if(k>0)el.style.transform=cardT(k-1)})}
      else{cur=nv;render();busy=true;const top=$(`.pg[data-i="${cur}"]`,bk);top.style.transition='none';top.style.transform='translateX(-125%) rotate(-10deg)';top.style.opacity='0';top.getBoundingClientRect();top.style.transition='';
        requestAnimationFrame(()=>{top.style.transform=cardT(0);top.style.opacity='1'})}
      after(()=>{busy=false;cur=nv;render()});return}
    const z=size(),a=slotsOf(vs[cur]),b=slotsOf(vs[nv]);let leaf=null,from=0,to=0;bk.textContent='';
    const mk=(fi,bi,left,origin,hard)=>{const l=h('div',{class:'leaf'+(hard?' hard':''),style:`left:${left}px;width:${z.pw}px;height:${z.ph}px;transform-origin:${origin==='left'?'0 50%':'100% 50%'}`});
      l.append(face(fi,'face'));if(bi!=null)l.append(face(bi,'face back'));return l};
    if(SPREAD.has(st)){const hard=st==='book';
      if(dir>0){if(a.L!=null)bk.append(pageEl(a.L,0,z,'L'));if(b.R!=null)bk.append(pageEl(b.R,z.pw,z,'R'));if(a.R==null){cur=nv;render();return}leaf=mk(a.R,b.L,z.pw,'left',hard&&(a.R===0));to=-180}
      else{if(b.L!=null)bk.append(pageEl(b.L,0,z,'L'));if(a.R!=null)bk.append(pageEl(a.R,z.pw,z,'R'));if(a.L==null){cur=nv;render();return}leaf=mk(a.L,b.R,0,'right',hard&&(b.R===0));to=180}}
    else{if(dir>0){bk.append(pageEl(b.C,0,z));leaf=mk(a.C,null,0,'left');to=-180}else{bk.append(pageEl(a.C,0,z));leaf=mk(b.C,null,0,'left');from=-180;to=0}}
    busy=true;leaf.style.transform=`rotateY(${from}deg)`;bk.append(leaf);leaf.getBoundingClientRect();requestAnimationFrame(()=>leaf.style.transform=`rotateY(${to}deg)`);
    after(()=>{busy=false;cur=nv;render()})}
  function go(i){const k=views().findIndex(v=>v.includes(i));if(k<0)return;cur=k;if(s.style==='slider'){centerSlide(true);ui()}else if(s.style==='coverflow'&&cfEls){cfUpdate(size());ui()}else render()}
  function showLayer(node,closable=true){lay.textContent='';const box=h('div',{class:'lb'},node);if(closable){const x=h('button',{class:'x','aria-label':'Close',onclick:closeLayer});x.append(icon('x'));box.append(x)}lay.append(box);lay.hidden=false}
  function closeLayer(){lay.hidden=true;$$('video,audio',lay).forEach(v=>v.pause());lay.textContent=''}
  lay.addEventListener('click',e=>{if(e.target===lay&&$('.x',lay))closeLayer()});
  function act(it){o.onClick&&o.onClick(it);const t=it.type;
    if(t==='page')go(it.page-1);
    else if(t==='book'&&it.book&&!o.edit){location.href=bookHref(it.book)}
    else if(t==='video'){const v=it.asset?src(it.asset):safeUrl(it.url)?it.url:'';if(v)showLayer(h('video',{src:v,controls:true,autoplay:true,playsinline:true}))}
    else if(t==='audio'&&it.asset){if(audio&&audio.dataset.id===it.id){audio.paused?audio.play():audio.pause();return}if(audio)audio.pause();audio=h('audio',{src:src(it.asset)});audio.dataset.id=it.id;audio.play().catch(()=>{})}
    else if(t==='image'&&it.asset)showLayer(h('img',{src:src(it.asset),alt:it.text||''}));
    else if(t==='note')showLayer(h('div',{style:'max-width:420px;white-space:pre-wrap;padding:8px 30px 4px 4px',text:it.text||''}));
    else if(t==='iframe'&&safeUrl(it.url))showLayer(h('div',{},h('iframe',{src:it.url,allow:'fullscreen; payment; geolocation',title:'Embedded content'}),h('a',{href:it.url,target:'_blank',rel:'noopener',class:'note',text:'Open in a new tab'})))}
  bk.addEventListener('click',e=>{
    const tp=e.target.closest('.pg');if(tp&&o.onTap&&!o.edit){const r=$('.in',tp).getBoundingClientRect();if(r.width)o.onTap(+tp.dataset.i,(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height)}
    const ie=e.target.closest('.it');
    if(ie){const it=book.items.find(x=>x.id===ie.dataset.id);if(o.edit){e.preventDefault();o.onSelect&&o.onSelect(it);return}if(it){if(it.type!=='url')e.preventDefault();else o.onClick&&o.onClick(it);if(it.type!=='url')act(it)}return}
    if(moved||(o.drawing&&o.drawing())||e.target.closest('.cta'))return;const pg=e.target.closest('.pg');if(!pg)return;
    if(s.style==='coverflow'){const i=+pg.dataset.i;if(i!==cur){cur=i;cfUpdate(size());ui()}return}if(s.style==='slider')return;
    const r=bk.getBoundingClientRect();let d=e.clientX>r.left+r.width/2?1:-1;if(s.rtl)d=-d;flip(d)});
  bk.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.classList.contains('it'))e.target.click()});
  stage.addEventListener('pointerdown',e=>{px=e.clientX;moved=false;
    if(o.drawing&&o.drawing()){const pg=e.target.closest('.pg');if(!pg||s.style==='slider'||(s.style==='coverflow'&&+pg.dataset.i!==cur))return;e.preventDefault();const inn=$('.in',pg),r=inn.getBoundingClientRect(),d=h('div',{class:'it draft'});inn.append(d);
      draw={i:+pg.dataset.i,r,d,x0:(e.clientX-r.left)/r.width,y0:(e.clientY-r.top)/r.height};pg.setPointerCapture(e.pointerId)}});
  stage.addEventListener('pointermove',e=>{if(!draw)return;const {r,d,x0,y0}=draw,c=v=>Math.min(1,Math.max(0,v)),x=c((e.clientX-r.left)/r.width),y=c((e.clientY-r.top)/r.height);
    Object.assign(draw,{x:Math.min(x,x0),y:Math.min(y,y0),w:Math.abs(x-x0),h:Math.abs(y-y0)});d.style.cssText=`left:${draw.x*100}%;top:${draw.y*100}%;width:${draw.w*100}%;height:${draw.h*100}%`});
  stage.addEventListener('pointerup',e=>{
    if(draw){const D=draw;draw=null;moved=true;D.d.remove();if(D.w>.015&&D.h>.01)o.onDraw&&o.onDraw(D.i,{x:D.x,y:D.y,w:D.w,h:D.h});return}
    if(px==null)return;const dx=e.clientX-px;px=null;if(['slider'].includes(s.style)||zoom>1)return;
    if(Math.abs(dx)>60){moved=true;let d=dx<0?1:-1;if(s.rtl)d=-d;flip(d)}});
  const onKey=e=>{if(/input|textarea|select/i.test(e.target.tagName)||!lay.hidden||!root.isConnected||root.closest('[hidden]'))return;
    if(e.key==='ArrowRight')flip(s.rtl?-1:1);if(e.key==='ArrowLeft')flip(s.rtl?1:-1);if(e.key==='Escape')sp.hidden=true};
  addEventListener('keydown',onKey);
  bk.addEventListener('scroll',()=>{if(s.style!=='slider')return;const c=bk.scrollLeft+bk.clientWidth/2;let best=0,bd=1e9;
    [...bk.children].forEach((el,i)=>{const d=Math.abs(el.offsetLeft+el.offsetWidth/2-c);if(d<bd){bd=d;best=i}});if(best!==cur){cur=best;ui()}},{passive:true});
  /* search panel */
  const sin=h('input',{class:'field',type:'search',placeholder:'Search this flipbook','aria-label':'Search text'}),sres=h('ul');
  const sx=h('button',{class:'btn sm',onclick:()=>sp.hidden=true,text:'Close'});
  sp.append(h('div',{style:'display:flex;gap:8px;align-items:center;justify-content:space-between;margin-bottom:8px'},h('h3',{text:'Search'}),sx),sin,sres);
  sin.addEventListener('input',async()=>{const q=sin.value.trim().toLowerCase();sres.textContent='';if(q.length<2)return;const T=o.getText?await o.getText():[];
    const hits=T.map((t,i)=>({i,t:t||'',k:(t||'').toLowerCase().indexOf(q)})).filter(x=>x.k>=0);
    if(!hits.length){sres.append(h('li',{class:'note',text:T.length?'No matches.':'No text found in this flipbook.'}));return}
    hits.slice(0,40).forEach(x=>sres.append(h('li',{},h('button',{onclick:()=>{go(x.i);if(innerWidth<700)sp.hidden=true}},h('span',{class:'note',style:'display:block;margin:0',text:'Page '+(x.i+1)}),'…'+x.t.slice(Math.max(0,x.k-30),x.k),h('b',{text:x.t.substr(x.k,q.length)}),x.t.slice(x.k+q.length,x.k+q.length+40)+'…'))))});
  let rt;const ro=new ResizeObserver(()=>{clearTimeout(rt);rt=setTimeout(()=>{if(!busy)render()},90)});ro.observe(stage);
  deco();render();
  return {render,go,flip,showLayer,closeLayer,vw,stage,refresh(){deco();render()},get page(){return (views()[cur]||[0])[0]},destroy(){removeEventListener('keydown',onKey);ro.disconnect();if(audio)audio.pause();root.textContent=''}};
}

/* ================= router ================= */
const VIEWS=['vLib','vEd','vRead','vStats','vShelves','vShelf','vTools','vLogin','vSettings','vAnalytics','vFeatures','vContact'];
let active=null;
function show(id,nav){VIEWS.forEach(v=>$('#'+v).hidden=v!==id);document.body.classList.toggle('reading',id==='vRead'||id==='vShelf');
  $$('.nav a').forEach(a=>a.dataset.nav===nav?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'))}
function route(){if(active&&active.destroy)active.destroy();active=null;if(tracker){tracker.flush();tracker.stop&&tracker.stop()}tracker=null;const k=location.hash.slice(1);scrollTo(0,0);
  if(API&&BOOT.view==='book'){openReader(BOOT.id);return}if(API&&BOOT.view==='shelf'){openShelf(BOOT.id);return}if(k==='settings'){openSettings();return}if(k==='analytics'){openAnalytics();return}if(k==='features'){openFeatures();return}if(k==='contact'){openContact();return}
  if(k.startsWith('b-'))openReader(k.slice(2));else if(k.startsWith('e-'))openEditor(k.slice(2));else if(k.startsWith('a-'))openStats(k.slice(2));
  else if(k.startsWith('s-'))openShelf(k.slice(2));else if(k==='shelves')openShelves();else if(k==='tools')openTools();else openLibrary()}
addEventListener('hashchange',route);

/* ================= library ================= */
async function openLibrary(){lastShelf=null;show('vLib','lib');await ready;if(API&&!canEdit)return openLogin();const g=$('#libGrid');g.textContent='';g.append(h('p',{class:'note',text:'Loading flipbooks…'}));
  let list=[];try{list=await S.books()}catch(e){g.textContent='';g.append(h('p',{class:'empty',text:'Your flipbooks could not be loaded. Check your connection and reload.'}));return}
  if(!canEdit){g.textContent='';$('#drop').hidden=true;g.append(h('div',{class:'empty',style:'grid-column:1/-1'},h('h3',{text:'Open the flipbook link you were sent'}),h('p',{text:'Each flipbook has its own link. Ask the person who shared it for the link.'})));return}
  $('#drop').hidden=!canEdit;list.sort((a,b)=>(b.updated||0)-(a.updated||0));g.textContent='';
  if(!list.length){g.append(h('div',{class:'empty',style:'grid-column:1/-1'},h('h3',{text:'No flipbooks yet'}),h('p',{text:canEdit?'Upload a PDF above, or create the sample to try every feature.':'Nothing has been published here yet.'})))}
  list.forEach(b=>{if(!b.published&&!canEdit)return;g.append(h('article',{class:'card'},
    h('a',{class:'cov',href:bookHref(b.id),style:b.s.bgType==='color'&&/^#[0-9a-f]{6}$/i.test(b.s.bg)?'background:'+b.s.bg:''},b.pages[0]?h('img',{src:src(b.pages[0].a),alt:'Cover of '+(b.title||'flipbook'),loading:'lazy'}):''),
    h('div',{class:'meta'},h('b',{text:b.title||'Untitled'}),h('span',{class:'tag',text:`${b.pages.length} pages · ${fmtDate(b.updated)}`}),b.published?'':h('span',{class:'tag off',text:' · Unpublished'})),
    h('div',{class:'acts'},canEdit?h('a',{class:'btn sm pri',href:'#e-'+b.id,text:'Edit'}):null,h('a',{class:'btn sm',href:bookHref(b.id),text:'Read'}),canEdit?h('a',{class:'btn sm',href:'#a-'+b.id,text:'Status'}):null,h('button',{class:'btn sm',text:'PDF',title:'Download as PDF',onclick:()=>downloadPdf(b)}),
      canEdit?h('button',{class:'btn sm',text:'Share',onclick:()=>modal(sharePanel(b,false))}):null,
      canEdit?h('button',{class:'btn sm',text:'Duplicate',onclick:async()=>{const c=clone(b);c.id=newId();c.title=b.title+' (copy)';c.created=Date.now();delete c._text;norm(c);await S.save(c);await S.saveText(c,await S.text(b));toast('Duplicated.');openLibrary()}}):null,
      canEdit?h('button',{class:'btn sm danger',text:'Delete',onclick:async()=>{if(!await ask(`Delete “${b.title}”? Its link stops working and this can’t be undone.`,'Delete'))return;prog('Deleting',.5);await S.del(b,list);progDone();openLibrary()}}):null)))});
  $('#usage').textContent='';if(API){try{const u=await api('GET','/api/files/usage');$('#usage').append(h('span',{class:'note',text:`Storage: ${(u.bytes/1048576).toFixed(1)} MB of ${(u.maxBytes/1073741824).toFixed(0)} GB`}),h('div',{class:'meter'},h('b',{style:`width:${Math.min(100,u.bytes/u.maxBytes*100)}%`})))}catch(e){}}else if(assets){try{const u=(await assets.list()).usage;if(u&&u.maxBytes)$('#usage').append(h('span',{class:'note',text:`Storage: ${(u.bytes/1048576).toFixed(1)} MB of ${(u.maxBytes/1073741824).toFixed(1)} GB`}),h('div',{class:'meter'},h('b',{style:`width:${Math.min(100,u.bytes/u.maxBytes*100)}%`})))}catch(e){}}
}
$('#pdfIn').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)createFromPdf(f)};
$('#mkSample').onclick=createSample;
const drop=$('#drop');let dn=0;
addEventListener('dragenter',e=>{if(!canEdit||!e.dataTransfer||![...e.dataTransfer.types].includes('Files'))return;e.preventDefault();dn++;$('#dropAll').style.display='grid'});
addEventListener('dragleave',()=>{if(--dn<=0){dn=0;$('#dropAll').style.display='none'}});
addEventListener('dragover',e=>e.preventDefault());
addEventListener('drop',e=>{e.preventDefault();dn=0;$('#dropAll').style.display='none';if(!canEdit||document.body.classList.contains('reading'))return;
  const f=[...e.dataTransfer.files].find(f=>/pdf$/i.test(f.type)||/\.pdf$/i.test(f.name));if(!f)return;
  if(location.hash==='#tools')return;if(location.hash.startsWith('#e-')&&ed){ask('Replace this flipbook’s PDF with “'+f.name+'”?','Replace').then(y=>y&&replacePdf(ed.b,f));return}createFromPdf(f)});

/* ================= reader ================= */
let tracker=null;
const mine={doc:null,ready:null,dirty:false,t:null,w:Promise.resolve(),
  load(){if(!this.ready)this.ready=(db&&uid)?db.doc('visits/'+uid).get().then(sn=>{this.doc=sn.exists?clone(sn.data()):{};this.doc.books=this.doc.books||{};this.doc.act=this.doc.act||[]}).catch(()=>{this.doc=null}):Promise.resolve();return this.ready},
  mark(){this.dirty=true;clearTimeout(this.t);this.t=setTimeout(()=>this.flush(),4000)},
  flush(){if(!this.dirty||!this.doc)return;this.dirty=false;const body=clone(this.doc);this.w=this.w.then(()=>db.doc('visits/'+uid).set(body)).catch(()=>{})}};
setInterval(()=>{if(mine.dirty)mine.flush()},15000);
document.addEventListener('visibilitychange',()=>{if(document.hidden)mine.flush()});
/* activity: convert (PDF to flipbook), pdf (flipbook to PDF), share, offline */
function logEvent(type,bookId){if(!bookId)return;
  if(API){fetch('/api/public/books/'+bookId+'/event'+tq(),{method:'POST',headers:{'Content-Type':'application/json','X-Requested-With':'flip'},body:JSON.stringify({type}),keepalive:true}).catch(()=>{});return}
  mine.load().then(()=>{if(!mine.doc)return;mine.doc.act.push([Date.now(),type,bookId]);mine.doc.act=mine.doc.act.slice(-400);mine.mark()})}
const cellOf=(x,y)=>x<0||x>1||y<0||y>1?-1:Math.min(19,Math.floor(x*20))+Math.min(19,Math.floor(y*20))*20;
function makeTrackerApi(b){
  const noop={page(){},click(){},tap(){},tick(){},flush(){},stop(){}};if(canEdit)return noop;
  let vid=null,vt=null,t=null;const pages={},clicks={};let visitor=ls.get('fv');if(!visitor){visitor=newId();ls.set('fv',visitor)}
  const ok=api('POST','/api/public/books/'+b.id+'/visit'+tq(),{visitor,tz:tzName(),dev:devType()}).then(r=>{vid=r.vid;vt=r.token}).catch(()=>{});
  const send=beacon=>sendAll(beacon);
  const mark=()=>{clearTimeout(t);t=setTimeout(()=>send(false),4000)};
  const heat={},time={};let tdirty=false,dead=false;const iv=setInterval(()=>{if(tdirty&&!dead){tdirty=false;send(false)}},15000);
  const send0=send;const sendAll=beacon=>{if(!vid)return;const body=JSON.stringify({token:vt,pages,clicks,heat,time}),u='/api/public/visits/'+vid;
    if(beacon&&navigator.sendBeacon){navigator.sendBeacon(u,new Blob([body],{type:'text/plain'}));return}fetch(u,{method:'POST',body,headers:{'Content-Type':'application/json'},keepalive:true}).catch(()=>{})};
  return {page(v){v.forEach(p=>pages[p]=(pages[p]||0)+1);ok.then(mark)},click(id){clicks[id]=(clicks[id]||0)+1;ok.then(mark)},
    tap(p,x,y){const c=cellOf(x,y);if(c<0)return;(heat[p]=heat[p]||{})[c]=((heat[p]||{})[c]||0)+1;ok.then(mark)},
    tick(v,s){v.forEach(p=>time[p]=Math.round(((time[p]||0)+s/v.length)*10)/10);tdirty=true},
    flush(){clearTimeout(t);sendAll(true)},stop(){dead=true;clearInterval(iv)}}}
function makeTracker(b){
  if(API)return makeTrackerApi(b);
  const noop={page(){},click(){},tap(){},tick(){},flush(){},stop(){}};if(!db||!uid)return noop;
  const ok=mine.load().then(()=>{const doc=mine.doc;if(!doc)return;const e=doc.books[b.id]=doc.books[b.id]||{n:0,v:[],pages:{},clicks:{}};
    e.n=(e.n||0)+1;e.v=[...(e.v||[]),Date.now()].slice(-120);e.dev=devType();e.tz=tzName();e.ed=canEdit;mark()});
  const E=()=>mine.doc&&mine.doc.books[b.id];const mark=()=>mine.mark();const flush=()=>mine.flush();
  return {page(v){ok.then(()=>{const e=E();if(!e)return;v.forEach(p=>e.pages[p]=(e.pages[p]||0)+1);mark()})},click(id){ok.then(()=>{const e=E();if(!e)return;e.clicks[id]=(e.clicks[id]||0)+1;mark()})},
    tap(p,x,y){ok.then(()=>{const e=E(),c=cellOf(x,y);if(!e||c<0)return;e.heat=e.heat||{};const hp=e.heat[p]=e.heat[p]||{};hp[c]=(hp[c]||0)+1;mark()})},
    tick(v,s){const e=E();if(!e)return;e.time=e.time||{};v.forEach(p=>e.time[p]=Math.round(((e.time[p]||0)+s/v.length)*10)/10);mine.dirty=true},
    flush,stop(){}};
}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&tracker)tracker.flush()});
async function openReader(id){
  show('vRead');const root=$('#vRead');root.textContent='';root.append(h('div',{class:'rmsg'},h('p',{text:'Opening flipbook…'})));
  await ready;let b=null;
  const msg=(t,p)=>{root.textContent='';root.append(h('div',{class:'rmsg'},h('h2',{text:t}),h('p',{class:'note',text:p}),canEdit?h('a',{class:'btn',href:ROOT||'#',text:'Back to library'}):null))};
  if(API){let d=null;try{d=await S.pub(id)}catch(e){}if(d&&d.locked){document.title=(d.title||'Flipbook')+' · Plinkmind';return apiGate(d,root,()=>openReader(id))}if(d)b=norm(d)}else{try{b=await S.book(id)}catch(e){}}
  if(!b)return msg('Flipbook not found','The link may be wrong, the flipbook was deleted, or you don’t have access to it.');
  if(!b.published&&!canEdit)return msg('Not published yet','The owner hasn’t published this flipbook.');
  document.title=(b.title||'Flipbook')+' · Plinkmind';
  const pw=b.s.pw;if(pw.on&&pw.users.length&&!canEdit&&!sessionStorageOK(b.id)){
    root.textContent='';const needU=pw.users.some(u=>u.u);const u=h('input',{class:'field',placeholder:'Username',autocomplete:'username'}),p=h('input',{class:'field',type:'password',placeholder:'Password',autocomplete:'current-password'}),err=h('p',{class:'note',style:'color:#d0341f'});
    const f=h('form',{class:'gate',onsubmit:async e=>{e.preventDefault();const hv=await sha(b.id+':'+(needU?u.value.trim().toLowerCase():'')+':'+p.value);
      if(pw.users.some(x=>x.h===hv)){unlocked.add(b.id);start(b,root)}else err.textContent='That username or password is not right.'}},
      h('h2',{text:b.title||'Protected flipbook'}),h('p',{class:'note',text:'This flipbook is password-protected.'}),needU?u:null,p,err,h('button',{class:'btn pri',type:'submit',text:'Open flipbook'}));
    root.append(f);(needU?u:p).focus();return}
  start(b,root)}
function apiGate(d,root,again){root.textContent='';const err=h('p',{class:'note',style:'color:#d0341f'});const done=t=>{readerTok=t;again()};
  if(d.access==='email'){let sent=false;const em=h('input',{class:'field',type:'email',placeholder:'you@example.com',autocomplete:'email',required:true,'aria-label':'Email'}),
      code=h('input',{class:'field',inputmode:'numeric',placeholder:'6-digit code',autocomplete:'one-time-code',hidden:true,'aria-label':'Code'}),btn=h('button',{class:'btn pri',type:'submit',text:'Email me a code'});
    root.append(h('form',{class:'gate',onsubmit:async e=>{e.preventDefault();err.textContent='';try{
        if(!sent){await api('POST',`/api/public/books/${d.id}/otp`,{email:em.value});sent=true;code.hidden=false;em.readOnly=true;btn.textContent='Open flipbook';err.style.color='';err.textContent='If this address has access, a code is on its way. Check your inbox.';code.focus()}
        else{const r=await api('POST',`/api/public/books/${d.id}/otp/verify`,{email:em.value,code:code.value});done(r.token)}}catch(x){err.style.color='#d0341f';err.textContent=x.message}}},
      h('h2',{text:d.title||'Protected flipbook'}),h('p',{class:'note',text:'Enter your email and we’ll send you a one-time code.'}),em,code,err,btn));em.focus();return}
  const u=h('input',{class:'field',placeholder:'Username',autocomplete:'username','aria-label':'Username'}),p=h('input',{class:'field',type:'password',placeholder:'Password',autocomplete:'current-password','aria-label':'Password'});
  root.append(h('form',{class:'gate',onsubmit:async e=>{e.preventDefault();try{const r=await api('POST',`/api/public/books/${d.id}/unlock`,{u:d.needUser?u.value:'',p:p.value});done(r.token)}catch(x){err.textContent=x.message}}},
    h('h2',{text:d.title||'Protected flipbook'}),h('p',{class:'note',text:'This flipbook is password-protected.'}),d.needUser?u:null,p,err,h('button',{class:'btn pri',type:'submit',text:'Open flipbook'})));(d.needUser?u:p).focus()}
const unlocked=new Set();const sessionStorageOK=id=>unlocked.has(id);
function start(b,root){
  root.textContent='';tracker=makeTracker(b);let leadShown=false;const leadKey='lead-'+b.id;
  const home=lastShelf?{href:shelfHref(lastShelf),label:'Back to bookshelf'}:canEdit?{href:homeHref,label:'Home'}:null;
  let lastPv=[0];
  const v=makeViewer(root,b,{reader:true,home,getText:()=>S.text(b),onClick:it=>tracker&&tracker.click(it.id),
    onShare:()=>v.showLayer(sharePanel(b,true)),onDownload:()=>downloadPdf(b),
    onTap:(p,x,y)=>tracker&&tracker.tap(p,x,y),
    onPage:pv=>{lastPv=pv;tracker&&tracker.page(pv);const L=b.s.lead;if(L.on&&!leadShown&&!canEdit&&!ls.get(leadKey)&&!submittedLeads.has(b.id)&&Math.max(...pv)+1>=L.after){leadShown=true;leadForm(b,v)}}});
  const tickI=setInterval(()=>{if(!document.hidden&&tracker&&$('#vRead .vlayer')&&$('#vRead .vlayer').hidden)tracker.tick(lastPv,1)},1000);
  active={destroy(){clearInterval(tickI);v.destroy()}};
  if(b.s.credit)v.vw.append(canEdit?h('a',{class:'pwr',href:homeHref,text:'Made with Plinkmind Flipbook Studio'}):h('span',{class:'pwr',text:'Made with Plinkmind Flipbook Studio'}));
  if(b.s.overlay.on){const ov=h('div',{class:'open-ov',role:'button',tabindex:'0','aria-label':'Open flipbook',onclick:()=>ov.remove(),onkeydown:e=>{if(e.key==='Enter')ov.remove()}},h('div',{},icon('book'),h('span',{text:b.s.overlay.text||'Click to open'})));v.stage.append(ov)}
}
const submittedLeads=new Set();
function leadForm(b,v){const L=b.s.lead,f={};const err=h('p',{class:'note',style:'color:#d0341f'});
  const inp=(k,label,type)=>L[k]?h('div',{},h('label',{class:'lbl',for:'ld-'+k,text:label}),f[k]=h('input',{class:'field',id:'ld-'+k,type,required:true,autocomplete:k==='name'?'name':k==='email'?'email':'tel'})):null;
  const form=h('form',{style:'width:min(380px,82vw);display:grid;gap:2px',onsubmit:async e=>{e.preventDefault();
      if(f.email&&!/^\S+@\S+\.\S+$/.test(f.email.value)){err.textContent='Enter a valid email address.';return}
      const data={at:Date.now()};for(const k in f)data[k]=f[k].value.trim().slice(0,200);
      if(API){try{await api('POST','/api/public/books/'+b.id+'/leads'+tq(),data)}catch(x){err.textContent=x.message;return}}
      submittedLeads.add(b.id);ls.set('lead-'+b.id,'1');
      if(API){}else if(db&&uid){try{const ref=db.doc('leads/'+uid),sn=await ref.get(),d=sn.exists?clone(sn.data()):{};d.items=d.items||{};d.items[b.id]=data;await ref.set(d)}catch(e){}}else local.leads.push({book:b.id,...data});
      v.closeLayer();toast('Thanks! Enjoy the rest of the flipbook.')}},
    h('h2',{text:L.title||'Before you continue'}),h('p',{class:'note',text:L.msg||''}),inp('name','Name','text'),inp('email','Email','email'),inp('phone','Phone','tel'),err,
    h('div',{style:'display:flex;gap:8px;margin-top:12px;flex-wrap:wrap'},h('button',{class:'btn pri',type:'submit',text:'Continue reading'}),
      L.req?h('button',{class:'btn',type:'button',text:'Go back',onclick:()=>{v.closeLayer();v.go(Math.max(0,L.after-3));setTimeout(()=>{leadArm(b,v)},50)}}):h('button',{class:'btn',type:'button',text:'Skip',onclick:()=>v.closeLayer()})),
    h('p',{class:'note',text:'Your details go to the owner of this flipbook.'}));
  v.showLayer(form,!L.req)}
function leadArm(b,v){/* re-show the form next time the reader reaches the gated page */const L=b.s.lead;const chk=()=>{if(submittedLeads.has(b.id))return;if(v.page+2>=L.after&&$('#vRead .vlayer').hidden)leadForm(b,v);else setTimeout(chk,600)};setTimeout(chk,900)}
async function saveFile(name,data){if(API){const u=URL.createObjectURL(data instanceof Blob?data:new Blob([data]));const a=h('a',{href:u,download:name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),5000);return}if(!dl){toast('Downloads aren’t available in this view.');return}try{await dl.save({filename:name,data})}catch(e){if(e&&e.code!=='declined')toast('Could not save the file ('+((e&&e.code)||'error')+').')}}
async function saveAsset(id,name){try{const r=await fetch(src(id));if(!r.ok)throw 0;await saveFile(name.replace(/[^\w .-]+/g,'').trim()||'flipbook.pdf',await r.blob())}catch(e){toast('The file could not be loaded.')}}

/* ================= sharing ================= */
const readerLink=b=>API?(b.s.domain?'https://'+b.s.domain.replace(/^https?:\/\//,'').replace(/\/+$/,'')+'/':location.origin+'/flip-book/'+b.id+'.html'):b.s.domain?('https://'+b.s.domain.replace(/^https?:\/\//,'').replace(/\/+$/,'')+'/f/'+b.id):(ART_URL+'#b-'+b.id);
function snippets(b){const L=readerLink(b),t=(b.title||'Flipbook').replace(/[<>"&]/g,'');
  return {'Text link':`<a href="${L}" target="_blank" rel="noopener">${t}</a>`,
  'Button':`<a href="${L}" target="_blank" rel="noopener" style="display:inline-block;padding:12px 22px;background:#ff5a3c;color:#fff;border-radius:999px;font:600 15px sans-serif;text-decoration:none">Read ${t}</a>`,
  'Embed (fixed)':`<iframe src="${L}" width="100%" height="600" style="border:0" allow="fullscreen" title="${t}"></iframe>`,
  'Embed (responsive)':`<div style="position:relative;width:100%;padding-top:62%"><iframe src="${L}" style="position:absolute;inset:0;width:100%;height:100%;border:0" allow="fullscreen" title="${t}"></iframe></div>`,
  ...(API&&b.pages[0]?{'Thumbnail card':`<a href="${L}" target="_blank" rel="noopener" style="display:inline-block;width:240px;text-decoration:none;color:#16171b;font:600 15px sans-serif"><img src="${location.origin}/files/${b.pages[0].a}" alt="${t}" style="width:100%;display:block;box-shadow:0 6px 18px rgba(0,0,0,.25)"><span style="display:block;margin-top:8px">${t}</span></a>`}:{}),
  'Popup (modal)':`<a href="#" onclick="var d=document.createElement('div');d.style.cssText='position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.7);display:grid;place-items:center';d.onclick=function(){d.remove()};d.innerHTML='<iframe src=\\'${L}\\' style=\\'width:90vw;height:88vh;border:0;border-radius:12px\\' allow=\\'fullscreen\\'></iframe>';document.body.appendChild(d);return false">Open ${t}</a>`}}
function modal(node){const ov=$('#modalOv'),box=$('#modalBox');box.textContent='';const x=h('button',{class:'x','aria-label':'Close',onclick:()=>ov.hidden=true});x.append(icon('x'));box.append(x,node);ov.hidden=false}
$('#modalOv').addEventListener('click',e=>{if(e.target.id==='modalOv')e.target.hidden=true});
function sharePanel(b,reader){const L=readerLink(b),box=h('div',{style:'width:min(460px,86vw);display:grid;gap:8px'});
  const qrBox=h('div',{style:'display:grid;place-items:center;background:#fff;border-radius:12px;padding:14px;min-height:120px'});
  box.append(h('h2',{text:'Share'}),h('label',{class:'lbl',text:'Link'}),h('div',{style:'display:flex;gap:6px'},h('input',{class:'field',readonly:true,value:L,'aria-label':'Link'}),h('button',{class:'btn',text:'Copy',onclick:()=>{copy(L);logEvent('share',b.id)}})));
  const sn=snippets(b);if(!reader){const sel=h('select',{class:'field','aria-label':'Code style'},Object.keys(sn).map(k=>h('option',{text:k}))),ta=h('textarea',{class:'field snip',readonly:true});ta.value=sn['Text link'];
    sel.onchange=()=>ta.value=sn[sel.value];box.append(h('label',{class:'lbl',text:'Link style and embed code'}),sel,ta,h('button',{class:'btn',text:'Copy code',onclick:()=>copy(ta.value)}))}
  const withLogo=h('input',{type:'checkbox',checked:true});
  box.append(h('label',{class:'lbl',text:'QR code'}),qrBox,h('div',{class:'tg'},h('span',{text:'Logo in the centre'}),withLogo),h('button',{class:'btn',text:'Download QR code (PNG)',onclick:()=>{logEvent('share',b.id);const c=$('canvas',qrBox);if(c)c.toBlob(bl=>saveFile((b.title||'flipbook')+'-qr.png',bl))}}));
  const draw=async()=>{qrBox.textContent='Making QR code…';try{await loadScript(LIB.qr)}catch(e){qrBox.textContent='QR code library could not load.';return}if(!window.QRCode){qrBox.textContent='QR code library could not load.';return}
    const tmp=h('div');new QRCode(tmp,{text:L,width:480,height:480,correctLevel:QRCode.CorrectLevel.H});const q=$('canvas',tmp);const c=h('canvas',{width:520,height:520,style:'width:200px;height:200px'}),x=c.getContext('2d');
    x.fillStyle='#fff';x.fillRect(0,0,520,520);x.drawImage(q,20,20);
    if(withLogo.checked){const lg=new Image();lg.src=b.s.logo?src(b.s.logo):ROOT+'favicon.png';await new Promise(r=>{lg.onload=r;lg.onerror=r});if(lg.naturalWidth){x.fillStyle='#fff';x.beginPath();x.arc(260,260,62,0,7);x.fill();const s=96,ar=lg.naturalWidth/lg.naturalHeight;x.drawImage(lg,260-(ar>1?s:s*ar)/2,260-(ar>1?s/ar:s)/2,ar>1?s:s*ar,ar>1?s/ar:s)}}
    qrBox.textContent='';qrBox.append(c)};withLogo.onchange=draw;draw();
  const enc=encodeURIComponent,t=b.title||'Flipbook',msg=t+' — '+L;
  box.append(h('label',{class:'lbl',text:'Send it'}),h('div',{class:'shr'},[['WhatsApp','https://wa.me/?text='+enc(msg)],['Telegram','https://t.me/share/url?url='+enc(L)+'&text='+enc(t)],
    ['LinkedIn','https://www.linkedin.com/sharing/share-offsite/?url='+enc(L)],['Facebook','https://www.facebook.com/sharer/sharer.php?u='+enc(L)],['X','https://twitter.com/intent/tweet?url='+enc(L)+'&text='+enc(t)],
    ['Email','mailto:?subject='+enc(t)+'&body='+enc(msg)]].map(([n,u])=>h('a',{class:'btn sm',href:u,target:'_blank',rel:'noopener',text:n,onclick:()=>logEvent('share',b.id)}))),
    h('p',{class:'note',text:'The link opens only this flipbook, never your library or editor.'}));
  if(!API&&!reader)box.append(h('p',{class:'note',style:'color:#c2410c',text:'On claude.ai, only people who can open this studio can read the link, and they must be signed in. Turn on link sharing from the Share menu at the top of this page. For a link anyone can open without signing in, use the server version on your own domain.'}));
  return box}

/* ================= flipbook to PDF ================= */
const fileName=b=>((b.title||'flipbook').replace(/[^\w .-]+/g,'').trim()||'flipbook');
async function exportPdf(b){
  if(!b.pages.length){toast('This flipbook has no pages.');return}
  try{prog('Making the PDF',0);await loadScript(LIB.pdflib);const doc=await PDFLib.PDFDocument.create();doc.setTitle(b.title||'Flipbook');if(b.subtitle)doc.setSubject(b.subtitle);
    for(let i=0;i<b.pages.length;i++){prog(`Adding page ${i+1} of ${b.pages.length}`,i/b.pages.length);
      const r=await fetch(src(b.pages[i].a));if(!r.ok)throw new Error('Page '+(i+1)+' could not be loaded.');const buf=await r.arrayBuffer(),u=new Uint8Array(buf);
      const img=u[0]===0x89?await doc.embedPng(buf):await doc.embedJpg(buf);const H=842,W=Math.round(H*img.width/img.height),pg=doc.addPage([W,H]);
      pg.drawImage(img,{x:0,y:0,width:W,height:H});
      try{for(const it of b.items.filter(x=>x.p===i&&x.type==='url'&&safeUrl(x.url))){/* keep web links clickable */
        const rect=[it.x*W,H-(it.y+it.h)*H,(it.x+it.w)*W,H-it.y*H];
        const annot=doc.context.obj({Type:'Annot',Subtype:'Link',Rect:rect,Border:[0,0,0],A:{Type:'Action',S:'URI',URI:PDFLib.PDFString.of(it.url)}});
        pg.node.addAnnot(doc.context.register(annot))}}catch(e){}}
    const bytes=await doc.save();progDone();await saveFile(fileName(b)+'.pdf',new Blob([bytes],{type:'application/pdf'}))
  }catch(e){progDone();toast(e.message||'Could not make the PDF.')}}
const downloadPdf=b=>{logEvent('pdf',b.id);return b.pdf?saveAsset(b.pdf,fileName(b)+'.pdf'):exportPdf(b)};
function idFromLink(v){v=String(v||'').trim();const m=v.match(/\/(?:f|flip-book)\/([A-Za-z0-9_-]{6,40}?)(?:\.html)?(?:[/?#]|$)/)||v.match(/#[bea]-([A-Za-z0-9_-]{6,40})/)||v.match(/^([A-Za-z0-9_-]{6,40})$/);return m&&m[1]}
async function linkToPdf(v){if(/heyzine\.com/i.test(String(v))){toast('Heyzine links can’t be converted here: Heyzine keeps the PDF private. Download it from your Heyzine dashboard, then use Upload PDF.');return}const id=idFromLink(v);
  if(!id){toast(/heyzine\./i.test(String(v))?'Heyzine links can’t be converted here: Heyzine keeps the PDF private. Download it from your Heyzine dashboard, then use Upload PDF.':/^https?:\/\//i.test(String(v).trim())?'Only links from this studio can be converted. For flipbooks on other sites, use that site’s own download option.':'Paste a flipbook link first.');return}
  await ready;let b=null;try{b=API?norm(await S.pub(id)):await S.book(id)}catch(e){}
  if(!b||b.locked){toast(b&&b.locked?'That flipbook is protected. Sign in as an editor to convert it.':'No flipbook found for that link.');return}
  logEvent('pdf',b.id);($('#l2pOrig').checked&&b.pdf)?saveAsset(b.pdf,fileName(b)+'.pdf'):exportPdf(b)}

/* ================= offline HTML ================= */
async function offlineHtml(b){
  logEvent('offline',b.id);
  prog('Packing pages for offline use',0);const pages=[];
  for(let i=0;i<b.pages.length;i++){prog('Packing page '+(i+1)+' of '+b.pages.length,i/b.pages.length);const bl=await (await fetch(src(b.pages[i].a))).blob();
    pages.push({d:await new Promise(r=>{const fr=new FileReader();fr.onload=()=>r(fr.result);fr.readAsDataURL(bl)}),w:b.pages[i].w,h:b.pages[i].h})}
  const items=b.items.filter(i=>i.type==='url'&&safeUrl(i.url)||i.type==='page').map(({p,x,y,w,h,type,url,page})=>({p,x,y,w,h,type,url,page}));
  const data=JSON.stringify({t:b.title||'Flipbook',bg:b.s.bgType==='gradient'?GRADS[b.s.grad]:b.s.bgType==='color'?b.s.bg:'#2340c9',rtl:b.s.rtl,pages,items}).replace(/</g,'\\u003c');
  const html=`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${(b.title||'Flipbook').replace(/[<>&"]/g,'')}</title>
<style>html,body{margin:0;height:100%;font-family:system-ui,sans-serif}body{display:flex;flex-direction:column;color:#fff}#s{flex:1;display:flex;align-items:center;justify-content:center;overflow:hidden;padding:16px}
#b{position:relative;display:flex;box-shadow:0 18px 40px rgba(0,0,0,.35);transition:opacity .25s}#b div{position:relative;background:#fff}#b img{width:100%;height:100%;display:block}
#b a{position:absolute;display:block}nav{display:flex;gap:10px;justify-content:center;align-items:center;padding:10px}button{width:44px;height:44px;border:0;border-radius:10px;background:rgba(0,0,0,.35);color:#fff;font-size:22px;cursor:pointer}</style></head>
<body><div id="s"><div id="b"></div></div><nav><button id="p" aria-label="Previous">&#8249;</button><span id="l"></span><button id="n" aria-label="Next">&#8250;</button></nav>
<script>var D=${data};document.body.style.background=D.bg;document.title=D.t;var N=D.pages.length,c=0,b=document.getElementById('b');
function V(){var one=innerWidth<700,v=[];if(one){for(var i=0;i<N;i++)v.push([i])}else{v.push([0]);for(var i=1;i<N;i+=2)v.push(i+1<N?[i,i+1]:[i])}if(D.rtl)v.forEach(function(x){x.reverse()});return v}
function R(){var v=V();c=Math.min(c,v.length-1);var p=v[c],a=D.pages[0].w/D.pages[0].h,W=innerWidth-40,H=innerHeight-110,ph=Math.min(H,W/((innerWidth<700?1:2)*a)),pw=ph*a;b.innerHTML='';
p.forEach(function(i){var d=document.createElement('div');d.style.width=pw+'px';d.style.height=ph+'px';var im=new Image();im.src=D.pages[i].d;im.alt='Page '+(i+1);d.appendChild(im);
D.items.filter(function(t){return t.p===i}).forEach(function(t){var e=document.createElement('a');e.style.cssText='left:'+t.x*100+'%;top:'+t.y*100+'%;width:'+t.w*100+'%;height:'+t.h*100+'%';
if(t.type==='url'){e.href=t.url;e.target='_blank';e.rel='noopener'}else{e.href='#';e.onclick=function(ev){ev.preventDefault();G(t.page-1)}}d.appendChild(e)});b.appendChild(d)});
document.getElementById('l').textContent=p.map(function(x){return x+1}).sort(function(x,y){return x-y}).join('-')+' / '+N}
function G(i){var v=V();for(var k=0;k<v.length;k++)if(v[k].indexOf(i)>=0)c=k;R()}function F(d){var v=V();if(c+d<0||c+d>=v.length)return;b.style.opacity=0;setTimeout(function(){c+=d;R();b.style.opacity=1},200)}
document.getElementById('p').onclick=function(){F(D.rtl?1:-1)};document.getElementById('n').onclick=function(){F(D.rtl?-1:1)};
addEventListener('keydown',function(e){if(e.key==='ArrowRight')F(D.rtl?-1:1);if(e.key==='ArrowLeft')F(D.rtl?1:-1)});addEventListener('resize',R);R();<\/script></body></html>`;
  progDone();await saveFile((b.title||'flipbook').replace(/[^\w .-]+/g,'').trim()+'.html',html)}

/* ================= editor ================= */
let ed=null;
const STYLES=[['magazine','Magazine','<rect x="3" y="4" width="20" height="22" fill="#fff" stroke="#999"/><rect x="23" y="4" width="20" height="22" fill="#fff" stroke="#999"/><path d="M23 4q8 4 12 22" fill="#ddd" stroke="#999"/>'],
 ['book','Book','<rect x="2" y="3" width="21" height="24" rx="2" fill="#333"/><rect x="23" y="3" width="21" height="24" rx="2" fill="#fff" stroke="#999"/><path d="M44 6v20" stroke="#bbb"/>'],
 ['album','Album','<rect x="1" y="2" width="44" height="26" rx="3" fill="#333"/><rect x="5" y="6" width="16" height="18" fill="#fff"/><rect x="25" y="6" width="16" height="18" fill="#fff"/>'],
 ['notebook','Notebook','<rect x="3" y="4" width="20" height="22" fill="#fff" stroke="#999"/><rect x="23" y="4" width="20" height="22" fill="#fff" stroke="#999"/><g fill="none" stroke="#555"><circle cx="23" cy="8" r="2"/><circle cx="23" cy="14" r="2"/><circle cx="23" cy="20" r="2"/></g>'],
 ['one','One page','<rect x="13" y="3" width="20" height="24" fill="#fff" stroke="#999"/><path d="M33 3q-6 6-4 24" fill="#ddd" stroke="#999"/>'],
 ['slider','Slider','<rect x="0" y="6" width="10" height="18" fill="#fff" stroke="#999"/><rect x="14" y="4" width="18" height="22" fill="#fff" stroke="#999"/><rect x="36" y="6" width="10" height="18" fill="#fff" stroke="#999"/>'],
 ['cards','Cards','<rect x="18" y="2" width="18" height="22" fill="#eee" stroke="#999"/><rect x="14" y="4" width="18" height="22" fill="#f6f6f6" stroke="#999"/><rect x="10" y="6" width="18" height="22" fill="#fff" stroke="#999"/>'],
 ['coverflow','Coverflow','<path d="M2 8l10-3v20L2 22z" fill="#eee" stroke="#999"/><rect x="15" y="3" width="16" height="24" fill="#fff" stroke="#999"/><path d="M44 8l-10-3v20l10-3z" fill="#eee" stroke="#999"/>']];
const ITYPES=[['url','Web link'],['page','Go to page'],['book','Another flipbook'],['video','Video'],['audio','Audio'],['image','Image or GIF'],['note','Note'],['iframe','Web embed']];
async function openEditor(id){
  show('vEd');await ready;if(!canEdit){if(API)return openLogin();location.hash='b-'+id;return}
  let b=null;try{b=await S.book(id)}catch(e){}if(!b){toast('That flipbook was not found.');location.hash='';return}
  const tab=ed&&ed.tab||'style';ed={b,tab,draw:null,sel:null,viewer:null};
  $('#edTitle').value=b.title||'';$('#edSub').value=b.subtitle||'';$('#edCopy').onclick=()=>{copy(readerLink(b));logEvent('share',b.id)};$('#edShare').onclick=()=>modal(sharePanel(b,false));$('#edRead').href=bookHref(id);$('#edRead').target=API?'_blank':'_self';$('#edStats').href='#a-'+id;
  $('#edTitle').oninput=e=>{b.title=e.target.value;changed()};$('#edSub').oninput=e=>{b.subtitle=e.target.value;changed()};
  const tabs=[['style','Style'],['design','Design'],['inter','Interactive'],['lead','Lead form'],['privacy','Privacy'],['share','Share']];
  $('#edTabs').textContent='';tabs.forEach(([k,l])=>$('#edTabs').append(h('button',{role:'tab','aria-selected':String(k===ed.tab),text:l,onclick:()=>{ed.tab=k;ed.draw=null;openTabs();panel();ed.viewer.refresh()}})));
  mountViewer();panel();$('#saveState').textContent='';
  active={destroy(){ed.viewer&&ed.viewer.destroy();ed=null;clearTimeout(saveT);if(b)S.save(b)}};
}
function openTabs(){$$('#edTabs button').forEach((t,i)=>t.setAttribute('aria-selected',String(['style','design','inter','lead','privacy','share'][i]===ed.tab)))}
function mountViewer(){const keep=ed.viewer?ed.viewer.page:0;if(ed.viewer)ed.viewer.destroy();
  ed.viewer=makeViewer($('#edStage'),ed.b,{edit:true,drawing:()=>ed&&ed.draw,selId:()=>ed&&ed.sel&&ed.sel.id,getText:()=>S.text(ed.b),onDraw:addItem,onSelect:it=>{ed.sel=it;ed.tab='inter';openTabs();panel();ed.viewer.refresh()}});
  if(keep)ed.viewer.go(keep)}
function changed(remount){saveSoon(ed.b);if(remount)mountViewer();else ed.viewer.refresh()}
/* small builders */
const tg=(label,get,set,remount)=>{const c=h('input',{type:'checkbox'});c.checked=!!get();c.onchange=()=>{set(c.checked);changed(remount)};return h('label',{class:'tg'},h('span',{text:label}),c)};
const seg=(opts,get,set,remount)=>{const w=h('div',{class:'seg'});opts.forEach(([v,l])=>w.append(h('button',{'aria-pressed':String(get()===v),text:l,onclick:()=>{set(v);changed(remount);panel()}})));return w};
const txt=(label,get,set,ph,area)=>{const id='f'+newId(),i=h(area?'textarea':'input',{class:'field',id,placeholder:ph||''});i.value=get()||'';i.oninput=()=>{set(i.value);changed()};return [h('label',{class:'lbl',for:id,text:label}),i]};
async function pickUpload(accept,cb,type){const i=h('input',{type:'file',accept});i.onchange=async()=>{const f=i.files[0];if(!f)return;try{prog('Uploading '+f.name,.5);const id=await upload(f,type&&type(f));progDone();cb(id,f)}catch(e){progDone();toast(e.message)}};i.click()}
function panel(){const b=ed.b,s=b.s,p=$('#edPanel');p.textContent='';const add=(...n)=>p.append(...n.flat());
  if(ed.tab==='style'){
    add(h('label',{class:'lbl',text:'Page style'}));const g=h('div',{class:'styles'});
    STYLES.forEach(([k,l,svg])=>{const sv=document.createElementNS('http://www.w3.org/2000/svg','svg');sv.setAttribute('viewBox','0 0 46 30');sv.innerHTML=svg;
      g.append(h('button',{'aria-pressed':String(s.style===k),onclick:()=>{s.style=k;changed(true);panel()}},sv,h('span',{text:l})))});add(g);
    add(h('p',{class:'note',text:'Magazine, Book, Album and Notebook show two-page spreads. The others show one page at a time.'}));
    add(h('label',{class:'lbl',text:'Reading'}),tg('Right-to-left (Arabic, Urdu, Hebrew)',()=>s.rtl,v=>s.rtl=v,true),tg('Page-turn sound (readers can mute it)',()=>s.snd!==false,v=>s.snd=v),tg('Page shadows',()=>s.shadow,v=>s.shadow=v));
  }
  if(ed.tab==='design'){
    add(h('label',{class:'lbl',text:'Background'}),seg([['color','Colour'],['gradient','Gradient'],['image','Image']],()=>s.bgType,v=>s.bgType=v));
    if(s.bgType==='color'){const c=h('input',{type:'color',value:s.bg,style:'width:100%;height:44px;border:1px solid var(--line);border-radius:10px;margin-top:8px;background:var(--panel)'});c.oninput=()=>{s.bg=c.value;changed()};add(c)}
    if(s.bgType==='gradient'){const w=h('div',{class:'sw',style:'margin-top:8px'});GRADS.forEach((gr,i)=>w.append(h('button',{style:'background:'+gr,'aria-label':'Gradient '+(i+1),'aria-pressed':String(s.grad===i),onclick:()=>{s.grad=i;changed();panel()}})));add(w)}
    if(s.bgType==='image')add(h('div',{style:'display:flex;gap:6px;margin-top:8px'},h('button',{class:'btn',text:s.bgImg?'Change image':'Upload image',onclick:()=>pickUpload('image/png,image/jpeg,image/webp,image/gif',id=>{s.bgImg=id;changed();panel()})}),s.bgImg?h('button',{class:'btn',text:'Remove',onclick:()=>{s.bgImg=null;changed();panel()}}):null));
    add(h('label',{class:'lbl',text:'Logo'}),h('div',{style:'display:flex;gap:6px'},h('button',{class:'btn',text:s.logo?'Change logo':'Upload logo',onclick:()=>pickUpload('image/png,image/jpeg,image/webp,image/svg+xml,image/gif',id=>{s.logo=id;changed();panel()})}),
      h('button',{class:'btn',text:'Use Plinkmind logo',onclick:async()=>{try{const bl=await (await fetch(ROOT+'logo.png')).blob();s.logo=await upload(bl,'image/png');changed();panel()}catch(e){toast('Could not add the logo.')}}}),s.logo?h('button',{class:'btn',text:'Remove',onclick:()=>{s.logo=null;changed();panel()}}):null));
    add(h('label',{class:'lbl',text:'Control bar'}),seg([['dark','Dark'],['light','Light'],['minimal','Minimal']],()=>s.ctrl,v=>s.ctrl=v));
    add(h('label',{class:'lbl',text:'Reader controls'}),tg('Page numbers',()=>s.pager,v=>s.pager=v),tg('Thumbnails',()=>s.thumbs,v=>s.thumbs=v),tg('Zoom',()=>s.zoom,v=>s.zoom=v),tg('Search',()=>s.search,v=>s.search=v),
      tg('Share button',()=>s.share,v=>s.share=v),tg('PDF download button',()=>s.dl,v=>s.dl=v),tg('Fullscreen',()=>s.fs,v=>s.fs=v),tg('Page-turn arrows beside the book',()=>s.arrows,v=>s.arrows=v),tg('“Made with Plinkmind” credit',()=>s.credit,v=>s.credit=v));
    add(h('label',{class:'lbl',text:'Link and media areas'}),seg([['hover','On hover'],['always','Always'],['none','Hidden']],()=>s.hl,v=>s.hl=v));
    add(h('label',{class:'lbl',text:'Opening overlay'}),tg('Show “click to open” over the cover',()=>s.overlay.on,v=>s.overlay.on=v));if(s.overlay.on)add(txt('Overlay text',()=>s.overlay.text,v=>s.overlay.text=v));
    add(h('label',{class:'lbl',text:'Cover button'}),tg('Show a button on the cover',()=>s.cta.on,v=>{s.cta.on=v;panel()}));
    if(s.cta.on)add(txt('Button text',()=>s.cta.text,v=>s.cta.text=v),txt('Button link',()=>s.cta.url,v=>s.cta.url=fixUrl(v),'https://…'));
  }
  if(ed.tab==='inter'){
    add(h('p',{class:'note',text:'Pick a type, then drag a box on a page.'}));const g=h('div',{class:'types'});
    ITYPES.forEach(([k,l])=>{const bt=h('button',{'aria-pressed':String(ed.draw===k),onclick:()=>{ed.draw=ed.draw===k?null:k;ed.sel=null;panel();ed.viewer.refresh()}},icon(k),h('span',{text:l}));g.append(bt)});add(g);
    if(ed.draw)add(h('p',{class:'note',style:'color:var(--acc);font-weight:600',text:'Drag a box on a page to place it. Click the type again to stop.'}));
    if(ed.sel&&b.items.includes(ed.sel))add(itemForm(ed.sel));
    const L=h('div',{class:'ilist'});const byP=[...b.items].sort((a,c)=>a.p-c.p);
    if(!byP.length)L.append(h('p',{class:'note',text:'No links or media yet. Links already in your PDF are added automatically.'}));
    byP.forEach(it=>L.append(h('div',{class:'irow'+(ed.sel===it?' sel':''),onclick:()=>{ed.sel=it;ed.draw=null;ed.viewer.go(it.p);panel();ed.viewer.refresh()}},icon(it.type),h('span',{text:`p.${it.p+1} · ${desc(it)}`}))));
    add(h('label',{class:'lbl',text:`On the pages (${b.items.length})`}),L);
  }
  if(ed.tab==='lead'){const L=s.lead;
    add(tg('Ask readers for their details',()=>L.on,v=>{L.on=v;panel()}));
    if(L.on){const n=h('input',{class:'field',type:'number',min:2,max:b.pages.length,value:L.after,id:'leadAfter'});n.oninput=()=>{L.after=Math.max(2,Math.min(b.pages.length,+n.value||2));changed()};
      add(h('label',{class:'lbl',for:'leadAfter',text:'Show the form when the reader reaches page'}),n,txt('Form title',()=>L.title,v=>L.title=v),txt('Message',()=>L.msg,v=>L.msg=v,'',true),
        h('label',{class:'lbl',text:'Fields'}),tg('Name',()=>L.name,v=>L.name=v),tg('Email',()=>L.email,v=>L.email=v),tg('Phone',()=>L.phone,v=>L.phone=v),
        tg('Required to keep reading',()=>L.req,v=>L.req=v),h('p',{class:'note',text:'Editors never see the form. Answers appear under Statistics.'}),h('a',{class:'btn',href:'#a-'+b.id,text:'See collected leads'}))}
  }
  if(ed.tab==='privacy'&&API)privacyApi(b,s,add);
  if(ed.tab==='privacy'&&!API){
    add(h('label',{class:'lbl',text:'Visibility'}),tg('Published (readers with access can open it)',()=>b.published,v=>{b.published=v}));
    add(h('label',{class:'lbl',text:'Password protection'}),tg('Ask for a password',()=>s.pw.on,v=>{s.pw.on=v;panel()}));
    if(s.pw.on){const u=h('input',{class:'field',placeholder:'Username (optional)',autocomplete:'off'}),pw=h('input',{class:'field',type:'password',placeholder:'Password',autocomplete:'new-password',style:'margin-top:6px'});
      add(h('div',{class:'box'},h('p',{class:'note',style:'margin-top:0',text:'Add as many username and password pairs as you need. Leave the username empty for a shared password.'}),u,pw,
        h('button',{class:'btn pri',style:'margin-top:8px',text:'Add login',onclick:async()=>{if(pw.value.length<4){toast('Use at least 4 characters.');return}const un=u.value.trim().toLowerCase();
          s.pw.users.push({u:un,h:await sha(b.id+':'+un+':'+pw.value)});changed();panel()}})));
      s.pw.users.forEach((x,i)=>add(h('div',{class:'pwrow'},h('span',{style:'flex:1',text:x.u?'User: '+x.u:'Shared password'}),h('button',{class:'btn sm',text:'Remove',onclick:()=>{s.pw.users.splice(i,1);changed();panel()}}))));
      if(!s.pw.users.length)add(h('p',{class:'note',text:'No logins yet, so the flipbook stays open until you add one.'}))}
    add(h('p',{class:'note',text:'This is basic protection for casual sharing. Sign-in emails with one-time codes and blocking embeds on other websites need your own server.'}));
  }
  if(ed.tab==='share'){
    add(sharePanel(b,false));
    add(h('label',{class:'lbl',text:API?'Custom domain':'Custom domain (for self-hosting)'}),(()=>{const i=h('input',{class:'field',placeholder:'books.plinkmind.world',value:s.domain||''});i.onchange=()=>{s.domain=i.value.trim();changed();panel()};return i})(),
      h('p',{class:'note',text:API?`Point a CNAME record for this domain at ${(me&&me.publicHost)||'your server'}. The domain then opens this flipbook directly, with its own security certificate.`:'Leave empty to share the claude.ai link. When you host the reader on your own domain, the codes above use it.'}));
    add(h('label',{class:'lbl',text:'Social preview'}),h('div',{class:'box',style:'display:flex;gap:12px;align-items:center'},b.pages[0]?h('img',{src:src(b.pages[0].a),alt:'',style:'width:70px;box-shadow:0 2px 8px rgba(0,0,0,.2)'}):'',h('div',{},h('b',{text:b.title||'Untitled'}),h('p',{class:'note',style:'margin:2px 0',text:b.subtitle||'Read this flipbook'}))));
    add(h('label',{class:'lbl',text:'Files'}),h('div',{style:'display:flex;gap:6px;flex-wrap:wrap'},h('button',{class:'btn',text:'Download offline HTML',onclick:()=>offlineHtml(b).catch(()=>{progDone();toast('Could not build the offline file.')})}),
      b.pdf?h('button',{class:'btn',text:'Download PDF',onclick:()=>saveAsset(b.pdf,(b.title||'flipbook')+'.pdf')}):null,
      h('button',{class:'btn',text:'Replace PDF',onclick:()=>{const i=h('input',{type:'file',accept:'application/pdf,.pdf'});i.onchange=()=>i.files[0]&&replacePdf(b,i.files[0]);i.click()}})),
      h('p',{class:'note',text:'Replacing the PDF keeps the same link, design and the links and media you added.'}));
  }
}
function desc(it){return {url:it.url||'Web link',page:'Go to page '+(it.page||'?'),video:it.asset?'Video file':it.url||'Video',audio:'Audio',image:it.inline?'Image on page':'Image popup',note:(it.text||'Note').slice(0,40),iframe:it.url||'Web embed',book:'Opens another flipbook'}[it.type]}
function addItem(p,r){const it={id:newId(),p,...r,type:ed.draw};if(it.type==='page')it.page=Math.min(ed.b.pages.length,p+2);if(it.type==='image')it.inline=true;
  ed.b.items.push(it);ed.sel=it;ed.draw=null;changed();panel()}
function itemForm(it){const b=ed.b,f=h('div',{class:'box'});const set=()=>{changed()};
  f.append(h('div',{style:'display:flex;justify-content:space-between;align-items:center'},h('b',{text:ITYPES.find(t=>t[0]===it.type)[1]+' on page '+(it.p+1)}),h('button',{class:'btn sm danger',text:'Delete',onclick:()=>{b.items.splice(b.items.indexOf(it),1);ed.sel=null;changed();panel()}})));
  const media=(accept,label,type)=>h('div',{style:'display:flex;gap:6px;flex-wrap:wrap;margin-top:8px'},h('button',{class:'btn',text:it.asset?'Replace file':label,onclick:()=>pickUpload(accept,id=>{it.asset=id;set();panel()},type)}),it.asset?h('span',{class:'note',text:'File attached'}):null);
  if(it.type==='url'||it.type==='iframe')f.append(...txt(it.type==='url'?'Web address':'Page to embed (maps, forms, calendars, 360° tours)',()=>it.url,v=>it.url=fixUrl(v),'https://…'));
  if(it.type==='iframe')f.append(h('p',{class:'note',text:'Some sites refuse to be embedded. Readers can always open it in a new tab.'}));
  if(it.type==='page'){const n=h('input',{class:'field',type:'number',min:1,max:b.pages.length,value:it.page||1,id:'goP'});n.oninput=()=>{it.page=Math.max(1,Math.min(b.pages.length,+n.value||1));set()};f.append(h('label',{class:'lbl',for:'goP',text:'Go to page'}),n)}
  if(it.type==='video'){f.append(media('video/mp4,video/webm','Upload video (MP4, WebM)'),...txt('…or a video file link',()=>it.url,v=>it.url=fixUrl(v),'https://…/video.mp4'))}
  if(it.type==='audio'){f.append(media('audio/mp4,audio/x-m4a,audio/webm,video/mp4,video/webm,.m4a','Upload audio (M4A, WebM)',fl=>/webm$/i.test(fl.name)?'video/webm':'video/mp4'),h('p',{class:'note',text:'MP3 isn’t supported by the file store. Convert to M4A first.'}))}
  if(it.type==='image'){f.append(media('image/png,image/jpeg,image/webp,image/gif','Upload image or GIF'),h('div',{style:'margin-top:8px'},seg([[true,'Show on the page'],[false,'Open in a popup']],()=>!!it.inline,v=>it.inline=v)),...txt('Description',()=>it.text,v=>it.text=v))}
  if(it.type==='note')f.append(...txt('Note text',()=>it.text,v=>it.text=v,'',true));
  if(it.type==='book'){const sel=h('select',{class:'field',id:'bkSel'},h('option',{value:'',text:'Loading flipbooks…'}));
    S.books().then(list=>{sel.textContent='';sel.append(h('option',{value:'',text:'Choose a flipbook'}),...list.filter(x=>x.id!==b.id).map(x=>h('option',{value:x.id,text:x.title||'Untitled',selected:x.id===it.book})))}).catch(()=>{});
    sel.onchange=()=>{it.book=sel.value;set()};f.append(h('label',{class:'lbl',for:'bkSel',text:'Open this flipbook'}),sel)}
  return f}

function privacyApi(b,s,add){
  const mode=s.access==='email'?'email':s.pw.on?'password':'open';
  add(h('label',{class:'lbl',text:'Visibility'}),tg('Published (anyone with the link can find it)',()=>b.published,v=>{b.published=v}));
  add(h('label',{class:'lbl',text:'Who can open it'}),seg([['open','Anyone with the link'],['password','Password'],['email','Email code']],()=>mode,v=>{s.access=v==='email'?'email':'open';s.pw.on=v==='password'}));
  if(mode==='password'){const u=h('input',{class:'field',placeholder:'Username (optional)',autocomplete:'off'}),pw=h('input',{class:'field',type:'password',placeholder:'Password',autocomplete:'new-password',style:'margin-top:6px'});
    add(h('div',{class:'box'},h('p',{class:'note',style:'margin-top:0',text:'Add as many logins as you need. Leave the username empty for one shared password. Passwords are stored hashed on your server.'}),u,pw,
      h('button',{class:'btn pri',style:'margin-top:8px',text:'Add login',onclick:()=>{if(pw.value.length<4){toast('Use at least 4 characters.');return}s.pw.users.push({u:u.value.trim().toLowerCase(),set:pw.value});changed();panel()}})));
    s.pw.users.forEach((x,i)=>add(h('div',{class:'pwrow'},h('span',{style:'flex:1',text:x.u?'User: '+x.u:'Shared password'}),h('button',{class:'btn sm',text:'Remove',onclick:()=>{s.pw.users.splice(i,1);changed();panel()}}))));
    if(!s.pw.users.length)add(h('p',{class:'note',text:'No logins yet, so the flipbook stays open until you add one.'}))}
  if(mode==='email'){const ta=h('textarea',{class:'field',id:'emAllow',placeholder:'name@company.com\n@company.com'});ta.value=(s.emailAllow||[]).join('\n');
    ta.onchange=()=>{s.emailAllow=ta.value.split(/[\s,]+/).map(x=>x.trim().toLowerCase()).filter(Boolean);changed()};
    add(h('p',{class:'note',text:'Readers type their email and get a one-time code. Each verified email is added to your leads.'}),h('label',{class:'lbl',for:'emAllow',text:'Who may get a code (one per line; @company.com allows a whole domain; leave empty for anyone)'}),ta,
      me&&me.smtp?null:h('p',{class:'note',style:'color:#c2410c',text:'Email sending isn’t set up on the server yet, so codes are only written to the server log. Add the SMTP settings to .env.'}))}
  const em=h('textarea',{class:'field',id:'embedDom',placeholder:'plinkmind.world\nwww.plinkmind.world'});em.value=(s.embed||[]).join('\n');em.onchange=()=>{s.embed=em.value.split(/[\s,]+/).map(x=>x.trim()).filter(Boolean);changed()};
  add(h('label',{class:'lbl',for:'embedDom',text:'Allow embedding only on these websites (empty = any website)'}),em);
  const ga=h('input',{class:'field',id:'gaId',placeholder:'G-XXXXXXXXXX',value:s.ga||''});ga.onchange=()=>{s.ga=ga.value.trim().toUpperCase();changed()};
  add(h('label',{class:'lbl',for:'gaId',text:'Google Analytics measurement ID'}),ga);
}

/* ================= sign-in and settings (server mode) ================= */
function navUser(){if(!API)return;$('#navSettings').hidden=!canEdit;$('#signOut').hidden=!canEdit;$('#saveState').textContent=''}
async function openLogin(){show('vLogin');const root=$('#vLogin');root.textContent='';const signup=me&&me.canSignup;const err=h('p',{class:'note',style:'color:#d0341f'});
  const name=h('input',{class:'field',placeholder:'Your name',autocomplete:'name','aria-label':'Name'}),email=h('input',{class:'field',type:'email',placeholder:'Email',autocomplete:'email',required:true,'aria-label':'Email'}),
    pw=h('input',{class:'field',type:'password',placeholder:signup?'Choose a password (8+ characters)':'Password',autocomplete:signup?'new-password':'current-password',required:true,'aria-label':'Password'});
  root.append(h('form',{class:'gate',style:'margin-top:10vh',onsubmit:async e=>{e.preventDefault();err.textContent='';try{await api('POST',signup?'/api/auth/signup':'/api/auth/login',{name:name.value,email:email.value,password:pw.value});location.reload()}catch(x){err.textContent=x.message}}},
    h('img',{src:'/favicon.png',alt:'',width:48,height:48}),h('h2',{text:signup?'Create the owner account':'Sign in to Flipbook Studio'}),h('p',{class:'note',text:signup?'You’re the first person here, so this account will own the studio.':'Use the account the studio owner gave you.'}),
    signup?name:null,email,pw,err,h('button',{class:'btn pri',type:'submit',text:signup?'Create account':'Sign in'})));email.focus()}
async function openSettings(){await ready;if(!API||!canEdit)return API?openLogin():openLibrary();show('vSettings','settings');const root=$('#vSettings');root.textContent='';const u=me.user;
  root.append(backBtn('Back to library'),h('h1',{text:'Settings'}),h('p',{class:'note',text:`Signed in as ${u.email} (${u.role}). Studio address: ${me.publicUrl}`}));
  const g=h('div',{class:'two',style:'margin-top:18px'});root.append(g);
  const nm=h('input',{class:'field',value:u.name||'','aria-label':'Name'}),cur=h('input',{class:'field',type:'password',placeholder:'Current password',autocomplete:'current-password','aria-label':'Current password'}),nw=h('input',{class:'field',type:'password',placeholder:'New password',autocomplete:'new-password','aria-label':'New password'});
  g.append(h('div',{class:'pane'},h('h3',{text:'Your profile'}),h('label',{class:'lbl',text:'Name'}),nm,h('label',{class:'lbl',text:'Change password'}),cur,h('div',{style:'height:6px'}),nw,
    h('div',{style:'margin-top:10px'},h('button',{class:'btn pri',text:'Save',onclick:async()=>{try{await api('PUT','/api/me',{name:nm.value,password:cur.value,newPassword:nw.value||undefined});cur.value=nw.value='';toast('Saved.')}catch(x){toast(x.message)}}}))));
  const keys=h('div',{class:'ilist'}),kn=h('input',{class:'field',placeholder:'Key name, e.g. WordPress site','aria-label':'Key name'}),shown=h('div');
  const loadKeys=async()=>{keys.textContent='';(await api('GET','/api/keys')).forEach(k=>keys.append(h('div',{class:'irow'},h('span',{text:`${k.name} · ${k.prefix}… · ${k.last_used?'used '+fmtDate(k.last_used):'never used'}`}),h('button',{class:'btn sm danger',text:'Revoke',onclick:async()=>{await api('DELETE','/api/keys/'+k.id);loadKeys()}}))))};
  g.append(h('div',{class:'pane'},h('h3',{text:'API keys'}),h('p',{class:'note',text:'Use a key as “Authorization: Bearer <key>” to call the API from other apps. The README lists the endpoints.'}),kn,
    h('div',{style:'margin-top:8px'},h('button',{class:'btn',text:'Create key',onclick:async()=>{try{const r=await api('POST','/api/keys',{name:kn.value});kn.value='';shown.textContent='';shown.append(h('div',{class:'box'},h('p',{class:'note',style:'margin-top:0',text:'Copy this key now. It won’t be shown again.'}),h('input',{class:'field',readonly:true,value:r.key}),h('button',{class:'btn sm',style:'margin-top:6px',text:'Copy',onclick:()=>copy(r.key)})));loadKeys()}catch(x){toast(x.message)}}})),shown,keys));
  loadKeys().catch(()=>{});
  if(u.role==='owner'){const list=h('div',{class:'ilist'}),e=h('input',{class:'field',type:'email',placeholder:'Email','aria-label':'Email'}),n=h('input',{class:'field',placeholder:'Name','aria-label':'Name',style:'margin-top:6px'}),p=h('input',{class:'field',placeholder:'Starting password (8+ characters)','aria-label':'Starting password',style:'margin-top:6px'});
    const load=async()=>{list.textContent='';(await api('GET','/api/users')).forEach(x=>list.append(h('div',{class:'irow'},h('span',{text:`${x.name||x.email} · ${x.email} · ${x.role}`}),x.id===u.id?null:h('button',{class:'btn sm danger',text:'Remove',onclick:async()=>{if(await ask('Remove '+x.email+' from the studio?','Remove')){await api('DELETE','/api/users/'+x.id);load()}}}))))};
    g.append(h('div',{class:'pane'},h('h3',{text:'Team members'}),h('p',{class:'note',text:'Everyone here can create and edit flipbooks. Only owners manage the team.'}),list,h('label',{class:'lbl',text:'Add someone'}),e,n,p,
      h('div',{style:'margin-top:8px'},h('button',{class:'btn pri',text:'Add member',onclick:async()=>{try{await api('POST','/api/users',{email:e.value,name:n.value,password:p.value});e.value=n.value=p.value='';toast('Added. Share the password with them.');load()}catch(x){toast(x.message)}}}))));load().catch(()=>{})}
  g.append(h('div',{class:'pane'},h('h3',{text:'Server'}),h('p',{class:'note',text:me.smtp?'Email sending is set up.':'Email sending is not set up yet. Add SMTP settings in .env to send email access codes.'})));
}

/* ================= heat maps ================= */
const fmtSec=s=>{s=Math.round(s||0);return s<60?s+'s':Math.floor(s/60)+'m '+(s%60)+'s'};
const ramp=a=>{const st=[[0,[37,99,235]],[.35,[6,182,212]],[.55,[34,197,94]],[.75,[250,204,21]],[1,[239,68,68]]];a=Math.max(0,Math.min(1,a));
  for(let i=1;i<st.length;i++)if(a<=st[i][0]){const [a0,c0]=st[i-1],[a1,c1]=st[i],t=(a-a0)/(a1-a0);return c0.map((v,j)=>Math.round(v+(c1[j]-v)*t))}return st[4][1]};
function heatPane(b,heat,time,visits){
  const N=b.pages.length,pane=h('div',{class:'pane',style:'margin-top:18px'});
  if(!N)return pane;
  const tot=p=>Object.values(heat[p]||{}).reduce((x,c)=>x+c,0);let cur=0,bm=0;for(let p=0;p<N;p++)if(tot(p)>bm){bm=tot(p);cur=p}
  const img=h('img',{alt:'',style:'width:100%;display:block'}),cv=h('canvas',{style:'position:absolute;inset:0;width:100%;height:100%;pointer-events:none'});
  const wrap=h('div',{class:'hmwrap'},img,cv),lab=h('p',{class:'note',style:'text-align:center'});
  const prev=h('button',{class:'btn sm',text:'‹ Previous page',onclick:()=>{if(cur>0){cur--;draw()}}}),next=h('button',{class:'btn sm',text:'Next page ›',onclick:()=>{if(cur<N-1){cur++;draw()}}});
  const maxT=Math.max(0.0001,...b.pages.map((_,i)=>time[i]||0)),att=h('div',{class:'att'});
  b.pages.forEach((p,i)=>{const t=time[i]||0,c=ramp(t/maxT);
    att.append(h('button',{class:'attc','data-i':i,title:`Page ${i+1}: ${fmtSec(visits?t/visits:0)} per visit`,onclick:()=>{cur=i;draw()}},h('img',{src:src(p.a),alt:'Page '+(i+1),loading:'lazy'}),
      h('i',{style:`background:rgba(${c.join(',')},${t?(.2+.5*t/maxT).toFixed(2):0})`}),h('span',{text:`${i+1} · ${fmtSec(visits?t/visits:0)}`})))});
  function draw(){const pg=b.pages[cur];img.src=src(pg.a);const W=240,H=Math.max(1,Math.round(W*pg.h/pg.w));cv.width=W;cv.height=H;
    const x=cv.getContext('2d'),cells=heat[cur]||{},vals=Object.values(cells),mx=Math.max(1,...vals),off=h('canvas',{width:W,height:H}),ox=off.getContext('2d');
    for(const [k,n] of Object.entries(cells)){const cx=(k%20+.5)/20*W,cy=(Math.floor(k/20)+.5)/20*H,r=W/8,g=ox.createRadialGradient(cx,cy,0,cx,cy,r);
      g.addColorStop(0,`rgba(0,0,0,${Math.min(1,.3+.7*n/mx)})`);g.addColorStop(1,'rgba(0,0,0,0)');ox.fillStyle=g;ox.fillRect(cx-r,cy-r,2*r,2*r)}
    const id=ox.getImageData(0,0,W,H),d=id.data;for(let i=0;i<d.length;i+=4){const al=d[i+3]/255;if(!al)continue;const c=ramp(al);d[i]=c[0];d[i+1]=c[1];d[i+2]=c[2];d[i+3]=Math.round(Math.min(.72,al*1.1)*255)}
    x.clearRect(0,0,W,H);x.putImageData(id,0,0);
    lab.textContent=`Page ${cur+1} of ${N} · ${tot(cur)} tap${tot(cur)===1?'':'s'} · ${fmtSec(visits?(time[cur]||0)/visits:0)} average reading time`;
    prev.disabled=cur<=0;next.disabled=cur>=N-1;$$('.attc',att).forEach(e=>e.classList.toggle('on',+e.dataset.i===cur))}
  const legend=h('div',{class:'hmleg'},h('span',{text:'Less'}),h('i'),h('span',{text:'More'}));
  pane.append(h('h3',{text:'Heat maps'}),h('p',{class:'note',text:'Where readers tap on each page, and how long they spend on it. Pick a page below to see its tap map.'}),
    h('div',{class:'hmgrid'},h('div',{},h('h4',{class:'lbl',style:'margin-top:4px',text:'Tap heat map'}),wrap,lab,h('div',{style:'display:flex;gap:6px;justify-content:center'},prev,next),legend),
      h('div',{},h('h4',{class:'lbl',style:'margin-top:4px',text:'Attention: average time on each page'}),att)));
  if(!Object.keys(heat).length&&!Object.keys(time).length)pane.append(h('p',{class:'note',text:'No reading data yet. Heat maps fill in as readers open the flipbook.'}));
  draw();return pane}

/* ================= analytics dashboard (all flipbooks) ================= */
const DAYS=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'],ACT={view:'Views',convert:'PDF → flipbook',pdf:'Flipbook → PDF',share:'Shares',offline:'Offline downloads',lead:'Leads'};
const dayKey=t=>{const d=new Date(t);return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate()};
async function loadAnalytics(){
  const books=await S.books().catch(()=>[]);
  if(API){const r=await api('GET','/api/analytics');return {books,visits:r.visits,events:r.events,leads:r.leads}}
  const visits=[],events=[],leads=[];
  if(db){try{(await db.collection('visits').get()).docs.forEach(d=>{const x=d.data();
      for(const [bid,e] of Object.entries(x.books||{})){const tot=Object.values(e.time||{}).reduce((s,c)=>s+c,0),per=e.n?tot/e.n:0;(e.v||[]).forEach(t=>visits.push({b:bid,at:t,dev:e.dev,time:per,v:d.id}))}
      (x.act||[]).forEach(([at,t,b])=>events.push({b,t,at}))})}catch(e){}
    try{(await db.collection('leads').get()).docs.forEach(d=>Object.entries(d.data().items||{}).forEach(([b,l])=>leads.push({b,at:l.at})))}catch(e){}}
  else local.leads.forEach(l=>leads.push({b:l.book,at:l.at}));
  return {books,visits,events,leads}}
function heatCell(v,max,title,txt){const c=ramp(max?v/max:0);return h('div',{class:'hc',title,style:v?`background:rgba(${c.join(',')},${(.25+.75*v/max).toFixed(2)})`:''},txt!=null?h('span',{text:txt}):null)}
const NS='http://www.w3.org/2000/svg';
const niceMax=v=>{if(v<=4)return 4;const p=Math.pow(10,Math.floor(Math.log10(v))),f=v/p;return (f<=1?1:f<=2?2:f<=2.5?2.5:f<=5?5:10)*p};
const escT=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function legend(series){return h('div',{class:'lg'},series.map(s=>h('span',{},h('i',{style:'background:'+s.color}),s.name)))}
function lineChart(labels,series,{fmt=v=>String(Math.round(v)),height=260}={}){
  const fig=h('div',{class:'fig',style:`height:${height}px`}),svg=document.createElementNS(NS,'svg'),tip=h('div',{class:'tip',hidden:true});fig.append(svg,tip);
  const draw=()=>{const W=fig.clientWidth,H=fig.clientHeight;if(!W)return;const m={l:42,r:14,t:10,b:26},iw=W-m.l-m.r,ih=H-m.t-m.b,n=labels.length;
    const max=niceMax(Math.max(0,...series.flatMap(s=>s.data))),x=k=>m.l+(n<2?iw/2:k*iw/(n-1)),y=v=>m.t+ih-v/max*ih;let g='';
    for(let k=0;k<=4;k++){const v=max*k/4,yy=y(v).toFixed(1);g+=`<line class="grid" x1="${m.l}" x2="${W-m.r}" y1="${yy}" y2="${yy}"/><text class="ax" x="${m.l-8}" y="${+yy+4}" text-anchor="end">${escT(fmt(v))}</text>`}
    const every=Math.max(1,Math.ceil(n/(W<520?4:7)));labels.forEach((l,k)=>{if(k%every===0)g+=`<text class="ax" x="${x(k)}" y="${H-6}" text-anchor="middle">${escT(l)}</text>`});
    series.forEach(s=>{g+=`<path d="${s.data.map((v,k)=>(k?'L':'M')+x(k).toFixed(1)+' '+y(v).toFixed(1)).join('')}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`});
    g+=`<line class="xh" y1="${m.t}" y2="${m.t+ih}" visibility="hidden"/>`+series.map((s,j)=>`<circle class="dot" data-j="${j}" r="4.5" fill="${s.color}" stroke="#fff" stroke-width="2" visibility="hidden"/>`).join('')+`<rect class="hit" x="${m.l}" y="0" width="${iw}" height="${H}" fill="transparent"/>`;
    svg.setAttribute('viewBox',`0 0 ${W} ${H}`);svg.innerHTML=g;const hit=svg.querySelector('.hit'),xh=svg.querySelector('.xh');
    hit.onpointermove=ev=>{const r=svg.getBoundingClientRect(),k=Math.max(0,Math.min(n-1,Math.round((ev.clientX-r.left-m.l)/iw*(n-1)))),xx=x(k);
      xh.setAttribute('x1',xx);xh.setAttribute('x2',xx);xh.setAttribute('visibility','visible');
      svg.querySelectorAll('.dot').forEach(d=>{const sr=series[+d.dataset.j];d.setAttribute('cx',xx);d.setAttribute('cy',y(sr.data[k]));d.setAttribute('visibility','visible')});
      tip.textContent='';tip.append(h('b',{text:labels[k]}),...series.map(sr=>h('div',{},h('i',{style:'background:'+sr.color}),sr.name+': '+fmt(sr.data[k]))));tip.hidden=false;
      tip.style.left=Math.min(W-tip.offsetWidth-4,Math.max(4,xx+12))+'px';tip.style.top=m.t+'px'};
    hit.onpointerleave=()=>{tip.hidden=true;svg.querySelectorAll('.dot,.xh').forEach(d=>d.setAttribute('visibility','hidden'))}};
  new ResizeObserver(draw).observe(fig);return fig}
function colChart(labels,values,{color='var(--s1)',fmt=v=>String(Math.round(v)),height=240}={}){
  const fig=h('div',{class:'fig',style:`height:${height}px`}),svg=document.createElementNS(NS,'svg'),tip=h('div',{class:'tip',hidden:true});fig.append(svg,tip);
  const draw=()=>{const W=fig.clientWidth,H=fig.clientHeight;if(!W)return;const m={l:42,r:10,t:10,b:42},iw=W-m.l-m.r,ih=H-m.t-m.b,n=values.length,max=niceMax(Math.max(0,...values));
    const slot=iw/n,bw=Math.min(56,slot*.62),y=v=>m.t+ih-v/max*ih;let g='';
    for(let k=0;k<=4;k++){const v=max*k/4,yy=y(v).toFixed(1);g+=`<line class="grid" x1="${m.l}" x2="${W-m.r}" y1="${yy}" y2="${yy}"/><text class="ax" x="${m.l-8}" y="${+yy+4}" text-anchor="end">${escT(fmt(v))}</text>`}
    values.forEach((v,k)=>{const x0=m.l+slot*k+(slot-bw)/2,top=y(v),base=m.t+ih,r=Math.min(4,bw/2,base-top);
      g+=v>0?`<path class="bar" data-k="${k}" fill="${color}" d="M${x0} ${base}V${top+r}Q${x0} ${top} ${x0+r} ${top}H${x0+bw-r}Q${x0+bw} ${top} ${x0+bw} ${top+r}V${base}Z"/>`:'';
      {const L=labels[k],sp=L.indexOf(' '),two=slot<90&&sp>0,cx=x0+bw/2;g+=two?`<text class="ax" x="${cx}" y="${H-28}" text-anchor="middle"><tspan x="${cx}">${escT(L.slice(0,sp))}</tspan><tspan x="${cx}" dy="13">${escT(L.slice(sp+1))}</tspan></text>`:`<text class="ax" x="${cx}" y="${H-24}" text-anchor="middle">${escT(L)}</text>`}
      g+=`<rect class="hitb" data-k="${k}" x="${m.l+slot*k}" y="${m.t}" width="${slot}" height="${ih}" fill="transparent"/>`});
    svg.setAttribute('viewBox',`0 0 ${W} ${H}`);svg.innerHTML=g;
    svg.querySelectorAll('.hitb').forEach(rc=>{rc.onpointerenter=()=>{const k=+rc.dataset.k;tip.textContent='';tip.append(h('b',{text:labels[k]}),h('div',{text:fmt(values[k])}));tip.hidden=false;
      tip.style.left=Math.min(W-tip.offsetWidth-4,m.l+slot*k+slot/2)+'px';tip.style.top=Math.max(0,y(values[k])-48)+'px';svg.querySelectorAll('.bar').forEach(b=>b.style.opacity=b.dataset.k==k?1:.45)};
      rc.onpointerleave=()=>{tip.hidden=true;svg.querySelectorAll('.bar').forEach(b=>b.style.opacity=1)}})};
  new ResizeObserver(draw).observe(fig);return fig}
function hBars(rows,fmt=v=>String(v)){const mx=Math.max(1,...rows.map(r=>r[1]));
  return rows.length?h('div',{class:'hb2'},rows.map(([l,v,href])=>h('div',{class:'r',title:`${l}: ${fmt(v)}`},href?h('a',{class:'hb',href,text:l}):h('span',{text:l}),h('div',{class:'tr'},h('b',{style:`width:${v/mx*100}%`})),h('span',{text:fmt(v)})))):h('p',{class:'note',text:'No data yet.'})}

let AN=null;
async function openAnalytics(){await ready;if(!canEdit)return API?openLogin():openLibrary();show('vAnalytics','analytics');const root=$('#vAnalytics');root.textContent='';
  root.append(backBtn('Back to library'),h('div',{class:'libhead'},h('div',{},h('h1',{text:'Analytics'}),h('p',{class:'note',text:'Conversions, downloads, shares, views, reading time and leads across all your flipbooks.'}))),h('p',{class:'note',text:'Loading analytics…'}));
  try{AN=await loadAnalytics()}catch(e){root.lastChild.textContent='Analytics could not be loaded: '+e.message;return}root.lastChild.remove();
  const range=h('select',{class:'field',style:'width:auto','aria-label':'Date range'},[[7,'Last 7 days'],[30,'Last 30 days'],[90,'Last 90 days'],[180,'Last 6 months']].map(([v,t])=>h('option',{value:v,text:t,selected:v===30})));
  const book=h('select',{class:'field',style:'width:auto;max-width:280px','aria-label':'Flipbook'},h('option',{value:'',text:'All flipbooks'}),AN.books.map(b=>h('option',{value:b.id,text:b.title||'Untitled'})));
  const body=h('div');root.append(h('div',{class:'filt'},range,book,h('span',{class:'note',text:'Times are in your time zone.'})),body);
  const go=()=>renderAnalytics(body,+range.value,book.value);range.onchange=go;book.onchange=go;go()}
function renderAnalytics(body,days,only){body.textContent='';const D=AN,since=new Date();since.setHours(0,0,0,0);since.setDate(since.getDate()-(days-1));
  const inB=x=>!only||x.b===only,V=D.visits.filter(v=>v.at>=+since&&inB(v)),E=D.events.filter(e=>e.at>=+since&&inB(e)),L=D.leads.filter(l=>l.at>=+since&&inB(l));
  const cnt=t=>E.filter(e=>e.t===t).length,readers=new Set(V.map(v=>v.v||v.b+'-'+v.at)).size,timeSum=V.reduce((s,v)=>s+(v.time||0),0);
  const books=only?D.books.filter(b=>b.id===only):D.books;
  body.append(h('div',{class:'kpis'},[['Views',V.length],['Unique readers',readers],['Avg. reading time',fmtSec(V.length?timeSum/V.length:0)],['Flipbook → PDF',cnt('pdf')],['PDF → flipbook',cnt('convert')],['Shares',cnt('share')],['Leads',L.length],['Flipbooks',books.length]]
    .map(([l,v])=>h('div',{class:'kpi'},h('span',{class:'note',text:l}),h('b',{text:String(v)}),h('small',{text:days===180?'last 6 months':`last ${days} days`})))));
  /* daily series */
  const dks=[],lab=[];for(let k=0;k<days;k++){const d=new Date(since);d.setDate(since.getDate()+k);dks.push(dayKey(d));lab.push(d.toLocaleDateString(undefined,{day:'numeric',month:'short'}))}
  const daily=(arr,f=()=>true)=>{const m={};arr.filter(f).forEach(x=>{const k=dayKey(x.at);m[k]=(m[k]||0)+1});return dks.map(k=>m[k]||0)};
  const sV=daily(V),sP=daily(E,e=>e.t==='pdf'),sS=daily(E,e=>e.t==='share'),sC=daily(E,e=>e.t==='convert'),sL=daily(L);
  const series=[{name:'Views',color:'#257de0',data:sV},{name:'Flipbook → PDF',color:'#f47230',data:sP},{name:'Shares',color:'#00b894',data:sS},{name:'PDF → flipbook',color:'#f2a600',data:sC}];
  const tm={},tc={};V.forEach(v=>{const k=dayKey(v.at);tm[k]=(tm[k]||0)+(v.time||0);tc[k]=(tc[k]||0)+1});const sT=dks.map(k=>tc[k]?tm[k]/tc[k]:0);
  const byBook=books.map(b=>[b.title||'Untitled',V.filter(v=>v.b===b.id).length,'#a-'+b.id]).sort((x,y)=>y[1]-x[1]).slice(0,10);
  const types=[['view','Views',V.length],['pdf','PDF downloads',cnt('pdf')],['convert','Conversions',cnt('convert')],['share','Shares',cnt('share')],['offline','Offline',cnt('offline')],['lead','Leads',L.length]];
  const grp=key=>{const m={};V.forEach(v=>{const k=v[key]||'Unknown';m[k]=(m[k]||0)+1});return Object.entries(m).sort((x,y)=>y[1]-x[1]).slice(0,8)};
  body.append(h('div',{class:'pane'},h('h3',{text:'Activity over time'}),h('p',{class:'note',text:'Views, PDF downloads, shares and conversions per day. Hover the chart for exact numbers.'}),legend(series),lineChart(lab,series,{height:300})),
    h('div',{class:'two',style:'margin-top:18px'},
      h('div',{class:'pane'},h('h3',{text:'Views by flipbook'}),h('p',{class:'note',text:'Click a name to open that flipbook’s page heat maps.'}),hBars(byBook)),
      h('div',{class:'pane'},h('h3',{text:'Activity by type'}),h('p',{class:'note',text:'PDF downloads are flipbook → PDF. Conversions are PDF → flipbook.'}),colChart(types.map(t=>t[1]),types.map(t=>t[2])))),
    h('div',{class:'two',style:'margin-top:18px'},
      h('div',{class:'pane'},h('h3',{text:'Average reading time per day'}),legend([{name:'Seconds per visit',color:'#257de0'}]),lineChart(lab,[{name:'Avg. time',color:'#257de0',data:sT}],{fmt:fmtSec,height:240})),
      h('div',{class:'pane'},h('h3',{text:'Devices'}),hBars(grp('dev')),h('h3',{style:'margin-top:18px',text:'Countries'}),API?hBars(grp('country')):h('p',{class:'note',text:'Countries are recorded on your own server.'}))));
  /* heat maps */
  const all=[...V.map(v=>({at:v.at,t:'view',b:v.b})),...E,...L.map(l=>({at:l.at,t:'lead',b:l.b}))];
  const dh=Array.from({length:7},()=>Array(24).fill(0));V.forEach(v=>{const d=new Date(v.at);dh[(d.getDay()+6)%7][d.getHours()]++});const mdh=Math.max(0,...dh.flat());
  const g1=h('div',{class:'hm hm24'},h('span'),Array.from({length:24},(_,k)=>h('span',{class:'hl',text:k%3?'':String(k)})),dh.map((row,r)=>[h('span',{class:'hl',text:DAYS[r]}),row.map((v,c)=>heatCell(v,mdh,`${DAYS[r]} ${c}:00–${c+1}:00 · ${v} view${v===1?'':'s'}`))]));
  const per={};all.forEach(x=>{const k=dayKey(x.at);per[k]=(per[k]||0)+1});const today=new Date();today.setHours(0,0,0,0);
  const st=new Date(today);st.setDate(st.getDate()-84-((today.getDay()+6)%7));const cells=[];let mc=0;
  for(let k=0;k<91;k++){const d=new Date(st);d.setDate(st.getDate()+k);const v=d>today?null:(per[dayKey(d)]||0);if(v>mc)mc=v;cells.push([d,v])}
  const g2=h('div',{class:'hm hmcal'},DAYS.map((dn,r)=>[h('span',{class:'hl',text:r%2?'':dn}),Array.from({length:13},(_,w)=>{const [d,v]=cells[w*7+r];return v==null?h('div',{class:'hc off'}):heatCell(v,mc,`${d.toDateString()} · ${v} activit${v===1?'y':'ies'}`)})]));
  const top=books.map(b=>({b,n:V.filter(v=>v.b===b.id).length})).sort((x,y)=>y.n-x.n).slice(0,12),tk=['view','convert','pdf','share','offline','lead'];
  const mix=top.map(({b})=>tk.map(t=>all.filter(x=>x.b===b.id&&x.t===t).length)),cm=tk.map((_,j)=>Math.max(0,...mix.map(r=>r[j])));
  const g4=h('div',{class:'hm hmmix'},h('span'),tk.map(t=>h('span',{class:'hl',text:ACT[t]})),top.map(({b},r)=>[h('a',{class:'hl hb',href:'#a-'+b.id,text:b.title||'Untitled'}),mix[r].map((v,j)=>heatCell(v,cm[j],`${b.title||'Untitled'} · ${ACT[tk[j]]}: ${v}`,String(v)))]));
  const leg=()=>h('div',{class:'hmleg'},h('span',{text:'Less'}),h('i'),h('span',{text:'More'}));
  body.append(h('div',{class:'two',style:'margin-top:18px'},
      h('div',{class:'pane'},h('h3',{text:'Heat map: when people read'}),h('p',{class:'note',text:'Views by weekday and hour.'}),h('div',{class:'scroll'},g1),leg()),
      h('div',{class:'pane'},h('h3',{text:'Heat map: activity calendar'}),h('p',{class:'note',text:'All activity per day over the last 12 weeks.'}),h('div',{class:'scroll'},g2),leg())),
    h('div',{class:'pane',style:'margin-top:18px'},h('h3',{text:'Heat map: activity mix by flipbook'}),h('p',{class:'note',text:'Each column has its own scale, so you can see which flipbook leads on each activity.'}),h('div',{class:'scroll'},top.length?g4:h('p',{class:'note',text:'No flipbooks yet.'})),leg()));
  /* table view of the daily numbers */
  const rows=dks.map((k,j)=>[lab[j],sV[j],sP[j],sS[j],sC[j],sL[j]]).reverse();
  body.append(h('details',{class:'pane',style:'margin-top:18px'},h('summary',{style:'cursor:pointer;font-weight:600',text:'Show the numbers as a table'}),
    h('div',{class:'scroll',style:'margin-top:10px'},h('table',{},h('thead',{},h('tr',{},['Date','Views','Flipbook → PDF','Shares','PDF → flipbook','Leads'].map(t=>h('th',{text:t})))),
      h('tbody',{},rows.map(r=>h('tr',{},r.map((c,j)=>h('td',{style:j?'text-align:right;font-variant-numeric:tabular-nums':'',text:String(c)})))))))));
  if(!all.length)body.prepend(h('p',{class:'note',style:'margin-bottom:12px',text:'No activity in this period yet. Charts fill in as you convert PDFs and people read, download and share your flipbooks.'}));
  if(!API)body.append(h('p',{class:'note',style:'margin-top:14px',text:'On claude.ai, activity is recorded for signed-in people with access to this studio. On your own server it’s recorded for everyone.'}))}

/* ================= contact us ================= */
const SITE={
  async get(){let c={};if(API){try{c=(await api('GET','/api/public/site')).contact||{}}catch(e){}}else if(!db)c=local.contact||{};else{try{const d=await db.doc('site/contact').get();c=d.exists?clone(d.data()):{}}catch(e){}}return withDefault(c)},
  save(c){if(API)return api('PUT','/api/site',{contact:c});if(!db){local.contact=c;return Promise.resolve()}return queue(()=>db.doc('site/contact').set(c))},
  async send(m){if(API)return api('POST','/api/public/contact',m);if(!db){(local.msgs=local.msgs||[]).push(m);return}
    if(!uid)throw new Error('Sign in to claude.ai to send a message.');const ref=db.doc('contact/'+uid),sn=await ref.get(),d=sn.exists?clone(sn.data()):{};d.items=[...(d.items||[]),m].slice(-50);await ref.set(d)},
  async list(){if(API)return api('GET','/api/contact-messages');if(!db)return (local.msgs||[]).map((m,k)=>({...m,id:'l'+k}));const out=[];
    (await db.collection('contact').get()).docs.forEach(d=>(d.data().items||[]).forEach((m,k)=>out.push({...m,id:d.id+':'+k})));return out.sort((x,y)=>y.at-x.at)}};
const CFIELDS=[['email','Email','mail','Project enquiries, partnerships, press and data requests.'],['phone','Phone','tel','Speak to the team about a project or a demo.'],['address','Office','pin','Visit us in Jaipur, Rajasthan. Directions open in Google Maps.'],['website','Website','globe','Learn more about Plinkmind.'],['hours','Working hours','clock','']];
const CONTACT_DEFAULT={email:'dreamer@plinkmind.world',phone:'+91 73399 92217',address:'4th Floor, Bhamashah Techno Hub, Jaipur',website:'',hours:''};
const withDefault=c=>c&&Object.keys(c).length?c:{...CONTACT_DEFAULT};
async function openContact(){await ready;show('vContact','contact');const root=$('#vContact');root.textContent='';const info=await SITE.get();
  root.append(backBtn(canEdit?'Back to library':'Home'),h('h1',{text:'Contact us'}),h('p',{class:'note',text:'Questions about flipbooks, workshops or a custom setup? Send us a message and we’ll get back to you.'}));
  const left=h('div',{class:'pane'}),right=h('div',{class:'pane'});root.append(h('div',{class:'contact'},left,right));
  const drawInfo=()=>{left.textContent='';left.append(h('h3',{text:'Get in touch'}));const shown=CFIELDS.filter(([k])=>info[k]);
    const link=(k,v)=>k==='email'?'mailto:'+v:k==='phone'?'tel:'+v.replace(/[^\d+]/g,''):k==='address'?'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(v):k==='website'&&safeUrl(fixUrl(v))?fixUrl(v):null;
    if(shown.length)left.append(h('div',{class:'ccards'},shown.map(([k,l,ic,d])=>{const u=link(k,info[k]);return h('div',{class:'ccard'},icon(ic),h('span',{class:'clab',text:l}),
      u?h('a',{class:'cval',href:u,target:k==='email'||k==='phone'?null:'_blank',rel:'noopener',text:info[k]}):h('span',{class:'cval',text:info[k]}),d?h('p',{text:d}):null,
      k==='address'&&u?h('a',{class:'cdir',href:u,target:'_blank',rel:'noopener',text:'Get directions →'}):null)})));
    else left.append(h('p',{class:'note',text:canEdit?'Add your email, phone and address so visitors can reach you directly.':'Use the form to send us a message.'}));
  };
  const editInfo=()=>{left.textContent='';left.append(h('h3',{text:'Edit contact details'}));const inp={};
    CFIELDS.forEach(([k,l])=>{const id='ci-'+k;inp[k]=h(k==='address'?'textarea':'input',{class:'field',id});inp[k].value=info[k]||'';left.append(h('label',{class:'lbl',for:id,text:l}),inp[k])});
    left.append(h('div',{style:'display:flex;gap:6px;margin-top:12px'},h('button',{class:'btn pri',text:'Save',onclick:async()=>{CFIELDS.forEach(([k])=>info[k]=inp[k].value.trim().slice(0,300));try{await SITE.save({...info});toast('Contact details saved.')}catch(e){toast(e.message)}drawInfo()}}),h('button',{class:'btn',text:'Cancel',onclick:drawInfo})))};
  drawInfo();
  const f={},err=h('p',{class:'note',style:'color:#d0341f'});const fld=(k,l,type,req,area)=>{const id='cf-'+k;f[k]=h(area?'textarea':'input',{class:'field',id,type:area?null:type,required:req,autocomplete:{name:'name',email:'email',phone:'tel'}[k]||null});return [h('label',{class:'lbl',for:id,text:l+(req?'':' (optional)')}),f[k]]};
  right.append(h('h3',{text:'Send a message'}),h('form',{onsubmit:async ev=>{ev.preventDefault();err.textContent='';
      const m={at:Date.now()};for(const k in f)m[k]=f[k].value.trim().slice(0,k==='message'?4000:200);
      if(!/^\S+@\S+\.\S+$/.test(m.email)){err.textContent='Enter a valid email address.';return}if(m.message.length<5){err.textContent='Write a short message first.';return}
      try{await SITE.send(m);right.textContent='';right.append(h('h3',{text:'Thank you!'}),h('p',{class:'note',text:'Your message has been sent. We’ll reply to '+m.email+' soon.'}))}catch(x){err.textContent=x.message||'Could not send your message.'}}},
    h('div',{class:'frow'},h('div',{},...fld('name','Name','text',true)),h('div',{},...fld('email','Email','email',true))),
    h('div',{class:'frow'},h('div',{},...fld('phone','Phone','tel',false)),h('div',{},...fld('subject','Subject','text',false))),
    ...fld('message','Message','',true,true),err,h('button',{class:'btn pri',type:'submit',style:'margin-top:12px',text:'Send message'})));
  if(canEdit){const box=h('div',{class:'pane',style:'margin-top:20px'},h('h3',{text:'Messages received'}),h('p',{class:'note',text:'Loading…'}));root.append(box);
    try{const list=await SITE.list();box.lastChild.remove();
      if(!list.length)box.append(h('p',{class:'note',text:'No messages yet.'}));
      else{box.append(h('button',{class:'btn sm',style:'margin:8px 0',text:'Download CSV',onclick:()=>{const q=v=>'"'+String(v||'').replace(/"/g,'""')+'"';saveFile('contact-messages.csv',['Date,Name,Email,Phone,Subject,Message',...list.map(m=>[new Date(m.at).toLocaleString(),m.name,m.email,m.phone,m.subject,m.message].map(q).join(','))].join('\n'))}}),
        h('div',{class:'scroll'},h('table',{},h('thead',{},h('tr',{},['Date','Name','Email','Phone','Subject','Message'].map(t=>h('th',{text:t})))),
          h('tbody',{},list.map(m=>h('tr',{},h('td',{style:'white-space:nowrap',text:new Date(m.at).toLocaleString()}),h('td',{text:m.name||''}),h('td',{text:m.email||''}),h('td',{text:m.phone||''}),h('td',{text:m.subject||''}),h('td',{style:'white-space:pre-wrap;min-width:16em',text:m.message||''})))))))}}
    catch(e){box.lastChild.textContent='Messages could not be loaded.'}}}


/* ================= features page ================= */
const FEATURES=[
  ['book','PDF → flipbook','Upload any PDF and it becomes a page-turning flipbook: A4, A5, portrait, landscape or custom sizes. Links inside the PDF keep working.','Upload a PDF','#upload'],
  ['dl','Flipbook → PDF','Download any flipbook as a PDF, from the library, the reader or a pasted flipbook link. Uses the original PDF when there is one.','Open PDF tools','#tools'],
  ['page','Page turn effects','Eight styles: magazine, book, album, notebook, one page, slider, cards and coverflow. Right-to-left reading too.','Open the editor','#first-edit'],
  ['phone','Responsive','Flipbooks resize for phones, tablets and desktops, with swipe, zoom and fullscreen.','Read a flipbook','#first-read'],
  ['palette','Customisation','Logo, background colour, gradient or image, control-bar styles, reader controls, opening overlay and a cover button.','Open the editor','#first-edit'],
  ['video','Videos, audio and pictures','Add videos, audio, images and GIFs anywhere on a page.','Add media','#first-edit'],
  ['url','Links and web embeds','Link to websites, to other pages, or to other flipbooks. Embed maps, calendars, forms and payment pages.','Add a link','#first-edit'],
  ['share','Share','One link per flipbook, WhatsApp, LinkedIn, Facebook, X, Telegram and email buttons, QR codes, embed codes and social previews.','Share a flipbook','#first-edit'],
  ['chart','Statistics','Visits, unique readers, pages per visit, reading time, clicked links and media, devices, countries and leads.','See statistics','#first-stats'],
  ['fire','Heat maps','Where readers tap on each page, how long they spend on it, when they read, and activity across all flipbooks.','Open analytics','#analytics'],
  ['lock','Privacy and security','Publish or unpublish, password logins, one-time email codes, and limits on which websites may embed a flipbook.','Privacy settings','#first-edit'],
  ['dl','Offline flipbook','Download a flipbook as a single HTML file that works without the internet.','Open the editor','#first-edit'],
  ['form','Lead capture','Ask readers for name, email and phone at a page you choose. Download leads as a CSV.','Set up a form','#first-edit'],
  ['shelf','Bookshelves','Group flipbooks on one shareable shelf page.','Open bookshelves','#shelves'],
  ['grid','PDF tools','Merge PDFs and split a PDF into page ranges.','Open PDF tools','#tools'],
  ['form','Contact us','A contact page with your details and a message form. Messages arrive in the studio.','Open contact page','#contact'],
  ['code','API access','Create and manage flipbooks from other apps with API keys (server version).','API keys','#settings']];
async function openFeatures(){await ready;show('vFeatures','features');const root=$('#vFeatures');root.textContent='';
  const first=(await S.books().catch(()=>[])).sort((a,b)=>(b.updated||0)-(a.updated||0))[0];
  const go=k=>{if(k==='#upload'){if(canEdit)$('#pdfIn').click();else toast('Sign in as an editor to upload.');return}
    if(k.startsWith('#first-')){if(!first){toast('Create a flipbook first: upload a PDF or make the sample.');location.hash='';return}
      location.href=k==='#first-read'?bookHref(first.id):(k==='#first-stats'?'#a-':'#e-')+first.id;return}location.hash=k.slice(1)};
  root.append(backBtn('Back to library'),h('h1',{text:'Features'}),h('p',{class:'note',text:'Everything Plinkmind Flipbook Studio can do. Each card takes you straight there.'}),
    h('div',{class:'feat'},FEATURES.filter(f=>API||f[4]!=='#settings').map(([ic,t,d,btn,k])=>h('div',{class:'fcard'},h('div',{class:'fhead'},icon(ic),h('h3',{text:t})),h('p',{text:d}),h('button',{class:'btn sm',text:btn,onclick:()=>go(k)})))))}

/* ================= statistics ================= */
async function openStats(id){
  show('vStats');const root=$('#vStats');root.textContent='';await ready;if(API&&!canEdit)return openLogin();
  if(!canEdit){root.append(h('p',{class:'empty',text:'Only editors can see statistics.'}));return}
  const books=await S.books().catch(()=>[]);const b=books.find(x=>x.id===id)||books[0];
  const sel=h('select',{class:'field',style:'max-width:320px','aria-label':'Flipbook'},books.map(x=>h('option',{value:x.id,text:x.title||'Untitled',selected:x.id===(b&&b.id)})));sel.onchange=()=>location.hash='a-'+sel.value;
  root.append(backBtn('Back to library'),h('div',{class:'libhead'},h('div',{},h('h1',{text:'Reader statistics'}),h('p',{class:'note',text:API?'Every reader who opens the link is counted. Your own visits while signed in are not.':'Visits are recorded when signed-in people open the reader link.'})),sel));
  if(!b){root.append(h('p',{class:'empty',text:'Create a flipbook first.'}));return}
  let rows=[],leads=[];
  if(API){try{const r=await api('GET','/api/books/'+b.id+'/stats');rows=r.rows;leads=r.leads}catch(e){toast(e.message)}}
  else if(db){try{rows=(await db.collection('visits').get()).docs.map(d=>((d.data().books||{})[b.id])).filter(Boolean)}catch(e){}
    try{(await db.collection('leads').get()).docs.forEach(d=>{const x=(d.data().items||{})[b.id];if(x)leads.push(x)})}catch(e){}}
  else leads=local.leads.filter(l=>l.book===b.id);
  const visits=rows.reduce((a,r)=>a+(r.n||0),0),pages={},clicks={},dev={},tz={},days={},ctry={};rows.forEach(r=>{if(r.country)ctry[r.country]=(ctry[r.country]||0)+(r.n||0)});
  const heat={},time={};rows.forEach(r=>{for(const p in r.heat||{})for(const c in r.heat[p]){const hp=heat[p]=heat[p]||{};hp[c]=(hp[c]||0)+r.heat[p][c]}for(const p in r.time||{})time[p]=(time[p]||0)+r.time[p]});
  rows.forEach(r=>{for(const k in r.pages||{})pages[k]=(pages[k]||0)+r.pages[k];for(const k in r.clicks||{})clicks[k]=(clicks[k]||0)+r.clicks[k];dev[r.dev||'Unknown']=(dev[r.dev||'Unknown']||0)+(r.n||0);tz[r.tz||'Unknown']=(tz[r.tz||'Unknown']||0)+(r.n||0);
    (r.v||[]).forEach(t=>{const d=new Date(t);const k=d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate();days[k]=(days[k]||0)+1})});
  const pv=Object.values(pages).reduce((a,c)=>a+c,0);
  root.append(h('div',{class:'kpis'},[['Visits',visits],['Unique readers',rows.length],['Pages per visit',visits?(pv/visits).toFixed(1):'0'],['Time per visit',fmtSec(visits?Object.values(time).reduce((a,c)=>a+c,0)/visits:0)],['Link and media clicks',Object.values(clicks).reduce((a,c)=>a+c,0)],['Leads',leads.length]].map(([l,v])=>h('div',{class:'kpi'},h('span',{class:'note',text:l}),h('b',{text:String(v)})))));
  const today=new Date();const dk=[];for(let i=13;i>=0;i--){const d=new Date(today.getFullYear(),today.getMonth(),today.getDate()-i);dk.push([d,days[d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate()]||0])}
  const mx=Math.max(1,...dk.map(x=>x[1]));
  const barsOf=(obj,label)=>{const e=Object.entries(obj).sort((a,c)=>c[1]-a[1]).slice(0,12),m=Math.max(1,...e.map(x=>x[1]));return e.length?h('div',{class:'bars'},e.map(([k,v])=>h('div',{class:'bar'},h('span',{text:label(k)}),h('i',{style:`width:${v/m*100}%`}),h('span',{text:String(v)})))):h('p',{class:'note',text:'No data yet.'})};
  const itemName=k=>{const it=b.items.find(x=>x.id===k);return it?`p.${it.p+1} ${desc(it)}`.slice(0,24):'Removed item'};
  root.append(h('div',{class:'two'},
    h('div',{class:'pane'},h('h3',{text:'Visits, last 14 days'}),h('div',{class:'cols'},dk.map(([d,v])=>h('div',{style:`height:${v/mx*100}%`,title:`${d.toDateString()}: ${v}`},v?h('span',{text:String(v)}):null))),h('div',{class:'dlab'},dk.map(([d],i)=>h('span',{text:i%2?'':d.getDate()+'/'+(d.getMonth()+1)})))),
    h('div',{class:'pane'},h('h3',{text:'Most-viewed pages'}),barsOf(pages,k=>'Page '+(+k+1))),
    h('div',{class:'pane'},h('h3',{text:'Clicked links and media'}),barsOf(clicks,itemName)),
    h('div',{class:'pane'},h('h3',{text:'Devices'}),barsOf(dev,k=>k),h('h3',{style:'margin-top:18px',text:'Reader time zones'}),barsOf(tz,k=>k.split('/').pop().replace(/_/g,' ')),Object.keys(ctry).length?[h('h3',{style:'margin-top:18px',text:'Countries'}),barsOf(ctry,k=>k)]:null)));
  root.append(heatPane(b,heat,time,visits));
  const lp=h('div',{class:'pane',style:'margin-top:18px'},h('div',{style:'display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap'},h('h3',{text:'Leads'}),
    h('button',{class:'btn',text:'Download CSV',disabled:!leads.length,onclick:()=>{const q=v=>'"'+String(v||'').replace(/"/g,'""')+'"';saveFile((b.title||'flipbook')+'-leads.csv',['Name,Email,Phone,Date',...leads.map(l=>[l.name,l.email,l.phone,new Date(l.at).toLocaleString()].map(q).join(','))].join('\n'))}})));
  if(!leads.length)lp.append(h('p',{class:'note',text:b.s.lead.on?'No leads yet.':'The lead form is off. Turn it on in the editor’s Lead form tab.'}));
  else lp.append(h('div',{class:'scroll'},h('table',{},h('thead',{},h('tr',{},['Name','Email','Phone','Source','Date'].map(t=>h('th',{text:t})))),h('tbody',{},leads.sort((a,c)=>c.at-a.at).map(l=>h('tr',{},h('td',{text:l.name||''}),h('td',{text:l.email||''}),h('td',{text:l.phone||''}),h('td',{text:l.source||'lead form'}),h('td',{text:new Date(l.at).toLocaleString()})))))));
  root.append(lp,h('p',{class:'note',style:'margin-top:16px',text:API?'Countries appear when the server sits behind Cloudflare or another proxy that adds a country header.':'Locations are shown by the reader’s time zone. Exact city-level locations need your own server.'}));
}

/* ================= bookshelves ================= */
async function openShelves(){show('vShelves','shelves');const root=$('#vShelves');root.textContent='';await ready;if(API&&!canEdit)return openLogin();
  const [shelves,books]=await Promise.all([S.shelves().catch(()=>[]),S.books().catch(()=>[])]);
  root.append(backBtn('Back to library'),h('div',{class:'libhead'},h('div',{},h('h1',{text:'Bookshelves'}),h('p',{class:'note',text:'Group flipbooks onto one shareable shelf page.'})),
    canEdit?h('button',{class:'btn pri',text:'New bookshelf',onclick:async()=>{const s={id:newId(),title:'New bookshelf',books:[],bg:'#2b2f3a'};await S.saveShelf(s);openShelves()}}):null));
  if(!shelves.length)root.append(h('p',{class:'empty',text:'No bookshelves yet.'}));
  const g=h('div',{class:'two'});root.append(g);
  shelves.forEach(sh=>{const t=h('input',{class:'field',value:sh.title||'','aria-label':'Shelf title'});t.onchange=()=>{sh.title=t.value;S.saveShelf(sh)};
    const c=h('input',{type:'color',value:sh.bg||'#2b2f3a','aria-label':'Shelf background'});c.onchange=()=>{sh.bg=c.value;S.saveShelf(sh)};
    g.append(h('div',{class:'pane'},canEdit?t:h('h3',{text:sh.title}),canEdit?h('div',{class:'tg'},h('span',{text:'Background'}),c):null,
      h('label',{class:'lbl',text:'Flipbooks on this shelf'}),books.map(b=>{const k=h('input',{type:'checkbox',checked:(sh.books||[]).includes(b.id),disabled:!canEdit});
        k.onchange=()=>{sh.books=k.checked?[...(sh.books||[]),b.id]:sh.books.filter(x=>x!==b.id);S.saveShelf(sh)};return h('label',{class:'chk'},k,h('span',{text:b.title||'Untitled'}))}),
      h('div',{style:'display:flex;gap:6px;flex-wrap:wrap;margin-top:10px'},h('a',{class:'btn pri',href:shelfHref(sh.id),text:'Open shelf'}),h('button',{class:'btn',text:'Copy link',onclick:()=>copy(shelfLink(sh.id))}),
        canEdit?h('button',{class:'btn danger',text:'Delete',onclick:async()=>{if(await ask('Delete this bookshelf? The flipbooks stay.','Delete')){await S.delShelf(sh);openShelves()}}}):null)))})}
async function openShelf(id){show('vShelf');const root=$('#vShelf');root.textContent='';await ready;const sh=await S.shelfView(id).catch(()=>null);
  if(!sh){root.append(h('div',{class:'rmsg',style:'margin-top:20vh'},h('h2',{text:'Bookshelf not found'})));return}
  const books=sh.books;document.title=(sh.title||'Bookshelf')+' · Plinkmind';
  const v=h('div',{class:'shelfv',style:`background:${/^#[0-9a-f]{6}$/i.test(sh.bg||'')?sh.bg:'#2b2f3a'};color:#fff`},h('h1',{text:sh.title||'Bookshelf'}),canEdit?h('div',{style:'margin-top:10px'},h('a',{class:'vhome',href:homeHref},icon('prev'),h('span',{text:'Home'}))):null);lastShelf=id;
  for(let i=0;i<Math.max(1,books.length);i+=5)v.append(h('div',{class:'shelfrow'},books.slice(i,i+5).map(b=>h('a',{href:bookHref(b.id)},b.cover?h('img',{src:src(b.cover),alt:b.title||''}):h('div',{style:'aspect-ratio:3/4;background:#fff;color:#16171b;display:grid;place-items:center;padding:10px;text-align:center;font-size:13px',text:b.title||'Flipbook'}),h('small',{text:b.title||''})))));
  root.append(v)}

/* ================= PDF tools ================= */
let mergeFiles=[],splitFile=null;
function openTools(){show('vTools','tools')}
function drawMerge(){const l=$('#mergeList');l.textContent='';mergeFiles.forEach((f,i)=>l.append(h('div',{},h('span',{text:(i+1)+'. '+f.name}),
  h('button',{class:'btn sm',text:'↑','aria-label':'Move up',disabled:!i,onclick:()=>{[mergeFiles[i-1],mergeFiles[i]]=[mergeFiles[i],mergeFiles[i-1]];drawMerge()}}),
  h('button',{class:'btn sm',text:'Remove',onclick:()=>{mergeFiles.splice(i,1);drawMerge()}}))));$('#mergeGo').disabled=mergeFiles.length<2}
$('#l2pGo').onclick=()=>linkToPdf($('#l2pIn').value);$('#l2pIn').onkeydown=e=>{if(e.key==='Enter')linkToPdf($('#l2pIn').value)};
if(API)$('#toolsHome').href='/';
$('#mergeIn').onchange=e=>{mergeFiles.push(...e.target.files);e.target.value='';drawMerge()};
$('#mergeGo').onclick=async()=>{try{prog('Merging PDFs',.2);await loadScript(LIB.pdflib);const out=await PDFLib.PDFDocument.create();
  for(let i=0;i<mergeFiles.length;i++){prog('Merging '+mergeFiles[i].name,i/mergeFiles.length);const d=await PDFLib.PDFDocument.load(await mergeFiles[i].arrayBuffer(),{ignoreEncryption:true});(await out.copyPages(d,d.getPageIndices())).forEach(p=>out.addPage(p))}
  const bytes=await out.save();progDone();await saveFile('merged.pdf',new Blob([bytes],{type:'application/pdf'}))}catch(e){progDone();toast('Could not merge those files.')}};
$('#splitIn').onchange=async e=>{splitFile=e.target.files[0];e.target.value='';if(!splitFile)return;try{await loadScript(LIB.pdflib);const d=await PDFLib.PDFDocument.load(await splitFile.arrayBuffer(),{ignoreEncryption:true});
  splitFile.n=d.getPageCount();$('#splitInfo').textContent=`${splitFile.name}: ${splitFile.n} pages`;$('#splitGo').disabled=false}catch(err){$('#splitInfo').textContent='That file could not be read.'}};
$('#splitGo').onclick=async()=>{const n=splitFile.n,rs=$('#splitRanges').value.split(',').map(x=>x.trim()).filter(Boolean).map(r=>{const [a,b]=r.split('-').map(Number);return [a,b||a]});
  if(!rs.length||rs.some(([a,b])=>!(a>=1&&b>=a&&b<=n))){toast('Use ranges between 1 and '+n+', like 1-3, 4.');return}
  try{prog('Splitting',.2);await loadScript(LIB.zip);const src0=await PDFLib.PDFDocument.load(await splitFile.arrayBuffer(),{ignoreEncryption:true}),zip=new JSZip();
    for(const [a,b] of rs){const d=await PDFLib.PDFDocument.create();(await d.copyPages(src0,Array.from({length:b-a+1},(_,k)=>a-1+k))).forEach(p=>d.addPage(p));zip.file(`pages-${a}${b>a?'-'+b:''}.pdf`,await d.save())}
    const blob=await zip.generateAsync({type:'blob'});progDone();await saveFile(splitFile.name.replace(/\.pdf$/i,'')+'-split.zip',blob)}catch(e){progDone();toast('Could not split that file.')}};

if($('#signOut'))$('#signOut').onclick=async()=>{try{await api('POST','/api/auth/logout',{})}catch(e){}location.href='/'};
route();
}
