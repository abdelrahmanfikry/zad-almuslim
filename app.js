/* زاد المسلم — الإصدار ١٠ */
const $ = s => document.querySelector(s);
const ar = n => Number(n).toLocaleString('ar-EG');
const daysAr = n => n === 1 ? 'يوم واحد' : n === 2 ? 'يومين' : (n >= 3 && n <= 10) ? `${ar(n)} أيام` : `${ar(n)} يومًا`;
const arD = str => String(str).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store = {
  get(k, d){ try{ const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); }catch(e){ return d; } },
  set(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} }
};
const API_Q = 'https://api.alquran.cloud/v1';
const HAS_CACHE = 'caches' in window && window.isSecureContext;
let TAFSIR_ED = store.get('zad-tafsired', 'ar.muyassar'), TAFSIR_NAME = store.get('zad-tafsirname', 'التفسير الميسر');
let TAJ = store.get('zad-taj', false);
let MARK = store.get('zad-mark', null);
const noBom = t => String(t == null ? '' : t).replace(/\uFEFF/g, '');
const textUrl = n => `${API_Q}/surah/${n}/editions/quran-uthmani,${TAFSIR_ED}${TAJ ? ',quran-tajweed' : ''}`;
function tajHtml(raw, strip){
  let r = esc(raw || '');
  if(strip){ const parts = r.split(' '); if(parts.length > 4 && norm(parts[0].replace(/\[[a-z](?::\d+)?\[|\]/g,'')).includes('بسم')) r = parts.slice(4).join(' '); }
  return r.replace(/\[([a-z])(?::\d+)?\[([^\]]*)\]/g, (m, c, t) => `<span class="tj-${c}">${t}</span>`).replace(/[\[\]]/g, '');
}
const aEl = (n, s) => document.getElementById(`a${s || current}_${n}`);
// نص القرآن لا يتغيّر: نقرأه من المحفوظ أولًا فيفتح فورًا وبدون نت. وباقي البيانات من الشبكة أولًا
const FIXED_TEXT = /\/v1\/(surah\/\d+\/(editions\/|quran-)|page\/\d+\/quran-|ayah\/[\d:]+\/quran-)/;
async function fetchJSON(url){
  if(HAS_CACHE && FIXED_TEXT.test(url)){ try{ const m = await (await caches.open('zad-data')).match(url); if(m) return await m.json(); }catch(e){} }
  try{
    const r = await fetch(url, typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? {signal: AbortSignal.timeout(20000)} : undefined); if(!r.ok) throw new Error('HTTP ' + r.status);
    if(HAS_CACHE){ const cp = r.clone(); caches.open('zad-data').then(c => c.put(url, cp)).catch(()=>{}); }
    return await r.json();
  }catch(e){
    if(HAS_CACHE){ const m = await (await caches.open('zad-data')).match(url).catch(() => null); if(m) return m.json(); }
    throw e;
  }
}
$('#yr').textContent = arD(new Date().getFullYear());
try{ $('#hijri').textContent = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(new Date()); }catch(e){}

/* ---------- البحث العربي: توحيد الحروف وإزالة التشكيل ---------- */
const TASHKEEL = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
const norm = s => String(s).replace(TASHKEEL,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/ؤ/g,'و').replace(/ئ/g,'ي').toLowerCase();
const tokens = q => norm(q).split(/\s+/).filter(t => t.length > 0);
const CLS = {'ا':'[اأإآٱ]','ي':'[يىئ]','ه':'[هة]','و':'[وؤ]'};
function hlRegex(q){
  const ts = tokens(q); if(!ts.length) return null;
  const parts = ts.map(t => [...t].map(ch => (CLS[ch] || ch.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')) + '[\\u0610-\\u061A\\u064B-\\u065F\\u0670\\u06D6-\\u06ED\\u0640]*').join(''));
  return new RegExp('(' + parts.join('|') + ')','gi');
}
function hl(text, q){ const s = esc(text), re = hlRegex(q); return re ? s.replace(re,'<mark>$1</mark>') : s; }
const matches = (hay, ts) => { const h = norm(hay); return ts.every(t => h.includes(t)); };
function flash(el){ if(!el) return; el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }

/* ---------- القرآن ---------- */
let SURAHS = [], current = 0, CUR_AYAHS = [];
// تُفصل البسملة عن أول آية للعرض. في التين والقدر تأتي «بِّسۡمِ» بشدّة، لذلك نقارن بلا تشكيل
const stripBism = t => { const m = /^\s*(\S+)\s+(\S+)\s+\S+\s+\S+\s*/.exec(t); return m && norm(m[1]) === 'بسم' && norm(m[2]) === 'الله' ? t.slice(m[0].length) : t; };
const cleanName = s => s.replace('سُورَةُ ','').trim();
async function loadSurahs(){
  try{
    const j = await fetchJSON(API_Q + '/surah');
    SURAHS = j.data; renderSurahs('');
    setTimeout(() => { if(typeof drawMarks === 'function') drawMarks(); if(typeof routeHash === 'function') routeHash(); }, 0);
    SURAHS.forEach(s => INDEX.push({type:'surah', title:'سورة ' + cleanName(s.name), body:`${s.englishName} ${s.revelationType==='Meccan'?'مكية':'مدنية'} ${s.numberOfAyahs} آية`, go:() => openSurah(s.number)}));
  }catch(e){ $('#surahs').innerHTML = '<p class="err">تعذر تحميل فهرس السور. تأكد من اتصالك بالإنترنت ثم أعد تحميل الصفحة.</p>'; }
}
function renderSurahs(q){
  q = q.trim(); const nq = norm(q);
  const list = SURAHS.filter(s => !q || norm(s.name).includes(nq) || s.englishName.toLowerCase().includes(nq) || String(s.number) === q || arD(s.number) === q);
  $('#surahs').innerHTML = list.length ? list.map(s => `
    <button data-n="${s.number}"><span class="no"><span>${ar(s.number)}</span></span>
    <span><span class="nm">${esc(cleanName(s.name))}</span><br><span class="mt">${s.revelationType==='Meccan'?'مكية':'مدنية'} — ${ar(s.numberOfAyahs)} آية</span></span></button>`).join('')
    : `<p class="muted">لا توجد سورة بهذا الاسم. اضغط «ابحث في الآيات» للبحث عن «${esc(q)}» داخل القرآن.</p>`;
}
$('#surahFilter').addEventListener('input', e => renderSurahs(e.target.value));
$('#surahFilter').addEventListener('keydown', e => { if(e.key === 'Enter'){ e.preventDefault(); ayahSearch(e.target.value, $('#aresults')); } });
$('#surahs').addEventListener('click', e => { const b = e.target.closest('button[data-n]'); if(b) openSurah(+b.dataset.n); });
$('#ayahBtn').onclick = () => ayahSearch($('#surahFilter').value, $('#aresults'));

async function ayahSearch(q, box){
  q = q.trim().replace(TASHKEEL,'');
  box.classList.add('open');
  if(q.length < 2){ box.innerHTML = '<p class="muted" style="padding:.5rem">اكتب كلمة من الآية (حرفين على الأقل) ثم ابحث.</p>'; return; }
  box.innerHTML = '<p class="muted" style="padding:.5rem">جارٍ البحث في آيات القرآن…</p>';
  const tryQ = async term => {
    const r = await fetch(`${API_Q}/search/${encodeURIComponent(term)}/all/quran-simple-clean`);
    const j = await r.json();
    return (j.code === 200 && j.data && j.data.matches) ? j.data : null;
  };
  try{
    let d = await tryQ(q);
    if(!d && norm(q) !== q) d = await tryQ(norm(q));
    if(!d){ box.innerHTML = `<p class="muted" style="padding:.5rem">لم نجد آية فيها «${esc(q)}». جرّب كلمة أقصر أو بإملاء آخر (مثل: الرحمن، الصبر، الجنة).</p>`; return; }
    const ms = d.matches.slice(0, 60);
    box.innerHTML = `<div class="bar"><span>${ar(d.count)} نتيجة${d.count > 60 ? ' — يظهر أول ٦٠' : ''}</span><button class="btn" data-close>إغلاق النتائج</button></div>` +
      ms.map(m => `<button class="ahit" data-s="${m.surah.number}" data-a="${m.numberInSurah}"><span class="at">${hl(m.text, q)}</span><span class="as">${esc(cleanName(m.surah.name))} — الآية ${ar(m.numberInSurah)}</span></button>`).join('');
  }catch(e){
    const loc = await searchSaved(q);
    if(!loc){ box.innerHTML = '<p class="err" style="padding:.5rem">البحث في الآيات يحتاج الإنترنت، أو احفظ نص القرآن كاملًا من «القرآن بدون إنترنت» فيعمل البحث بدونه.</p>'; return; }
    box.innerHTML = `<div class="bar"><span>${ar(loc.length)} نتيجة من النص المحفوظ على جهازك${loc.length > 60 ? ' — يظهر أول ٦٠' : ''}</span><button class="btn" data-close>إغلاق النتائج</button></div>` +
      (loc.slice(0, 60).map(m => `<button class="ahit" data-s="${m.s}" data-a="${m.n}"><span class="at">${esc(m.t)}</span><span class="as">${esc(sName(m.s) || 'سورة ' + ar(m.s))} — الآية ${ar(m.n)}</span></button>`).join('') || `<p class="muted" style="padding:.5rem">لم نجد «${esc(q)}» في النص المحفوظ. الرسم العثماني يكتب بعض الكلمات بشكل مختلف، فجرّب كلمة أخرى.</p>`);
  }
}
$('#aresults').addEventListener('click', e => {
  if(e.target.closest('[data-close]')){ $('#aresults').classList.remove('open'); return; }
  const b = e.target.closest('.ahit'); if(b) openSurah(+b.dataset.s, +b.dataset.a);
});

/* القراء */
const FEATURED = ['العفاسي','عبد الباسط','الحصري','المنشاوي','السديس','الشريم','المعيقلي','الدوسري','القطامي','العجمي','محمد أيوب','الطبلاوي','البنا','الأخضر','فارس عباد','سعد الغامدي','الشاطري','إدريس أبكر','هزاع البلوشي','علي جابر','الحذيفي','عبدالله بصفر','الجهني','بندر بليلة'];
const FALLBACK = [['مشاري العفاسي','https://server8.mp3quran.net/afs/'],['عبد الباسط عبد الصمد','https://server7.mp3quran.net/basit/'],['محمود خليل الحصري','https://server13.mp3quran.net/husr/'],['محمد صديق المنشاوي','https://server10.mp3quran.net/minsh/'],['عبد الرحمن السديس','https://server11.mp3quran.net/sds/'],['سعود الشريم','https://server7.mp3quran.net/shur/'],['ماهر المعيقلي','https://server12.mp3quran.net/maher/'],['ياسر الدوسري','https://server11.mp3quran.net/yasser/'],['ناصر القطامي','https://server6.mp3quran.net/qtm/'],['أحمد العجمي','https://server10.mp3quran.net/ajm/'],['محمد أيوب','https://server8.mp3quran.net/ayyub/'],['إبراهيم الأخضر','https://server6.mp3quran.net/akdr/']];
let RECITERS = [];
const pad3 = n => String(n).padStart(3,'0');
// قراء غير موجودين في mp3quran — تسجيلاتهم من أرشيف الإنترنت
const ALL114 = Array.from({length:114}, (_, i) => i + 1);
const EXTRA_RECITERS = [
  {name:'الشحات محمد أنور', label:'الشحات محمد أنور', extra:true, server:'https://archive.org/download/alshahhat_-____--mohammad---anwar---32kb---mp3----quran/', surahs:ALL114},
  {name:'حجاج الهنداوي', label:'حجاج الهنداوي', extra:true, server:'https://archive.org/download/Hajjajal-Hindawi/', surahs:ALL114},
  {name:'محمد عبد الوهاب الطنطاوي', label:'محمد عبد الوهاب الطنطاوي', extra:true, server:'https://archive.org/download/Mohamed-Altantawy/', surahs:ALL114},
  {name:'بندر بليلة', label:'بندر بليلة', extra:true, server:'https://archive.org/download/alfirdwsiy14378000000000000000000000000078078070707000002_201707/', surahs:ALL114},
  {name:'ممدوح عامر', label:'ممدوح عامر (٦١ سورة)', extra:true, server:'https://archive.org/download/007_20221130_202211/', surahs:[7,12,13,14,15,16,17,18,19,20,21,22,23,24,25,27,33,36,40,50,53,55,56,60,61,62,66,81,82,83,84,85,86,87,88,89,90,91,92,93,94,95,96,97,98,99,100,101,102,103,104,105,106,107,108,109,110,111,112,113,114]},
  {name:'سيد سعيد', label:'سيد سعيد (٣٨ سورة)', extra:true, server:'https://archive.org/download/019_20221105/', surahs:[1,2,3,4,5,6,12,14,17,18,19,20,23,25,30,32,33,35,36,39,49,50,55,59,66,69,73,85,86,87,89,90,91,92,93,97,99,108]},
  {name:'السيد متولي عبد العال', label:'السيد متولي عبد العال (٣٦ سورة)', extra:true, server:'https://archive.org/download/Sayyid-Mutauli/', surahs:[1,2,3,4,5,8,12,16,17,19,20,22,27,29,33,35,36,39,50,51,53,54,55,59,66,67,75,76,82,86,90,94,106,110,113,114]},
  {name:'كامل يوسف البهتيمي', label:'كامل يوسف البهتيمي (٢٦ سورة)', extra:true, server:'https://archive.org/download/kamel-yousef-al-bahtimi/', surahs:[2,3,6,7,9,13,14,16,17,18,19,21,22,26,28,42,48,57,59,61,68,70,78,86,90,91]},
  {name:'عبد العزيز علي فرج', label:'عبد العزيز علي فرج (٢٢ سورة)', extra:true, server:'https://archive.org/download/abdulaziz-ali-faraj/', surahs:[2,15,17,18,19,22,23,25,39,53,54,57,72,73,75,82,90,93,94,100,101,103]},
  {name:'محمد الليثي', label:'محمد الليثي (٥ سورة)', extra:true, server:'https://archive.org/download/4577524572457425724574572gmail_125/', surahs:[75,81,86,87,93]}
];
async function loadReciters(){
  try{
    const j = await fetchJSON('https://mp3quran.net/api/v3/reciters?language=ar');
    j.reciters.forEach(r => r.moshaf.forEach(m => RECITERS.push({name:r.name.trim(), label: r.moshaf.length > 1 ? `${r.name.trim()} — ${m.name}` : r.name.trim(), server:m.server, list:new Set(String(m.surah_list).split(',').map(Number)), total:m.surah_total})));
    if(!RECITERS.length) throw 0;
  }catch(e){
    RECITERS = FALLBACK.map(([n,s]) => ({name:n, label:n, server:s, list:null, total:114}));
  }
  EXTRA_RECITERS.forEach(x => { if(!RECITERS.some(r => r.name === x.name)) RECITERS.push({...x, list:new Set(x.surahs), total:x.surahs.length}); });
  RECITERS.forEach((r,i) => r.i = i);
  const feat = RECITERS.filter(r => r.extra || FEATURED.some(f => r.name.includes(f)) && r.total >= 114);
  const fi = r => { const i = FEATURED.findIndex(f => r.name.includes(f)); return i < 0 ? 999 : i; };
  feat.sort((a,b) => fi(a) - fi(b));
  const rest = RECITERS.filter(r => !feat.includes(r)).sort((a,b) => a.label.localeCompare(b.label,'ar'));
  const opt = r => `<option value="${r.i}">${esc(r.label)}</option>`;
  $('#reciter').innerHTML = `<optgroup label="مشاهير القراء">${feat.map(opt).join('')}</optgroup>` + (rest.length ? `<optgroup label="كل القراء (${ar(RECITERS.length)})">${rest.map(opt).join('')}</optgroup>` : '');
  const saved = store.get('zad-reciter', null);
  const pick = RECITERS.find(r => r.label === saved) || feat[0] || RECITERS[0];
  $('#reciter').value = pick.i;
}
const curReciter = () => RECITERS[+$('#reciter').value] || RECITERS[0];
let playMode = store.get('zad-mode','surah'), ayahIdx = -1;
const AYAH_URLS = {};
const surahUrl = () => { const r = curReciter(); return r && current ? r.server + pad3(current) + '.mp3' : ''; };
async function ayahUrls(n){
  const ed = $('#ayahReciter').value || 'ar.alafasy', k = ed + ':' + n;
  if(AYAH_URLS[k]) return AYAH_URLS[k];
  const j = await fetchJSON(`${API_Q}/surah/${n}/${ed}`);
  return AYAH_URLS[k] = j.data.ayahs.map(a => a.audio);
}
let lastBlob = null;
async function offlineSrc(url){
  if(!HAS_CACHE) return url;
  try{
    const m = await (await caches.open('zad-audio')).match(url);
    if(m && m.type !== 'opaque'){ if(lastBlob) URL.revokeObjectURL(lastBlob); lastBlob = URL.createObjectURL(await m.blob()); return lastBlob; }
  }catch(e){}
  return url;
}
function syncModeUI(){
  document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === playMode));
  const ay = playMode === 'ayah';
  $('#reciter').hidden = ay; $('#ayahReciter').hidden = !ay;
  $('#dlAudio').hidden = ay; $('#saveOff').hidden = ay;
}
async function setAudio(play, fromAyah){
  const au = $('#rAudio'); syncModeUI();
  if(!current) return;
  document.querySelectorAll('.mushaf .aya.playing').forEach(e => e.classList.remove('playing'));
  if(playMode === 'ayah'){
    try{
      const urls = await ayahUrls(current);
      ayahIdx = Math.min(urls.length - 1, Math.max(0, (fromAyah || 1) - 1));
      au.src = urls[ayahIdx]; au.dataset.s = current;
      $('#aHint').textContent = 'تلاوة آية آية مع تظليل الآية المقروءة. للتنزيل والحفظ بدون نت اختر «السورة كاملة».';
      if(play) au.play().catch(()=>{});
    }catch(e){ $('#aHint').textContent = 'تعذر تحميل تلاوة الآيات الآن. تأكد من الاتصال أو اختر «السورة كاملة».'; }
    return;
  }
  ayahIdx = -1;
  const r = curReciter(); if(!r) return;
  if(r.list && !r.list.has(current)){
    au.removeAttribute('src'); au.load();
    $('#aHint').textContent = `القارئ ${r.name} لم يسجّل هذه السورة. اختر قارئًا آخر.`; return;
  }
  const url = surahUrl();
  $('#aHint').textContent = `التلاوة بصوت ${r.name}` + (savedList().some(x => x.url === url) ? ' — محفوظة للاستماع بدون نت' : '');
  au.src = await offlineSrc(url); au.dataset.s = current;
  if(play) au.play().catch(()=>{});
}
function markPlaying(i){
  const a = CUR_AYAHS[i]; if(!a) return;
  document.querySelectorAll('.mushaf .aya.playing').forEach(e => e.classList.remove('playing'));
  const go = () => {
    const el = aEl(a.n); if(!el) return;
    el.classList.add('playing');
    const r = el.getBoundingClientRect();
    if(r.top < 110 || r.bottom > innerHeight - 90) el.scrollIntoView({block:'center'});
  };
  if(typeof VIEW !== 'undefined' && VIEW === 'page' && !aEl(a.n)) openPage(a.page).then(go); else go();
  setLast(a.n, a.s, a.page); saveListen();
}
document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { playMode = b.dataset.mode; store.set('zad-mode', playMode); const playing = !$('#rAudio').paused; $('#rAudio').pause(); setAudio(playing); });
$('#reciter').onchange = () => { const r = curReciter(); store.set('zad-reciter', r.label); setAudio(!$('#rAudio').paused); };
$('#rAudio').addEventListener('error', () => { if($('#rAudio').getAttribute('src')) $('#aHint').textContent = 'تعذر تشغيل التلاوة لهذا القارئ الآن. جرّب قارئًا آخر أو تأكد من الاتصال.'; });
let preA = null;
$('#rAudio').addEventListener('playing', () => {
  if(playMode !== 'ayah' || ayahIdx < 0) return;
  markPlaying(ayahIdx);
  const k = ($('#ayahReciter').value || 'ar.alafasy') + ':' + current, nxt = AYAH_URLS[k] && AYAH_URLS[k][ayahIdx + 1];
  if(nxt && !(typeof HIFZ !== 'undefined' && HIFZ.active)){ preA = preA || new Audio(); if(preA.src !== nxt){ preA.preload = 'auto'; preA.src = nxt; } }
});
$('#rAudio').addEventListener('ended', async () => {
  if(playMode === 'ayah'){
    if(typeof HIFZ !== 'undefined' && HIFZ.active){ hifzNext(); return; }
    if(typeof sleepHit === 'function' && sleepHit('ayah')) return;
    try{
      const urls = await ayahUrls(current);
      if(ayahIdx < urls.length - 1){ ayahIdx++; $('#rAudio').src = urls[ayahIdx]; $('#rAudio').play().catch(()=>{}); return; }
    }catch(e){}
    document.querySelectorAll('.mushaf .aya.playing').forEach(e => e.classList.remove('playing'));
  }
  if(typeof sleepHit === 'function' && sleepHit('surah')) return;
  if($('#autoNext').checked && current < 114) openSurah(current + 1, 0, true);
});
$('#autoNext').checked = store.get('zad-autonext', false);
$('#autoNext').onchange = e => store.set('zad-autonext', e.target.checked);

let TAFSIR = store.get('zad-tafsir', false);
/* النص المحفوظ على الجهاز: أي نسخة محفوظة من السورة تكفي، حتى لو تغيّر التفسير بعد الحفظ */
async function savedSurah(n){
  if(!HAS_CACHE) return null;
  try{
    const c = await caches.open('zad-data'), pre = `${API_Q}/surah/${n}/editions/quran-uthmani,`, k = (await c.keys()).find(r => r.url.startsWith(pre));
    return k ? await (await c.match(k)).json() : null;
  }catch(e){ return null; }
}
let SAVED_AYAHS = null;
async function savedAyahs(){
  if(SAVED_AYAHS) return SAVED_AYAHS;
  if(!HAS_CACHE) return null;
  try{
    const c = await caches.open('zad-data'), keys = await c.keys(), out = [];
    for(let n = 1; n <= 114; n++){
      const k = keys.find(r => r.url.startsWith(`${API_Q}/surah/${n}/editions/quran-uthmani,`)); if(!k) return null;
      const d = (await (await c.match(k)).json()).data[0];
      d.ayahs.forEach((a, i) => out.push({s:n, n:a.numberInSurah, page:a.page, juz:a.juz, sname:cleanName(d.name), t: i === 0 && n !== 1 && n !== 9 ? stripBism(noBom(a.text)) : noBom(a.text), tj:''}));
    }
    return SAVED_AYAHS = out;
  }catch(e){ return null; }
}
async function searchSaved(q){
  const L = await savedAyahs(); if(!L) return null;
  // الرسم العثماني: ألف خنجرية بدل الألف، و«وٰ» بدل «ا»
  const alt = t => norm(String(t).replace(/وٰ/g, 'ا').replace(/ـ?ٰ/g, 'ا')), ts = tokens(q);
  return L.filter(a => { const x = norm(a.t), y = alt(a.t); return ts.every(w => x.includes(w) || y.includes(w)); });
}
async function loadSurahData(n){
  let j;
  try{ j = await fetchJSON(textUrl(n)); }
  catch(e){ j = await savedSurah(n); if(!j) throw e; toast('أنت غير متصل: يظهر النص المحفوظ على جهازك'); }
  const want = SURAHS[n-1] && SURAHS[n-1].numberOfAyahs;
  if(want && j.data[0].ayahs.length !== want) throw new Error('عدد الآيات ناقص');   // لا نعرض سورة ناقصة أبدًا
  const U = j.data[0], T = j.data[1];
  const G = j.data[2];
  return U.ayahs.map((a,i) => ({s:n, n:a.numberInSurah, page:a.page, juz:a.juz, t:(i === 0 && n !== 1 && n !== 9) ? stripBism(noBom(a.text)) : noBom(a.text), f: T && T.ayahs[i] ? T.ayahs[i].text : '', tj: G && G.ayahs[i] ? tajHtml(G.ayahs[i].text, i === 0 && n !== 1 && n !== 9) : ''}));
}
function setReaderHead(n){
  const s = SURAHS[n-1];
  $('#rTitle').textContent = s ? s.name : 'سورة رقم ' + ar(n);
  $('#rMeta').textContent = s ? `${s.revelationType==='Meccan'?'مكية':'مدنية'} — ${ar(s.numberOfAyahs)} آية — ترتيبها ${ar(n)}` : '';
}
async function openSurah(n, ayah, autoplay){
  if(typeof hifzStop === 'function' && HIFZ.active) hifzStop('');
  current = n; ayahIdx = -1; CUR_AYAHS = [];
  $('#reader').classList.add('open');
  setReaderHead(n);
  $('#rText').innerHTML = '<p class="muted">جارٍ التحميل…</p>';
  $('#rAudio').pause();
  if(!ayah) $('#reader').scrollIntoView({block:'start'});
  try{
    const got = await loadSurahData(n); if(current !== n) return;
    CUR_AYAHS = got;
    if(typeof VIEW !== 'undefined' && VIEW === 'page'){
      const a = CUR_AYAHS[(ayah || 1) - 1] || CUR_AYAHS[0];
      await openPage(a.page, ayah ? {s:n, n:ayah} : null);
    } else {
      renderMushaf();
      if(ayah){ const el = aEl(ayah); if(el){ el.scrollIntoView({block:'start'}); flash(el); } }
    }
  }catch(e){ if(current !== n) return; $('#rText').innerHTML = '<p class="err">تعذر تحميل السورة. تأكد من الاتصال، أو احفظ نص القرآن مسبقًا ليعمل بدون نت.</p>'; }
  await setAudio(autoplay, playMode === 'ayah' ? ayah : 0);
  if(typeof scheduleRead === 'function') scheduleRead();
}
function ayahSpan(a){
  const bm = (MARK && MARK.s === a.s && MARK.a === a.n) ? ' bm' : '';
  return `<span class="aya${bm}" id="a${a.s}_${a.n}" data-s="${a.s}" data-n="${a.n}">${(TAJ && a.tj) ? a.tj : esc(a.t)} <span class="ayno">﴿${ar(a.n)}﴾</span></span>`;
}
function renderMushaf(){
  const bism = (current !== 1 && current !== 9) ? '<span class="bism">بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ</span>' : '';
  ['#pnav','#pnav2'].forEach(x => { const el = $(x); if(el) el.hidden = true; });
  $('#rText').classList.toggle('withtafsir', TAFSIR);
  $('#rText').innerHTML = bism + (TAFSIR
    ? CUR_AYAHS.map(a => `<div class="ayblock">${ayahSpan(a)}<p class="tafsir"><b>${esc(TAFSIR_NAME)}:</b> ${esc(a.f)}</p></div>`).join('')
    : CUR_AYAHS.map(ayahSpan).join(' '));
  if(playMode === 'ayah' && ayahIdx >= 0){ const a = CUR_AYAHS[ayahIdx]; const el = a && aEl(a.n); if(el && !$('#rAudio').paused) el.classList.add('playing'); }
}
$('#rClose').onclick = () => { $('#reader').classList.remove('open'); $('#rAudio').pause(); };
$('#rPrev').onclick = () => current > 1 && openSurah(current-1);
$('#rNext').onclick = () => current < 114 && openSurah(current+1);

/* التنزيل */
function saveBlob(blob, name){
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
$('#dlAudio').onclick = async () => {
  const r = curReciter(), s = SURAHS[current-1]; if(!r || !s) return;
  if(r.list && !r.list.has(current)){ $('#aHint').textContent = 'هذه السورة غير متاحة لهذا القارئ. اختر قارئًا آخر.'; return; }
  const url = r.server + pad3(current) + '.mp3', name = `${pad3(current)} - سورة ${cleanName(s.name).replace(TASHKEEL,'')} - ${r.name}.mp3`;
  const btn = $('#dlAudio'), lbl = btn.querySelector('span'); btn.disabled = true; lbl.textContent = 'جارٍ التنزيل…';
  try{
    const res = await fetch(url); if(!res.ok) throw 0;
    saveBlob(await res.blob(), name);
    $('#aHint').textContent = 'اكتمل التنزيل — ستجد الملف في مجلد التنزيلات.';
  }catch(e){
    window.open(url, '_blank', 'noopener');
    $('#aHint').textContent = 'فُتحت التلاوة في صفحة جديدة؛ اضغط زر النقاط الثلاث أو «تنزيل» فيها لحفظ الملف.';
  }
  btn.disabled = false; lbl.textContent = 'تنزيل التلاوة MP3';
};
$('#dlText').onclick = () => {
  const s = SURAHS[current-1]; if(!s || !CUR_AYAHS.length) return;
  const head = `${s.name}\n${s.revelationType==='Meccan'?'مكية':'مدنية'} — ${ar(s.numberOfAyahs)} آية\n\n` + ((current !== 1 && current !== 9) ? 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ\n\n' : '');
  const body = CUR_AYAHS.map(a => `${a.t} ﴿${ar(a.n)}﴾`).join('\n');
  saveBlob(new Blob(['\uFEFF' + head + body + '\n\n— من موقع زاد المسلم'], {type:'text/plain;charset=utf-8'}), `${pad3(current)} - سورة ${cleanName(s.name).replace(TASHKEEL,'')}.txt`);
};

/* ---------- مواقيت الصلاة ---------- */
const CITIES = [
  {n:'القاهرة',c:'Cairo',k:'Egypt',la:30.0444,lo:31.2357,tz:'Africa/Cairo'},{n:'الإسكندرية',c:'Alexandria',k:'Egypt',la:31.2001,lo:29.9187,tz:'Africa/Cairo'},
  {n:'مكة المكرمة',c:'Makkah',k:'Saudi Arabia',la:21.4225,lo:39.8262,tz:'Asia/Riyadh'},{n:'المدينة المنورة',c:'Madinah',k:'Saudi Arabia',la:24.5247,lo:39.5692,tz:'Asia/Riyadh'},
  {n:'الرياض',c:'Riyadh',k:'Saudi Arabia',la:24.7136,lo:46.6753,tz:'Asia/Riyadh'},{n:'جدة',c:'Jeddah',k:'Saudi Arabia',la:21.4858,lo:39.1925,tz:'Asia/Riyadh'},
  {n:'الدمام',c:'Dammam',k:'Saudi Arabia',la:26.4207,lo:50.0888,tz:'Asia/Riyadh'},{n:'دبي',c:'Dubai',k:'United Arab Emirates',la:25.2048,lo:55.2708,tz:'Asia/Dubai'},
  {n:'الكويت',c:'Kuwait City',k:'Kuwait',la:29.3759,lo:47.9774,tz:'Asia/Kuwait'},{n:'الدوحة',c:'Doha',k:'Qatar',la:25.2854,lo:51.531,tz:'Asia/Qatar'},
  {n:'عمّان',c:'Amman',k:'Jordan',la:31.9454,lo:35.9284,tz:'Asia/Amman'},{n:'بغداد',c:'Baghdad',k:'Iraq',la:33.3152,lo:44.3661,tz:'Asia/Baghdad'},
  {n:'بيروت',c:'Beirut',k:'Lebanon',la:33.8938,lo:35.5018,tz:'Asia/Beirut'},{n:'تونس',c:'Tunis',k:'Tunisia',la:36.8065,lo:10.1815,tz:'Africa/Tunis'},
  {n:'الجزائر',c:'Algiers',k:'Algeria',la:36.7538,lo:3.0588,tz:'Africa/Algiers'},{n:'الدار البيضاء',c:'Casablanca',k:'Morocco',la:33.5731,lo:-7.5898,tz:'Africa/Casablanca'}
];
const PRAYERS = [['Fajr','الفجر'],['Sunrise','الشروق'],['Dhuhr','الظهر'],['Asr','العصر'],['Maghrib','المغرب'],['Isha','العشاء']];
let TIMINGS = null, TZ = null, PLACE = '';
$('#citySel').innerHTML = CITIES.map((c,i) => `<option value="${i}">${c.n}</option>`).join('');
const fmt12 = hm => { let [h,m] = hm.split(':').map(Number); const p = h<12?'ص':'م'; h = h%12||12; return `${arD(h)}:${arD(String(m).padStart(2,'0'))} ${p}`; };
const PC = PrayerCalc, DEVICE_TZ = (() => { try{ return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Cairo'; }catch(e){ return 'Africa/Cairo'; } })();
// الطريقة حسب البلد من مصدر واحد (prayer-calc.js) للمدن والموقع الحالي والعناوين
const methodForTz = tz => PC.methodForZone(tz).method;
const okTz = tz => { try{ new Intl.DateTimeFormat('en', {timeZone:tz}); return true; }catch(e){ return false; } };
const GEO = {};
let locTz = '';
let PL = null, DAYK = '', SLOTS = [], SOURCE = '', timesReq = 0, rollTried = '';
function getPlace(){
  const pl = store.get('zad-place', {type:'city', i:0}) || {};
  if(pl.type === 'loc' && locTz) pl.tz = locTz;
  if(pl.type === 'loc' && isFinite(pl.lat) && isFinite(pl.lon)){ const tz = okTz(pl.tz) && pl.tz ? pl.tz : DEVICE_TZ; return {label:'موقعك الحالي', lat:+pl.lat, lon:+pl.lon, tz, def:methodForTz(tz)}; }
  if(pl.type === 'addr' && pl.q){ const g = GEO[pl.q] || store.get('zad-geo', {})[pl.q]; return g && okTz(g.tz) ? {label:pl.q, q:pl.q, lat:g.lat, lon:g.lon, tz:g.tz, def:methodForTz(g.tz)} : {label:pl.q, q:pl.q, tz:DEVICE_TZ, def:methodForTz(DEVICE_TZ)}; }
  const c = CITIES[pl.i] || CITIES[0]; return {type:'city', label:c.n, lat:c.la, lon:c.lo, tz:c.tz, def:methodForTz(c.tz)};
}
const prayPrefs = pl => { const P = store.get('zad-pray', {}) || {}; return {method:+(P.method && P.method !== 'auto' ? P.method : pl.def), school:+P.school || 0, tune:P.tune || {}}; };
const pad2 = n => String(n).padStart(2, '0');
// kind: 'day' يوم واحد، 'month' شهر ميلادي، 'hijri' شهر هجري
function apiUrl(pl, kind, a, b){
  const by = pl.lat == null ? 'ByAddress' : '', q = (pl.lat == null ? `address=${encodeURIComponent(pl.q)}` : `latitude=${pl.lat}&longitude=${pl.lon}`) + pparams(pl.def), B = 'https://api.aladhan.com/v1/';
  return kind === 'day' ? `${B}timings${by}/${a}?${q}` : `${B}${kind === 'month' ? 'calendar' : 'hijriCalendar'}${by}/${a}/${b}?${q}`;
}
// يوم محسوب على الجهاز بنفس شكل رد الخدمة، أو null لو المكان بلا إحداثيات أو الطريقة غير متاحة محليًا
function localDay(pl, y, m, d){
  const pr = prayPrefs(pl); if(pl.lat == null || !PC.METHODS[pr.method]) return null;
  const t = PC.times({lat:pl.lat, lon:pl.lon, y, m, d, method:pr.method, school:pr.school, tune:pr.tune, ramadan:PC.hijri(y, m, d).m === 9}); if(!t) return null;
  const T = {}; ['Imsak','Fajr','Sunrise','Dhuhr','Asr','Maghrib','Isha'].forEach(k => T[k] = PC.hhmm(t[k], pl.tz));
  return {timings:T, date:{gregorian:{date:`${pad2(d)}-${pad2(m)}-${y}`}}, adjusted:t.adjusted, local:true};
}
const fixDay = (x, pl) => { const [d, m, y] = x.date.gregorian.date.split('-').map(Number), pr = prayPrefs(pl); return {...x, timings:PC.fixUmmAlQura(x.timings, pr.method, PC.hijri(y, m, d).m === 9, pr.tune)}; };
const goodTimings = T => T && ['Fajr','Sunrise','Dhuhr','Asr','Maghrib','Isha'].every(k => /^\d{1,2}:\d{2}/.test(T[k] || ''));
const shiftDay = (y, m, d, n) => { const x = new Date(Date.UTC(y, m - 1, d + n)); return [x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate()]; };
function buildSlots(y, m, d){
  const at = (k, T, off) => PC.wallToEpoch(...shiftDay(y, m, d, off || 0), T[k], TZ);
  const S = PRAYERS.filter(p => p[0] !== 'Sunrise').map(([k, n]) => ({k, n, at:at(k, TIMINGS)}));
  const isha = S[4]; if(isha.at < S[3].at){ S.unshift({...isha}); isha.at += 864e5; }     // عشاء بعد منتصف الليل في الصيف شمالًا
  const nxt = localDay({...PL, tz:TZ}, ...shiftDay(y, m, d, 1));
  S.push({k:'Fajr', n:'الفجر', at:at('Fajr', nxt ? nxt.timings : TIMINGS, 1)});
  return S;
}
function applyDay(day, pl, source, methodName){
  TIMINGS = day.timings; TZ = pl.tz; PLACE = pl.label; PL = pl; SOURCE = source;
  const [d, m, y] = day.date.gregorian.date.split('-').map(Number); DAYK = day.date.gregorian.date; SLOTS = buildSlots(y, m, d);
  let h = ''; try{ h = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', {day:'numeric', month:'long', year:'numeric', timeZone:'UTC'}).format(new Date(Date.UTC(y, m - 1, d, 12))); }catch(e){}
  $('#pDate').textContent = `${pl.label} — ${h}`;
  const id = prayPrefs(pl).method, z = PC.methodForZone(pl.tz), auto = ((store.get('zad-pray', {}) || {}).method || 'auto') === 'auto';
  const why = !auto ? ' (اختيارك)' : z.basis === 'own' ? ' (تلقائيًا حسب البلد)' : z.basis === 'region' ? ' (الاصطلاح العام للمنطقة، وقد تختلف عن جهة بلدك)' : '';
  $('#pMethod').innerHTML = `<b>طريقة الحساب: ${esc(PC.NAMES[id] || methodName || '')}</b>${why}. <button class="btn" id="pMethodChange">غيّر الطريقة</button>` + (auto && z.basis === 'guess' ? '<span class="note">لا نعرف طريقة معتمدة لبلدك، فاخترنا هذه مؤقتًا. قارنها بمواقيت مسجدك أو اختر طريقته، خصوصًا في الصيام.</span>' : '')
    + (source === 'local' ? ' محسوبة على جهازك بدون إنترنت، وقد تختلف دقيقة أو اثنتين.' : '') + (day.adjusted ? ' الليل قصير جدًا في مكانك الآن، فوقتا الفجر والعشاء تقديريان: راجع مسجدك.' : '');
  renderTimes(); lastNext = ''; tick();
  if(typeof onTimes === 'function') onTimes();
}
async function loadTimes(){
  const my = ++timesReq, pl = getPlace(), now = PC.parts(Date.now(), pl.tz), L = localDay(pl, now.y, now.m, now.d);
  if(L) applyDay(L, pl, 'local'); else { TIMINGS = null; $('#times').innerHTML = '<div style="grid-column:1/-1" class="muted">جارٍ التحميل…</div>'; }
  try{
    const j = await fetchJSON(apiUrl(pl, 'day', `${pad2(now.d)}-${pad2(now.m)}-${now.y}`)); if(my !== timesReq) return;
    const D = j && j.data; if(!D || !goodTimings(D.timings)) throw 0;
    const mt = D.meta || {}, full = {...pl};
    if(pl.type !== 'city' && mt.timezone && okTz(mt.timezone)) full.tz = mt.timezone;   // مدن القائمة منطقتها معروفة
    // منطقة الجهاز قد تخالف المكان (سفر أو ضبط يدوي): نعتمد منطقة الإحداثيات من الخدمة
    if(full.tz !== pl.tz && (store.get('zad-place', {}) || {}).type === 'loc' && locTz !== full.tz){ locTz = full.tz; store.set('zad-place', {...store.get('zad-place', {}), tz:full.tz}); loadTimes(); return; }
    if(pl.lat == null && isFinite(mt.latitude) && isFinite(mt.longitude)){
      full.lat = +mt.latitude; full.lon = +mt.longitude; const g = store.get('zad-geo', {}); g[pl.q] = GEO[pl.q] = {lat:full.lat, lon:full.lon, tz:full.tz};
      store.set('zad-geo', Object.fromEntries(Object.entries(g).slice(-10)));
      if(methodForTz(full.tz) !== pl.def){ loadTimes(); return; }          // عرفنا بلد المكان: نعيد الحساب بطريقته
    }
    const today = PC.dateKey(Date.now(), full.tz);
    if(D.date.gregorian.date !== today){ if(!L && rollTried !== today){ rollTried = today; loadTimes(); return; } if(L) return; }
    applyDay(fixDay(D, full), full, 'api', mt.method && mt.method.name);
    pruneTimes(today);
  }catch(e){
    if(my !== timesReq || L) return;
    $('#times').innerHTML = '<div style="grid-column:1/-1" class="err">تعذر جلب المواقيت. تأكد من الاتصال ثم اختر مدينة من القائمة: مدن القائمة تُحسب على جهازك بدون إنترنت.</div>';
  }
}
// ردود الأيام الماضية لا تُستخدم مرة أخرى
async function pruneTimes(today){
  if(!HAS_CACHE) return;
  try{ const c = await caches.open('zad-data'); for(const k of await c.keys()) if(/api\.aladhan\.com\/v1\/timings/.test(k.url) && !k.url.includes('/' + today + '?')) await c.delete(k); }catch(e){}
}
function renderTimes(nextKey){
  $('#times').innerHTML = PRAYERS.map(([k,n]) => `<div class="${k===nextKey?'now':''}"><div class="n">${n}</div><div class="t">${fmt12(TIMINGS[k].slice(0,5))}</div></div>`).join('');
}
function nowInTZ(){
  const p = new Intl.DateTimeFormat('en-GB',{timeZone:TZ,hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).formatToParts(new Date());
  const g = t => +p.find(x=>x.type===t).value;
  return (g('hour')%24)*3600 + g('minute')*60 + g('second');
}
let lastNext = '';
function tick(){
  if(!TIMINGS || !SLOTS.length) return;
  const nowMs = Date.now(), key = PC.dateKey(nowMs, TZ);
  if(key !== DAYK){ if(rollTried !== key){ rollTried = key; loadTimes(); return; } }      // بدأ يوم جديد والصفحة مفتوحة
  const i = SLOTS.findIndex(p => p.at > nowMs), nx = SLOTS[i]; if(!nx) return;
  const now = nowInTZ(), diff = Math.max(0, Math.round((nx.at - nowMs) / 1000));
  const hh = String(Math.floor(diff/3600)).padStart(2,'0'), mm = String(Math.floor(diff%3600/60)).padStart(2,'0'), ss = String(diff%60).padStart(2,'0');
  if(typeof notifyCheck === 'function') notifyCheck(nx, diff);
  if(typeof rmTick === 'function') rmTick(now, nx, diff);
  $('#nextName').textContent = nx.n;
  $('#nextCount').textContent = arD(hh+':'+mm+':'+ss);
  $('#nextCity').textContent = `${PLACE} — ${fmt12(PC.hhmm(nx.at, TZ))}`;
  if(typeof drawDayLine === 'function') drawDayLine(nowMs, nx);
  if(nx.k !== lastNext){ lastNext = nx.k; renderTimes(nx.k); }
}
setInterval(tick, 1000);
function loadCity(i){ if(!CITIES[i]) return; store.set('zad-place', {type:'city', i}); loadTimes(); }
$('#citySel').onchange = e => { if(e.target.value !== 'x') loadCity(+e.target.value); };
$('#myLoc').onclick = () => getLoc(pos => { store.set('zad-place', {type:'loc', lat:+pos.lat.toFixed(3), lon:+pos.lon.toFixed(3), tz:DEVICE_TZ}); locTz = ''; reloadPlace(); });

let LOC = null;
function getLoc(cb){
  if(LOC) return cb(LOC);
  if(!navigator.geolocation){ alert('المتصفح لا يدعم تحديد الموقع.'); return; }
  navigator.geolocation.getCurrentPosition(p => { LOC = {lat:p.coords.latitude, lon:p.coords.longitude}; cb(LOC); },
    () => alert('لم يُسمح بتحديد الموقع. فعّل إذن الموقع للمتصفح ثم حاول مرة أخرى.'), {enableHighAccuracy:true, timeout:10000});
}

/* ---------- الأذكار ---------- */
const Q = (ref, label) => ({q:ref, label});
const ADHKAR = {
  'أذكار الصباح':[
    Q('2:255','آية الكرسي'),
    {...Q('s112','سورة الإخلاص'),c:3},{...Q('s113','سورة الفلق'),c:3},{...Q('s114','سورة الناس'),c:3},
    {t:'أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، رَبِّ أَسْأَلُكَ خَيْرَ مَا فِي هَذَا الْيَوْمِ وَخَيْرَ مَا بَعْدَهُ، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِي هَذَا الْيَوْمِ وَشَرِّ مَا بَعْدَهُ، رَبِّ أَعُوذُ بِكَ مِنَ الْكَسَلِ وَسُوءِ الْكِبَرِ، رَبِّ أَعُوذُ بِكَ مِنْ عَذَابٍ فِي النَّارِ وَعَذَابٍ فِي الْقَبْرِ',s:'مسلم'},
    {t:'اللَّهُمَّ بِكَ أَصْبَحْنَا، وَبِكَ أَمْسَيْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ النُّشُورُ',s:'الترمذي'},
    {t:'اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَى عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَيَّ، وَأَبُوءُ بِذَنْبِي فَاغْفِرْ لِي، فَإِنَّهُ لَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ',s:'سيد الاستغفار — البخاري'},
    {t:'بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ وَهُوَ السَّمِيعُ الْعَلِيمُ',s:'أبو داود والترمذي',c:3},
    {t:'رَضِيتُ بِاللَّهِ رَبًّا، وَبِالْإِسْلَامِ دِينًا، وَبِمُحَمَّدٍ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ نَبِيًّا',s:'أبو داود',c:3},
    {t:'اللَّهُمَّ عَافِنِي فِي بَدَنِي، اللَّهُمَّ عَافِنِي فِي سَمْعِي، اللَّهُمَّ عَافِنِي فِي بَصَرِي، لَا إِلَهَ إِلَّا أَنْتَ',s:'أبو داود',c:3},
    {t:'حَسْبِيَ اللَّهُ لَا إِلَهَ إِلَّا هُوَ، عَلَيْهِ تَوَكَّلْتُ وَهُوَ رَبُّ الْعَرْشِ الْعَظِيمِ',s:'أبو داود',c:7},
    {t:'يَا حَيُّ يَا قَيُّومُ بِرَحْمَتِكَ أَسْتَغِيثُ، أَصْلِحْ لِي شَأْنِي كُلَّهُ، وَلَا تَكِلْنِي إِلَى نَفْسِي طَرْفَةَ عَيْنٍ',s:'النسائي في الكبرى والحاكم'},
    {t:'لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ',s:'متفق عليه',c:10},
    {t:'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ',s:'مسلم',c:100}
  ],
  'أذكار المساء':[
    Q('2:255','آية الكرسي'),
    {...Q('s112','سورة الإخلاص'),c:3},{...Q('s113','سورة الفلق'),c:3},{...Q('s114','سورة الناس'),c:3},
    {t:'أَمْسَيْنَا وَأَمْسَى الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، رَبِّ أَسْأَلُكَ خَيْرَ مَا فِي هَذِهِ اللَّيْلَةِ وَخَيْرَ مَا بَعْدَهَا، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِي هَذِهِ اللَّيْلَةِ وَشَرِّ مَا بَعْدَهَا، رَبِّ أَعُوذُ بِكَ مِنَ الْكَسَلِ وَسُوءِ الْكِبَرِ، رَبِّ أَعُوذُ بِكَ مِنْ عَذَابٍ فِي النَّارِ وَعَذَابٍ فِي الْقَبْرِ',s:'مسلم'},
    {t:'اللَّهُمَّ بِكَ أَمْسَيْنَا، وَبِكَ أَصْبَحْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ الْمَصِيرُ',s:'الترمذي'},
    {t:'اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَى عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَيَّ، وَأَبُوءُ بِذَنْبِي فَاغْفِرْ لِي، فَإِنَّهُ لَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ',s:'سيد الاستغفار — البخاري'},
    {t:'أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّاتِ مِنْ شَرِّ مَا خَلَقَ',s:'مسلم',c:3},
    {t:'بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ وَهُوَ السَّمِيعُ الْعَلِيمُ',s:'أبو داود والترمذي',c:3},
    {t:'رَضِيتُ بِاللَّهِ رَبًّا، وَبِالْإِسْلَامِ دِينًا، وَبِمُحَمَّدٍ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ نَبِيًّا',s:'أبو داود',c:3},
    {t:'حَسْبِيَ اللَّهُ لَا إِلَهَ إِلَّا هُوَ، عَلَيْهِ تَوَكَّلْتُ وَهُوَ رَبُّ الْعَرْشِ الْعَظِيمِ',s:'أبو داود',c:7},
    {t:'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ',s:'مسلم',c:100}
  ],
  'بعد الصلاة':[
    {t:'أَسْتَغْفِرُ اللَّهَ',s:'مسلم',c:3},
    {t:'اللَّهُمَّ أَنْتَ السَّلَامُ، وَمِنْكَ السَّلَامُ، تَبَارَكْتَ يَا ذَا الْجَلَالِ وَالْإِكْرَامِ',s:'مسلم'},
    {t:'سُبْحَانَ اللَّهِ',s:'مسلم',c:33},{t:'الْحَمْدُ لِلَّهِ',s:'مسلم',c:33},{t:'اللَّهُ أَكْبَرُ',s:'مسلم',c:33},
    {t:'لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ',s:'تمام المائة — مسلم'},
    Q('2:255','آية الكرسي')
  ],
  'أذكار النوم':[
    Q('2:255','آية الكرسي'),
    Q('2:285','آخر سورة البقرة'),Q('2:286','آخر سورة البقرة'),
    {...Q('s112','سورة الإخلاص — يجمع كفيه وينفث فيهما ويمسح بهما جسده'),c:3},{...Q('s113','سورة الفلق'),c:3},{...Q('s114','سورة الناس'),c:3},
    {t:'بِاسْمِكَ رَبِّي وَضَعْتُ جَنْبِي، وَبِكَ أَرْفَعُهُ، إِنْ أَمْسَكْتَ نَفْسِي فَارْحَمْهَا، وَإِنْ أَرْسَلْتَهَا فَاحْفَظْهَا بِمَا تَحْفَظُ بِهِ عِبَادَكَ الصَّالِحِينَ',s:'متفق عليه'},
    {t:'اللَّهُمَّ قِنِي عَذَابَكَ يَوْمَ تَبْعَثُ عِبَادَكَ',s:'أبو داود',c:3},
    {t:'بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا',s:'البخاري'},
    {t:'اللَّهُمَّ أَسْلَمْتُ نَفْسِي إِلَيْكَ، وَفَوَّضْتُ أَمْرِي إِلَيْكَ، وَوَجَّهْتُ وَجْهِي إِلَيْكَ، وَأَلْجَأْتُ ظَهْرِي إِلَيْكَ، رَغْبَةً وَرَهْبَةً إِلَيْكَ، لَا مَلْجَأَ وَلَا مَنْجَا مِنْكَ إِلَّا إِلَيْكَ، آمَنْتُ بِكِتَابِكَ الَّذِي أَنْزَلْتَ، وَبِنَبِيِّكَ الَّذِي أَرْسَلْتَ',s:'متفق عليه'},
    {t:'سُبْحَانَ اللَّهِ',s:'متفق عليه',c:33},{t:'الْحَمْدُ لِلَّهِ',s:'متفق عليه',c:33},{t:'اللَّهُ أَكْبَرُ',s:'متفق عليه',c:34}
  ],
  'الاستيقاظ':[
    {t:'الْحَمْدُ لِلَّهِ الَّذِي أَحْيَانَا بَعْدَ مَا أَمَاتَنَا وَإِلَيْهِ النُّشُورُ',s:'البخاري'},
    {t:'الْحَمْدُ لِلَّهِ الَّذِي عَافَانِي فِي جَسَدِي، وَرَدَّ عَلَيَّ رُوحِي، وَأَذِنَ لِي بِذِكْرِهِ',s:'الترمذي'}
  ],
  'أذكار السفر':[
    {t:'اللَّهُ أَكْبَرُ، اللَّهُ أَكْبَرُ، اللَّهُ أَكْبَرُ، سُبْحَانَ الَّذِي سَخَّرَ لَنَا هَذَا وَمَا كُنَّا لَهُ مُقْرِنِينَ، وَإِنَّا إِلَى رَبِّنَا لَمُنْقَلِبُونَ، اللَّهُمَّ إِنَّا نَسْأَلُكَ فِي سَفَرِنَا هَذَا الْبِرَّ وَالتَّقْوَى، وَمِنَ الْعَمَلِ مَا تَرْضَى، اللَّهُمَّ هَوِّنْ عَلَيْنَا سَفَرَنَا هَذَا وَاطْوِ عَنَّا بُعْدَهُ، اللَّهُمَّ أَنْتَ الصَّاحِبُ فِي السَّفَرِ، وَالْخَلِيفَةُ فِي الْأَهْلِ، اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنْ وَعْثَاءِ السَّفَرِ، وَكَآبَةِ الْمَنْظَرِ، وَسُوءِ الْمُنْقَلَبِ فِي الْمَالِ وَالْأَهْلِ',s:'دعاء السفر — مسلم'},
    {t:'أَسْتَوْدِعُكُمُ اللَّهَ الَّذِي لَا تَضِيعُ وَدَائِعُهُ',s:'يقوله المسافر لأهله — ابن ماجه وأحمد'},
    {t:'أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّاتِ مِنْ شَرِّ مَا خَلَقَ',s:'عند نزول أي مكان — مسلم'},
    {t:'اللَّهُ أَكْبَرُ عند الصعود، وسُبْحَانَ اللَّهِ عند النزول',s:'البخاري'},
    {t:'آيِبُونَ، تَائِبُونَ، عَابِدُونَ، لِرَبِّنَا حَامِدُونَ',s:'عند الرجوع من السفر — مسلم'}
  ],
  'الرقية الشرعية':[
    Q('s1','سورة الفاتحة'),
    Q('2:255','آية الكرسي'),
    Q('r2:285-286','خواتيم سورة البقرة'),
    Q('r7:117-122','من سورة الأعراف'),
    Q('r10:79-82','من سورة يونس'),
    Q('r20:65-69','من سورة طه'),
    {...Q('s112','سورة الإخلاص'),c:3},{...Q('s113','سورة الفلق'),c:3},{...Q('s114','سورة الناس'),c:3},
    {t:'أَذْهِبِ الْبَأْسَ رَبَّ النَّاسِ، وَاشْفِ أَنْتَ الشَّافِي، لَا شِفَاءَ إِلَّا شِفَاؤُكَ، شِفَاءً لَا يُغَادِرُ سَقَمًا',s:'متفق عليه'},
    {t:'بِسْمِ اللَّهِ أَرْقِيكَ، مِنْ كُلِّ شَيْءٍ يُؤْذِيكَ، مِنْ شَرِّ كُلِّ نَفْسٍ أَوْ عَيْنِ حَاسِدٍ، اللَّهُ يَشْفِيكَ، بِسْمِ اللَّهِ أَرْقِيكَ',s:'مسلم'},
    {t:'أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّةِ، مِنْ كُلِّ شَيْطَانٍ وَهَامَّةٍ، وَمِنْ كُلِّ عَيْنٍ لَامَّةٍ',s:'كان النبي ﷺ يعوّذ بها الحسن والحسين — البخاري'},
    {t:'أَسْأَلُ اللَّهَ الْعَظِيمَ، رَبَّ الْعَرْشِ الْعَظِيمِ، أَنْ يَشْفِيَكَ',s:'عند المريض — أبو داود والترمذي',c:7},
    {t:'يضع يده على موضع الألم ويقول: بِسْمِ اللَّهِ (ثلاثًا)، ثم: أَعُوذُ بِاللَّهِ وَقُدْرَتِهِ مِنْ شَرِّ مَا أَجِدُ وَأُحَاذِرُ',s:'مسلم',c:7}
  ],
  'الخروج والدخول':[
    {t:'بِسْمِ اللَّهِ، تَوَكَّلْتُ عَلَى اللَّهِ، وَلَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ',s:'عند الخروج من البيت — أبو داود والترمذي'},
    {t:'اللَّهُمَّ إِنِّي أَعُوذُ بِكَ أَنْ أَضِلَّ أَوْ أُضَلَّ، أَوْ أَزِلَّ أَوْ أُزَلَّ، أَوْ أَظْلِمَ أَوْ أُظْلَمَ، أَوْ أَجْهَلَ أَوْ يُجْهَلَ عَلَيَّ',s:'عند الخروج من البيت — أبو داود'},
    {t:'بِسْمِ اللَّهِ وَلَجْنَا، وَبِسْمِ اللَّهِ خَرَجْنَا، وَعَلَى رَبِّنَا تَوَكَّلْنَا',s:'عند دخول البيت، ثم يسلّم على أهله — أبو داود'}
  ],
  'المسجد والأذان':[
    {t:'أَعُوذُ بِاللَّهِ الْعَظِيمِ، وَبِوَجْهِهِ الْكَرِيمِ، وَسُلْطَانِهِ الْقَدِيمِ، مِنَ الشَّيْطَانِ الرَّجِيمِ',s:'عند دخول المسجد — أبو داود'},
    {t:'اللَّهُمَّ افْتَحْ لِي أَبْوَابَ رَحْمَتِكَ',s:'عند دخول المسجد — مسلم'},
    {t:'اللَّهُمَّ إِنِّي أَسْأَلُكَ مِنْ فَضْلِكَ',s:'عند الخروج من المسجد — مسلم'},
    {t:'يقول مثل ما يقول المؤذن، إلا في «حي على الصلاة» و«حي على الفلاح» فيقول: لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ',s:'عند سماع الأذان — متفق عليه'},
    {t:'اللَّهُمَّ رَبَّ هَذِهِ الدَّعْوَةِ التَّامَّةِ، وَالصَّلَاةِ الْقَائِمَةِ، آتِ مُحَمَّدًا الْوَسِيلَةَ وَالْفَضِيلَةَ، وَابْعَثْهُ مَقَامًا مَحْمُودًا الَّذِي وَعَدْتَهُ',s:'بعد الأذان — البخاري'}
  ],
  'الطعام':[
    {t:'بِسْمِ اللَّهِ',s:'قبل الطعام — متفق عليه'},
    {t:'بِسْمِ اللَّهِ أَوَّلَهُ وَآخِرَهُ',s:'إذا نسي التسمية في أوله — أبو داود والترمذي'},
    {t:'الْحَمْدُ لِلَّهِ الَّذِي أَطْعَمَنِي هَذَا، وَرَزَقَنِيهِ مِنْ غَيْرِ حَوْلٍ مِنِّي وَلَا قُوَّةٍ',s:'بعد الطعام — أبو داود والترمذي'},
    {t:'اللَّهُمَّ بَارِكْ لَهُمْ فِيمَا رَزَقْتَهُمْ، وَاغْفِرْ لَهُمْ وَارْحَمْهُمْ',s:'دعاء الضيف لأهل الطعام — مسلم'},
    {t:'ذَهَبَ الظَّمَأُ، وَابْتَلَّتِ الْعُرُوقُ، وَثَبَتَ الْأَجْرُ إِنْ شَاءَ اللَّهُ',s:'عند الإفطار للصائم — أبو داود'}
  ],
  'الكرب والهم':[
    {t:'لَا إِلَهَ إِلَّا اللَّهُ الْعَظِيمُ الْحَلِيمُ، لَا إِلَهَ إِلَّا اللَّهُ رَبُّ الْعَرْشِ الْعَظِيمِ، لَا إِلَهَ إِلَّا اللَّهُ رَبُّ السَّمَاوَاتِ وَرَبُّ الْأَرْضِ وَرَبُّ الْعَرْشِ الْكَرِيمِ',s:'دعاء الكرب — متفق عليه'},
    {t:'اللَّهُمَّ رَحْمَتَكَ أَرْجُو، فَلَا تَكِلْنِي إِلَى نَفْسِي طَرْفَةَ عَيْنٍ، وَأَصْلِحْ لِي شَأْنِي كُلَّهُ، لَا إِلَهَ إِلَّا أَنْتَ',s:'أبو داود'},
    {t:'اللَّهُ اللَّهُ رَبِّي، لَا أُشْرِكُ بِهِ شَيْئًا',s:'أبو داود'},
    {t:'اللَّهُمَّ إِنِّي عَبْدُكَ، ابْنُ عَبْدِكَ، ابْنُ أَمَتِكَ، نَاصِيَتِي بِيَدِكَ، مَاضٍ فِيَّ حُكْمُكَ، عَدْلٌ فِيَّ قَضَاؤُكَ، أَسْأَلُكَ بِكُلِّ اسْمٍ هُوَ لَكَ، سَمَّيْتَ بِهِ نَفْسَكَ، أَوْ أَنْزَلْتَهُ فِي كِتَابِكَ، أَوْ عَلَّمْتَهُ أَحَدًا مِنْ خَلْقِكَ، أَوِ اسْتَأْثَرْتَ بِهِ فِي عِلْمِ الْغَيْبِ عِنْدَكَ، أَنْ تَجْعَلَ الْقُرْآنَ رَبِيعَ قَلْبِي، وَنُورَ صَدْرِي، وَجَلَاءَ حُزْنِي، وَذَهَابَ هَمِّي',s:'أحمد'},
    {t:'لَا إِلَهَ إِلَّا أَنْتَ سُبْحَانَكَ إِنِّي كُنْتُ مِنَ الظَّالِمِينَ',s:'دعوة ذي النون — الترمذي'}
  ],
  'الاستخارة':[
    {t:'اللَّهُمَّ إِنِّي أَسْتَخِيرُكَ بِعِلْمِكَ، وَأَسْتَقْدِرُكَ بِقُدْرَتِكَ، وَأَسْأَلُكَ مِنْ فَضْلِكَ الْعَظِيمِ، فَإِنَّكَ تَقْدِرُ وَلَا أَقْدِرُ، وَتَعْلَمُ وَلَا أَعْلَمُ، وَأَنْتَ عَلَّامُ الْغُيُوبِ، اللَّهُمَّ إِنْ كُنْتَ تَعْلَمُ أَنَّ هَذَا الْأَمْرَ — ويسمّي حاجته — خَيْرٌ لِي فِي دِينِي وَمَعَاشِي وَعَاقِبَةِ أَمْرِي فَاقْدُرْهُ لِي وَيَسِّرْهُ لِي، ثُمَّ بَارِكْ لِي فِيهِ، وَإِنْ كُنْتَ تَعْلَمُ أَنَّ هَذَا الْأَمْرَ شَرٌّ لِي فِي دِينِي وَمَعَاشِي وَعَاقِبَةِ أَمْرِي فَاصْرِفْهُ عَنِّي وَاصْرِفْنِي عَنْهُ، وَاقْدُرْ لِيَ الْخَيْرَ حَيْثُ كَانَ، ثُمَّ أَرْضِنِي بِهِ',s:'بعد صلاة ركعتين من غير الفريضة — البخاري'}
  ],
  'المريض والمصيبة':[
    {t:'لَا بَأْسَ، طَهُورٌ إِنْ شَاءَ اللَّهُ',s:'عند عيادة المريض — البخاري'},
    {t:'إِنَّا لِلَّهِ وَإِنَّا إِلَيْهِ رَاجِعُونَ، اللَّهُمَّ أْجُرْنِي فِي مُصِيبَتِي، وَأَخْلِفْ لِي خَيْرًا مِنْهَا',s:'عند المصيبة — مسلم'},
    {t:'اللَّهُمَّ اغْفِرْ لَهُ وَارْحَمْهُ، وَعَافِهِ وَاعْفُ عَنْهُ، وَأَكْرِمْ نُزُلَهُ، وَوَسِّعْ مُدْخَلَهُ، وَاغْسِلْهُ بِالْمَاءِ وَالثَّلْجِ وَالْبَرَدِ',s:'الدعاء للميت — مسلم'},
    {t:'إِنَّ لِلَّهِ مَا أَخَذَ، وَلَهُ مَا أَعْطَى، وَكُلٌّ عِنْدَهُ بِأَجَلٍ مُسَمًّى، فَلْتَصْبِرْ وَلْتَحْتَسِبْ',s:'التعزية — متفق عليه'}
  ],
  'متفرقة':[
    {t:'اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْخُبُثِ وَالْخَبَائِثِ',s:'عند دخول الخلاء — متفق عليه'},
    {t:'غُفْرَانَكَ',s:'عند الخروج من الخلاء — أبو داود والترمذي'},
    {t:'الْحَمْدُ لِلَّهِ الَّذِي كَسَانِي هَذَا، وَرَزَقَنِيهِ مِنْ غَيْرِ حَوْلٍ مِنِّي وَلَا قُوَّةٍ',s:'عند لبس الثوب — أبو داود والترمذي'},
    {t:'أَعُوذُ بِاللَّهِ مِنَ الشَّيْطَانِ الرَّجِيمِ',s:'عند الغضب — متفق عليه'},
    {t:'يقول العاطس: الْحَمْدُ لِلَّهِ، ويُردّ عليه: يَرْحَمُكَ اللَّهُ، فيقول: يَهْدِيكُمُ اللَّهُ وَيُصْلِحُ بَالَكُمْ',s:'البخاري'},
    {t:'اللَّهُمَّ صَيِّبًا نَافِعًا',s:'عند نزول المطر — البخاري'},
    {t:'سُبْحَانَكَ اللَّهُمَّ وَبِحَمْدِكَ، أَشْهَدُ أَنْ لَا إِلَهَ إِلَّا أَنْتَ، أَسْتَغْفِرُكَ وَأَتُوبُ إِلَيْكَ',s:'كفارة المجلس — الترمذي'}
  ],
  'رمضان':[
    {t:'اللَّهُمَّ أَهْلِلْهُ عَلَيْنَا بِالْيُمْنِ وَالْإِيمَانِ، وَالسَّلَامَةِ وَالْإِسْلَامِ، رَبِّي وَرَبُّكَ اللَّهُ',s:'عند رؤية الهلال — الترمذي'},
    {t:'ذَهَبَ الظَّمَأُ، وَابْتَلَّتِ الْعُرُوقُ، وَثَبَتَ الْأَجْرُ إِنْ شَاءَ اللَّهُ',s:'عند الإفطار — أبو داود'},
    {t:'إِنِّي صَائِمٌ',s:'إذا سابّه أحد أو قاتله — متفق عليه'},
    {t:'أَفْطَرَ عِنْدَكُمُ الصَّائِمُونَ، وَأَكَلَ طَعَامَكُمُ الْأَبْرَارُ، وَصَلَّتْ عَلَيْكُمُ الْمَلَائِكَةُ',s:'دعاء الضيف لمن أفطر عنده — أبو داود'},
    {t:'اللَّهُمَّ إِنَّكَ عَفُوٌّ تُحِبُّ الْعَفْوَ فَاعْفُ عَنِّي',s:'دعاء ليلة القدر — الترمذي وابن ماجه'},
    {t:'اللَّهُ أَكْبَرُ، اللَّهُ أَكْبَرُ، لَا إِلَهَ إِلَّا اللَّهُ، وَاللَّهُ أَكْبَرُ، اللَّهُ أَكْبَرُ، وَلِلَّهِ الْحَمْدُ',s:'تكبير العيد'},
    Q('r2:183-185','آيات الصيام من سورة البقرة'),
    Q('s97','سورة القدر')
  ],
  'أدعية مختارة':[
    Q('2:201','دعاء من القرآن'),
    {t:'اللَّهُمَّ إِنِّي أَسْأَلُكَ الْعَفْوَ وَالْعَافِيَةَ فِي الدُّنْيَا وَالْآخِرَةِ',s:'ابن ماجه'},
    {t:'اللَّهُمَّ إِنِّي أَسْأَلُكَ الْهُدَى وَالتُّقَى وَالْعَفَافَ وَالْغِنَى',s:'مسلم'},
    {t:'يَا مُقَلِّبَ الْقُلُوبِ ثَبِّتْ قَلْبِي عَلَى دِينِكَ',s:'الترمذي'},
    {t:'اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْهَمِّ وَالْحَزَنِ، وَالْعَجْزِ وَالْكَسَلِ، وَالْبُخْلِ وَالْجُبْنِ، وَضَلَعِ الدَّيْنِ وَغَلَبَةِ الرِّجَالِ',s:'البخاري'},
    {t:'لَا إِلَهَ إِلَّا أَنْتَ سُبْحَانَكَ إِنِّي كُنْتُ مِنَ الظَّالِمِينَ',s:'دعاء ذي النون — الأنبياء ٨٧'}
  ]
};
const QCACHE = {};
async function quranText(ref){
  if(QCACHE[ref]) return QCACHE[ref];
  let txt;
  const whole = async n => { try{ return await fetchJSON(`${API_Q}/surah/${n}/quran-uthmani`); }catch(e){ const j = await savedSurah(n); if(!j) throw e; return {data:j.data[0]}; } };
  if(ref.startsWith('r')){
    const [sn, rg] = ref.slice(1).split(':'), [f, t] = rg.split('-').map(Number);
    const j = await whole(sn);
    txt = j.data.ayahs.filter(a => a.numberInSurah >= f && a.numberInSurah <= t).map(a => (a.numberInSurah === 1 && +sn !== 1 ? stripBism(noBom(a.text)) : noBom(a.text)) + ` ﴿${ar(a.numberInSurah)}﴾`).join(' ');
    return QCACHE[ref] = txt;
  }
  if(ref.startsWith('s')){
    const j = await whole(ref.slice(1));
    txt = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ ' + j.data.ayahs.map((a,i) => (i===0 ? stripBism(noBom(a.text)) : noBom(a.text)) + ` ﴿${ar(a.numberInSurah)}﴾`).join(' ');
  } else {
    let j;
    try{ j = await fetchJSON(`${API_Q}/ayah/${ref}/quran-uthmani`); }
    catch(e){ const [sn, an] = ref.split(':').map(Number), w = await savedSurah(sn); if(!w) throw e; j = {data: w.data[0].ayahs[an - 1]}; }
    txt = noBom(j.data.text) + ` ﴿${ar(j.data.numberInSurah)}﴾`;
  }
  return QCACHE[ref] = txt;
}
let adhkarCat = Object.keys(ADHKAR)[new Date().getHours() >= 15 ? 1 : 0];
const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const savedAz = store.get('zad-azkar', null);
const remain = savedAz && savedAz.d === todayKey() && savedAz.r ? savedAz.r : {};
let azT = 0;
const saveAz = () => { clearTimeout(azT); azT = setTimeout(() => store.set('zad-azkar', {d:todayKey(), r:remain}), 250); };
$('#adhkarTabs').innerHTML = Object.keys(ADHKAR).map(k => `<button role="tab" aria-selected="${k===adhkarCat}" data-k="${k}">${k}</button>`).join('');
function setAdhkarCat(k){ adhkarCat = k; [...$('#adhkarTabs').children].forEach(x => x.setAttribute('aria-selected', x.dataset.k===k)); renderAdhkar(); }
$('#adhkarTabs').addEventListener('click', e => { const b = e.target.closest('button'); if(b) setAdhkarCat(b.dataset.k); });
function renderAdhkar(){
  $('#dhikrs').innerHTML = ADHKAR[adhkarCat].map((d,i) => {
    const key = adhkarCat+i, c = d.c||1;
    if(remain[key] === undefined) remain[key] = c;
    const r = remain[key];
    return `<button class="dhikr ${r===0?'done':''}" data-key="${key}" id="dh-${i}" aria-label="ذكر، المتبقي ${r}">
      <span><span class="tx ${d.q?'q':''}" ${d.q?`data-q="${d.q}"`:''}>${d.q?'جارٍ التحميل…':d.t}</span>
      <span class="src">${d.q?d.label:d.s}${c>1?` — ${ar(c)} مرات`:''}</span></span>
      <span class="ct">${r===0?'✓':ar(r)}</span></button>`;
  }).join('');
  azProgress();
  document.querySelectorAll('#dhikrs [data-q]').forEach(async el => {
    try{ el.textContent = await quranText(el.dataset.q); }catch(e){ el.textContent = 'تعذر تحميل النص — تأكد من الاتصال.'; }
  });
}
function azProgress(){
  const L = ADHKAR[adhkarCat], done = L.filter((d, i) => remain[adhkarCat + i] === 0).length, el = $('#azProg'); if(!el) return;
  el.querySelector('i').style.width = (done / L.length * 100) + '%'; el.querySelector('span').textContent = done === L.length ? 'اكتملت، تقبّل الله منك' : `${ar(done)} من ${ar(L.length)}`;
}
$('#dhikrs').addEventListener('click', e => {
  const b = e.target.closest('.dhikr'); if(!b) return;
  const k = b.dataset.key; if(remain[k] > 0) remain[k]--;
  b.querySelector('.ct').textContent = remain[k]===0 ? '✓' : ar(remain[k]);
  b.classList.toggle('done', remain[k]===0);
  b.setAttribute('aria-label', remain[k] === 0 ? 'ذكر مكتمل' : `ذكر، المتبقي ${remain[k]}`);
  saveAz(); azProgress();
  if(remain[k]===0 && navigator.vibrate) navigator.vibrate(30);
});
$('#resetAdhkar').onclick = () => { Object.keys(remain).filter(k=>k.startsWith(adhkarCat)).forEach(k=>delete remain[k]); renderAdhkar(); saveAz(); };
renderAdhkar();

/* ---------- الحج والعمرة ---------- */
function showPanel(id){
  [...$('#hajjTabs').children].forEach(x => x.setAttribute('aria-selected', x.dataset.p === id));
  document.querySelectorAll('.hpanel').forEach(p => p.hidden = p.id !== id);
  const b = $(`#hajjTabs [data-p="${id}"]`); if(b) b.scrollIntoView({block:'nearest', inline:'center'});
}
$('#hajjTabs').addEventListener('click', e => { const b = e.target.closest('button'); if(b) showPanel(b.dataset.p); });

/* الطائفون في الرسم */
(function(){
  const back = [], front = [];
  let seed = 7; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  [[95,10],[125,13],[160,16],[200,19],[245,23],[290,26],[335,30]].forEach(([rx,ry]) => {
    const n = Math.round(rx / 5);
    for(let i=0;i<n;i++){
      const a = (i / n) * Math.PI * 2 + rnd()*0.3, x = 400 + Math.cos(a)*rx, y = 232 + Math.sin(a)*ry + (rnd()-.5)*3;
      const c = `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(1.5 + rnd()*1).toFixed(1)}" fill="${rnd() > .25 ? '#FFFFFF' : '#CDBF9C'}"/>`;
      (y < 232 ? back : front).push(c);
    }
  });
  $('#pilgrims').innerHTML = back.join(''); $('#pilgrimsFront').innerHTML = front.join('');
})();

/* قائمة التجهيز */
const CHECK = ['ملابس الإحرام (إزاران ورداءان للرجل)','حزام لحفظ النقود والأوراق','نعلان مريحان مجرّبان','جواز السفر والتأشيرة ونسخ منها','تصريح العمرة أو الحج في تطبيق «نسك»','أدويتك الدائمة مع الوصفة الطبية','مقص صغير أو ماكينة حلاقة','صابون ومناديل غير معطّرة','مظلة شمسية وزجاجة ماء','كمامات ومعقم لليدين','مصحف صغير وكتيّب أذكار','شاحن متنقل للهاتف','كيس صغير لحصى الجمار','بطاقة بها اسم الحملة وعنوان الفندق','كريم مرطب غير معطّر للتسلّخات','سجادة صلاة خفيفة'];
let checked = store.get('zad-check', []);
$('#checklist').innerHTML = CHECK.map((c,i) => `<li><label><input type="checkbox" data-i="${i}" ${checked.includes(i)?'checked':''}><span>${c}</span></label></li>`).join('');
$('#checklist').addEventListener('change', e => { const i = +e.target.dataset.i; checked = e.target.checked ? [...checked, i] : checked.filter(x => x !== i); store.set('zad-check', checked); });

/* عدّاد الأشواط */
const LAP0 = store.get('zad-laps', null), lapFresh = LAP0 && Date.now() - LAP0.at < 6 * 36e5;
let lapMode = lapFresh && LAP0.m === 'sai' ? 'sai' : 'tawaf', laps = lapFresh ? Math.max(0, Math.min(7, +LAP0.n || 0)) : 0;
function lapMsg(){
  if(lapMode === 'tawaf'){
    if(laps === 0) return 'ابدأ من محاذاة الحجر الأسود والكعبة عن يسارك، ثم اضغط الدائرة عند نهاية كل شوط.';
    if(laps === 7) return 'تمّ الطواف بحمد الله. غطِّ كتفك، وصلِّ ركعتين خلف المقام، ثم اشرب من زمزم.';
    return `انتهى الشوط ${ar(laps)}. ${laps < 3 ? 'الشوط التالي برمل للرجال.' : 'امشِ مشيًا عاديًا.'} الباقي ${ar(7-laps)}.`;
  }
  if(laps === 0) return 'ابدأ من الصفا، واضغط الدائرة كلما وصلت إلى الطرف الآخر.';
  if(laps === 7) return 'تمّ السعي عند المروة بحمد الله. احلق أو قصّر وبهذا تتم عمرتك.';
  return `وصلت ${laps % 2 ? 'المروة' : 'الصفا'}. الشوط ${ar(laps+1)}: من ${laps % 2 ? 'المروة إلى الصفا' : 'الصفا إلى المروة'}.`;
}
function lapRender(){
  $('#lapBtn').textContent = ar(laps);
  $('#lapDots').innerHTML = Array.from({length:7}, (_,i) => `<i class="${i < laps ? 'on' : ''}"></i>`).join('');
  $('#lapMsg').textContent = lapMsg();
  store.set('zad-laps', {m:lapMode, n:laps, at:Date.now()});
}
$('#lapBtn').onclick = () => { if(laps < 7){ laps++; navigator.vibrate && navigator.vibrate(laps === 7 ? [80,50,80] : 25); } lapRender(); };
$('#lapUndo').onclick = () => { if(laps > 0) laps--; lapRender(); };
$('#lapReset').onclick = () => { if(laps > 0 && laps < 7 && !confirm('تبدأ العدّ من جديد؟')) return; laps = 0; lapRender(); };
$('#lapMode').addEventListener('click', e => { const b = e.target.closest('button'); if(!b) return; if(b.dataset.m === lapMode || (laps > 0 && laps < 7 && !confirm('لم تكتمل الأشواط السبعة. تغيّر نوع العدّ وتبدأ من الصفر؟'))) return; lapMode = b.dataset.m; laps = 0; [...$('#lapMode').children].forEach(x => x.setAttribute('aria-selected', x === b)); lapRender(); });
[...$('#lapMode').children].forEach(x => x.setAttribute('aria-selected', x.dataset.m === lapMode));
lapRender();

/* تنزيل الدليل PDF عبر الطباعة */
let printSaved = null;
function printMode(cls){
  const d = document.documentElement; printSaved = {cls, theme:d.dataset.theme};
  d.dataset.theme = 'light'; document.body.classList.add(cls);
  setTimeout(() => window.print(), 80);
}
window.addEventListener('afterprint', () => {
  if(!printSaved) return; const d = document.documentElement;
  document.body.classList.remove(printSaved.cls);
  if(printSaved.theme) d.dataset.theme = printSaved.theme; else delete d.dataset.theme;
  printSaved = null;
});
$('#hajjPdf').onclick = () => printMode('print-hajj');

/* ---------- الفتاوى ---------- */
const FATWAS = [
  ['الصيام','أكلت أو شربت ناسيًا وأنا صائم، هل بطل صومي؟','صومك صحيح وأكمله، ولا قضاء عليك، لقوله ﷺ: «من نسي وهو صائم فأكل أو شرب فليتم صومه، فإنما أطعمه الله وسقاه» (متفق عليه). ويجب التوقف فور التذكر.'],
  ['الصيام','أفطرت أيامًا من رمضان لمرض أو سفر، ماذا عليّ؟','عليك قضاء عدد الأيام قبل رمضان القادم، لقوله تعالى: ﴿فمن كان منكم مريضًا أو على سفر فعدة من أيام أخر﴾. أما المريض مرضًا لا يُرجى شفاؤه والكبير العاجز فيطعم عن كل يوم مسكينًا ولا قضاء عليه.'],
  ['الصيام','هل تقضي الحائض والنفساء الصلاة والصوم؟','تقضيان الصوم ولا تقضيان الصلاة، لحديث عائشة رضي الله عنها: «كنا نؤمر بقضاء الصوم ولا نؤمر بقضاء الصلاة» (مسلم).'],
  ['الصلاة','شككت في عدد الركعات أثناء الصلاة، ماذا أفعل؟','ابنِ على اليقين وهو الأقل، فأكمل صلاتك عليه، ثم اسجد سجدتين للسهو قبل السلام، كما في حديث أبي سعيد الخدري (مسلم).'],
  ['الصلاة','نسيت ركعة وتذكرت بعد السلام مباشرة؟','إن تذكرت قريبًا فقم وأتِ بالركعة الناقصة، ثم سلّم واسجد للسهو. وإن طال الفصل طولًا كبيرًا عرفًا فأعد الصلاة.'],
  ['الصلاة','ما حكم القصر والجمع للمسافر؟','يُسن للمسافر قصر الرباعية (الظهر والعصر والعشاء) إلى ركعتين، ويجوز له الجمع بين الظهر والعصر وبين المغرب والعشاء عند الحاجة. ومسافة القصر عند جمهور العلماء نحو ٨٠ كيلومترًا.'],
  ['الصلاة','هل تجب صلاة الجمعة على المسافر؟','لا تجب عليه، ويصليها ظهرًا. وإن صلى الجمعة مع الناس أجزأته عن الظهر.'],
  ['الطهارة','كم مدة المسح على الخفين أو الجوارب؟','يومًا وليلة للمقيم، وثلاثة أيام بلياليهن للمسافر (مسلم)، بشرط أن يلبسهما على طهارة كاملة، وتبدأ المدة من أول مسح بعد الحدث عند كثير من العلماء.'],
  ['الطهارة','متى يجوز التيمم؟','عند فقد الماء، أو العجز عن استعماله لمرض يُخشى زيادته أو تأخر شفائه، أو برد شديد مع عدم القدرة على تسخينه. ويتيمم بضرب الصعيد الطاهر ومسح الوجه والكفين.'],
  ['الزكاة','متى تجب زكاة المال وكم مقدارها؟','إذا بلغ المال النصاب، وهو ما يعادل قيمة ٨٥ جرامًا من الذهب عيار ٢٤، ومر عليه عام هجري كامل، فيُخرج ربع العشر (٢٫٥٪).'],
  ['الزكاة','هل يجوز إخراج زكاة الفطر نقودًا؟','الأصل إخراجها طعامًا: صاع من غالب قوت البلد (نحو ٢٫٥ كيلوجرام) عن كل فرد، وهو قول الجمهور. وأجاز الحنفية إخراج القيمة نقدًا، وبه تفتي دار الإفتاء المصرية. ويجب إخراجها قبل صلاة العيد.'],
  ['الحج والعمرة','هل يجوز الحج أو العمرة عن الغير؟','يجوز عن الميت وعن العاجز عجزًا لا يُرجى زواله، بشرط أن يكون النائب قد حج أو اعتمر عن نفسه أولًا، لحديث: «حج عن نفسك ثم حج عن شبرمة» (أبو داود).'],
  ['الحج والعمرة','حاضت المرأة قبل طواف الإفاضة، ماذا تفعل؟','تؤدي كل المناسك عدا الطواف، وتنتظر حتى تطهر ثم تطوف. فإن اضطرت للسفر مع رفقتها ولم تستطع الانتظار، فلبعض العلماء رخصة في طوافها بعد التحفظ للضرورة؛ فلتسأل جهة الإفتاء في حالتها.'],
  ['الحج والعمرة','لم أستطع الرمي بنفسي لمرض أو كبر، ماذا أفعل؟','يجوز أن توكّل من يرمي عنك، بشرط أن يكون حاجًّا هذا العام، فيرمي عن نفسه أولًا ثم عنك في كل جمرة.'],
  ['الحج والعمرة','نسيت أو جهلت فلبست مخيطًا أو تطيبت وأنا محرم؟','إن كان نسيانًا أو جهلًا فأزله فورًا ولا شيء عليك عند كثير من العلماء. ومن تعمّد فعليه فدية: صيام ثلاثة أيام، أو إطعام ستة مساكين، أو ذبح شاة.'],
  ['الحج والعمرة','تجاوزت الميقات دون إحرام، ماذا عليّ؟','ارجع إلى الميقات فأحرم منه ولا شيء عليك. فإن أحرمت من مكانك بعد تجاوزه فعليك دم عند جمهور العلماء: شاة تُذبح في مكة وتوزّع على فقرائها.'],
  ['الحج والعمرة','انتقض وضوئي أثناء الطواف، ماذا أفعل؟','تخرج فتتوضأ ثم تعود، وتستأنف الطواف من أوله عند كثير من العلماء، وأجاز بعضهم البناء على ما مضى من الأشواط. أما السعي فلا تشترط له الطهارة.'],
  ['الحج والعمرة','نسيت ركعتي الطواف، فهل تبطل العمرة؟','لا تبطل، فهما سنة عند جمهور العلماء، وتصليهما حيث تذكرت ولو خارج المسجد، ولا شيء عليك.'],
  ['الحج والعمرة','هل يجوز تكرار العمرة في سفرة واحدة؟','أجازه جمهور العلماء، وكره بعضهم الإكثار منها بالخروج إلى التنعيم في سفرة واحدة، ورأوا أن الإكثار من الطواف أفضل. والأمر واسع.'],
  ['الحج والعمرة','هل يجوز للمحرم لبس الساعة والنظارة والحزام؟','نعم، يجوز ذلك كله، لأنه ليس من اللباس المنهي عنه، وكذلك الخاتم والسماعة الطبية.'],
  ['الحج والعمرة','أخذت طفلي معي، هل يصح حجه أو عمرته؟','يصح ويُثاب عليه، ولوليّه أجر، ولا يجزئه عن حجة الإسلام إذا بلغ. وإن كان صغيرًا لا يميّز نوى عنه وليّه وطاف وسعى به محمولًا، لحديث: «ألهذا حج؟ قال: نعم، ولكِ أجر» (مسلم).'],
  ['الحج والعمرة','ما وقت رمي الجمرات أيام التشريق؟','يبدأ بعد زوال الشمس ويمتد إلى غروبها، وأجاز كثير من العلماء الرمي بالليل لشدة الزحام. ولا يصح قبل الزوال عند جمهور العلماء.'],
  ['عام','ما حكم صلاة الاستخارة وكيف تؤدى؟','سنة لمن أراد أمرًا مباحًا. يصلي ركعتين من غير الفريضة، ثم يدعو بدعاء الاستخارة الوارد في صحيح البخاري، ثم يمضي فيما ينشرح له صدره ويسّره الله له.']
];
let fatwaCat = 'الكل';
const FCATS = ['الكل', ...new Set(FATWAS.map(f => f[0]))];
$('#fatwaCats').innerHTML = FCATS.map(c => `<button aria-selected="${c===fatwaCat}" data-c="${c}">${c}</button>`).join('');
$('#fatwaCats').addEventListener('click', e => { const b = e.target.closest('button'); if(!b) return; fatwaCat = b.dataset.c; [...$('#fatwaCats').children].forEach(x => x.setAttribute('aria-selected', x === b)); renderFatwas($('#fatwaFilter').value); });
function renderFatwas(q){
  const ts = tokens(q);
  const list = FATWAS.map((f,i) => [...f,i]).filter(([c,qq,a]) => (fatwaCat === 'الكل' || c === fatwaCat) && (!ts.length || matches(qq + ' ' + a + ' ' + c, ts)));
  $('#fatwaCount').textContent = ts.length || fatwaCat !== 'الكل' ? `${ar(list.length)} من ${ar(FATWAS.length)} سؤالًا` : `${ar(FATWAS.length)} سؤالًا`;
  $('#fatwas').innerHTML = list.length ? list.map(([c,qq,a,i]) => `<details class="fq" id="fq-${i}" ${ts.length?'open':''}><summary><span>${hl(qq,q)}</span><span class="cat">${c}</span></summary><div class="ans">${hl(a,q)}</div></details>`).join('')
    : '<p class="muted">لا يوجد سؤال مطابق. جرّب كلمة أخرى، أو راجع جهات الإفتاء بالأسفل.</p>';
}
$('#fatwaFilter').addEventListener('input', e => renderFatwas(e.target.value));
renderFatwas('');

/* ---------- الأحاديث ---------- */
const HADITH = [
  ['إِنَّمَا الْأَعْمَالُ بِالنِّيَّاتِ، وَإِنَّمَا لِكُلِّ امْرِئٍ مَا نَوَى','متفق عليه'],
  ['مِنْ حُسْنِ إِسْلَامِ الْمَرْءِ تَرْكُهُ مَا لَا يَعْنِيهِ','الترمذي'],
  ['لَا يُؤْمِنُ أَحَدُكُمْ حَتَّى يُحِبَّ لِأَخِيهِ مَا يُحِبُّ لِنَفْسِهِ','متفق عليه'],
  ['مَنْ سَلَكَ طَرِيقًا يَلْتَمِسُ فِيهِ عِلْمًا سَهَّلَ اللَّهُ لَهُ بِهِ طَرِيقًا إِلَى الْجَنَّةِ','مسلم'],
  ['إِنَّ اللَّهَ لَا يَنْظُرُ إِلَى صُوَرِكُمْ وَأَمْوَالِكُمْ، وَلَكِنْ يَنْظُرُ إِلَى قُلُوبِكُمْ وَأَعْمَالِكُمْ','مسلم'],
  ['الدِّينُ النَّصِيحَةُ','مسلم'],
  ['الْمُسْلِمُ مَنْ سَلِمَ الْمُسْلِمُونَ مِنْ لِسَانِهِ وَيَدِهِ','متفق عليه'],
  ['الْيَدُ الْعُلْيَا خَيْرٌ مِنَ الْيَدِ السُّفْلَى','متفق عليه'],
  ['مَنْ دَلَّ عَلَى خَيْرٍ فَلَهُ مِثْلُ أَجْرِ فَاعِلِهِ','مسلم'],
  ['مَنْ لَا يَرْحَمْ لَا يُرْحَمْ','متفق عليه'],
  ['الْبِرُّ حُسْنُ الْخُلُقِ','مسلم'],
  ['إِنَّ اللَّهَ جَمِيلٌ يُحِبُّ الْجَمَالَ','مسلم'],
  ['اتَّقِ اللَّهَ حَيْثُمَا كُنْتَ، وَأَتْبِعِ السَّيِّئَةَ الْحَسَنَةَ تَمْحُهَا، وَخَالِقِ النَّاسَ بِخُلُقٍ حَسَنٍ','الترمذي'],
  ['الْكَلِمَةُ الطَّيِّبَةُ صَدَقَةٌ','متفق عليه'],
  ['تَبَسُّمُكَ فِي وَجْهِ أَخِيكَ لَكَ صَدَقَةٌ','الترمذي'],
  ['خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ','البخاري'],
  ['مَنْ كَانَ يُؤْمِنُ بِاللَّهِ وَالْيَوْمِ الْآخِرِ فَلْيَقُلْ خَيْرًا أَوْ لِيَصْمُتْ','متفق عليه'],
  ['لَا تَغْضَبْ','البخاري'],
  ['الطُّهُورُ شَطْرُ الْإِيمَانِ','مسلم'],
  ['أَحَبُّ الْأَعْمَالِ إِلَى اللَّهِ أَدْوَمُهَا وَإِنْ قَلَّ','متفق عليه'],
  ['مَنْ حَجَّ لِلَّهِ فَلَمْ يَرْفُثْ وَلَمْ يَفْسُقْ، رَجَعَ كَيَوْمِ وَلَدَتْهُ أُمُّهُ','متفق عليه'],
  ['الْعُمْرَةُ إِلَى الْعُمْرَةِ كَفَّارَةٌ لِمَا بَيْنَهُمَا، وَالْحَجُّ الْمَبْرُورُ لَيْسَ لَهُ جَزَاءٌ إِلَّا الْجَنَّةُ','متفق عليه'],
  ['كَلِمَتَانِ خَفِيفَتَانِ عَلَى اللِّسَانِ، ثَقِيلَتَانِ فِي الْمِيزَانِ، حَبِيبَتَانِ إِلَى الرَّحْمَنِ: سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، سُبْحَانَ اللَّهِ الْعَظِيمِ','متفق عليه'],
  ['إِذَا مَاتَ الْإِنْسَانُ انْقَطَعَ عَنْهُ عَمَلُهُ إِلَّا مِنْ ثَلَاثَةٍ: إِلَّا مِنْ صَدَقَةٍ جَارِيَةٍ، أَوْ عِلْمٍ يُنْتَفَعُ بِهِ، أَوْ وَلَدٍ صَالِحٍ يَدْعُو لَهُ','مسلم']
];
const hsrc = x => x === 'متفق عليه' ? 'متفق عليه' : 'رواه ' + x;
const doy = Math.floor((Date.now() - new Date(new Date().getFullYear(),0,0)) / 864e5);
const hd = HADITH[doy % HADITH.length];
$('#hdText').textContent = '«' + hd[0] + '»'; $('#hdSrc').textContent = hsrc(hd[1]);
$('#hlist').innerHTML = HADITH.map(([t,s],i) => `<figure id="hd-${i}"><blockquote>«${t}»</blockquote><figcaption>${hsrc(s)}</figcaption><button class="share" data-h="${i}">مشاركة كصورة</button></figure>`).join('');

/* ---------- السبحة ---------- */
const TASBIH = ['سُبْحَانَ اللَّهِ','الْحَمْدُ لِلَّهِ','اللَّهُ أَكْبَرُ','لَا إِلَهَ إِلَّا اللَّهُ','أَسْتَغْفِرُ اللَّهَ الْعَظِيمَ وَأَتُوبُ إِلَيْهِ','سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، سُبْحَانَ اللَّهِ الْعَظِيمِ','لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ','اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَى نَبِيِّنَا مُحَمَّدٍ'];
const TB0 = store.get('zad-tasbih', null), tbToday = TB0 && TB0.d === todayKey();
let tCount = tbToday ? +TB0.c || 0 : 0, tTotal = tbToday ? +TB0.n || 0 : 0, tbT = 0;
const saveTb = () => { clearTimeout(tbT); tbT = setTimeout(() => store.set('zad-tasbih', {d:todayKey(), c:tCount, n:tTotal, s:+$('#tSel').value, g:+$('#tTarget').value}), 250); };
$('#tSel').innerHTML = TASBIH.map((t,i) => `<option value="${i}">${t}</option>`).join('');
if(TB0){ if(TASBIH[TB0.s]) $('#tSel').value = TB0.s; if([33,100,0].includes(TB0.g)) $('#tTarget').value = TB0.g; }
const tUpdate = () => {
  saveTb();
  const target = +$('#tTarget').value;
  $('#tWord').textContent = TASBIH[+$('#tSel').value];
  $('#bead').textContent = ar(tCount);
  $('#tProg').textContent = target ? `${ar(tCount)} من ${ar(target)}` : '';
  $('#tTotal').textContent = ar(tTotal);
};
const tTap = () => {
  const target = +$('#tTarget').value;
  tCount++; tTotal++; saveTb();
  if(target && tCount >= target){ navigator.vibrate && navigator.vibrate([60,40,60]); $('#tProg').textContent = 'اكتمل — بارك الله فيك'; setTimeout(()=>{tCount=0;tUpdate();},900); $('#bead').textContent = ar(tCount); $('#tTotal').textContent = ar(tTotal); return; }
  navigator.vibrate && navigator.vibrate(12); tUpdate();
};
$('#bead').addEventListener('click', tTap);
$('#bead').addEventListener('keydown', e => { if(e.key===' '||e.key==='Enter'){ e.preventDefault(); tTap(); } });
$('#tSel').onchange = $('#tTarget').onchange = () => { tCount = 0; tUpdate(); };
$('#tReset').onclick = () => { tCount = 0; tUpdate(); };
tUpdate();

/* ---------- القبلة ---------- */
let QIBLA = null, compassH = null, compassLive = false;
const qiblaBearing = (lat, lon) => PC.qibla(lat, lon);
$('#qLoc').onclick = () => getLoc(p => {
  QIBLA = qiblaBearing(p.lat, p.lon);
  $('#needle').style.transform = `rotate(${QIBLA+180}deg)`;
  $('#qAngle').textContent = ar(Math.round(QIBLA)) + '° من الشمال';
  $('#qHint').textContent = 'وجّه أعلى الدائرة نحو الشمال، فيشير المؤشر إلى القبلة. أو فعّل البوصلة على الهاتف.';
});
$('#qCompass').onclick = async () => {
  if(QIBLA === null){ $('#qHint').textContent = 'حدد موقعك أولًا.'; return; }
  try{
    if(typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission){
      if(await DeviceOrientationEvent.requestPermission() !== 'granted') throw 0;
    }
    const h = e => {
      let head = e.webkitCompassHeading ?? (e.absolute && e.alpha!=null ? 360 - e.alpha : null);
      if(head == null || isNaN(head)) return;
      compassLive = true; head = (head + (e.webkitCompassHeading == null ? ((screen.orientation && screen.orientation.angle) || 0) : 0)) % 360;
      $('#dial').style.transform = `rotate(${-head}deg)`;
      const off = Math.abs(((QIBLA - head + 540) % 360) - 180);
      $('#qHint').textContent = off < 5 ? 'أنت متجه إلى القبلة' : 'أدر الهاتف حتى يشير المؤشر إلى أعلى. ابتعد عن المعادن والمغناطيس';
    };
    if(compassH){ window.removeEventListener('deviceorientationabsolute', compassH); window.removeEventListener('deviceorientation', compassH); }
    compassH = h; compassLive = false;
    window.addEventListener('deviceorientationabsolute', h); window.addEventListener('deviceorientation', h);
    $('#qHint').textContent = 'حرّك الهاتف على شكل ٨ لضبط البوصلة…';
    setTimeout(() => { if(!compassLive) $('#qHint').textContent = 'هذا الجهاز لا يرسل اتجاه البوصلة. استخدم الزاوية المكتوبة مع أي بوصلة.'; }, 4000);
  }catch(e){ $('#qHint').textContent = 'البوصلة غير متاحة على هذا الجهاز. استخدم الزاوية المكتوبة.'; }
};

/* ---------- البحث الشامل ---------- */
const INDEX = [];
const GROUPS = {hajj:'الحج والعمرة', fatwa:'الفتاوى', dhikr:'الأذكار والأدعية', hadith:'الأحاديث', surah:'سور القرآن', prayer:'الصلاة والوضوء', asma:'الأسماء الحسنى'};
const scrollToEl = el => { if(!el) return; el.scrollIntoView({block:'center'}); flash(el); };
(function buildIndex(){
  document.querySelectorAll('.hpanel').forEach(p => {
    const label = p.dataset.label, kw = p.dataset.kw || '';
    p.querySelectorAll('.steps > li, .plain > li, tbody tr, .dua, p.note, .check li').forEach(el => {
      const h = el.querySelector('h4, b, td');
      const title = h ? `${label}: ${h.textContent.trim()}` : label;
      INDEX.push({type:'hajj', title, body:el.textContent.replace(/\s+/g,' ').trim() + ' ' + kw, go:() => { showPanel(p.id); setTimeout(() => scrollToEl(el), 30); }});
    });
  });
  document.querySelectorAll('#prayer .plain li, #prayer tbody tr').forEach(el => INDEX.push({type:'prayer', title: el.closest('table') ? 'عدد الركعات: ' + el.cells[0].textContent : 'صفة الوضوء', body:el.textContent, go:() => scrollToEl(el)}));
  FATWAS.forEach(([c,q,a],i) => INDEX.push({type:'fatwa', title:q, body:a + ' ' + c, go:() => { fatwaCat = 'الكل'; [...$('#fatwaCats').children].forEach(x => x.setAttribute('aria-selected', x.dataset.c === 'الكل')); $('#fatwaFilter').value = ''; renderFatwas(''); const d = $('#fq-' + i); d.open = true; scrollToEl(d); }}));
  Object.entries(ADHKAR).forEach(([cat, list]) => list.forEach((d,i) => INDEX.push({type:'dhikr', title: d.q ? d.label : d.t.slice(0, 70) + (d.t.length > 70 ? '…' : ''), body:(d.t || '') + ' ' + (d.s || '') + ' ' + cat, go:() => { setAdhkarCat(cat); setTimeout(() => scrollToEl($('#dh-' + i)), 30); }})));
  HADITH.forEach(([t,s],i) => INDEX.push({type:'hadith', title:t, body:hsrc(s), go:() => scrollToEl($('#hd-' + i))}));
})();
let gFilter = 'all';
$('#gChips').innerHTML = [['all','الكل'], ...Object.entries(GROUPS)].map(([k,v]) => `<button aria-pressed="${k==='all'}" data-g="${k}">${v}</button>`).join('');
$('#gChips').addEventListener('click', e => { const b = e.target.closest('button'); if(!b) return; gFilter = b.dataset.g; [...$('#gChips').children].forEach(x => x.setAttribute('aria-pressed', x === b)); runSearch(); });
let HITS = [];
function runSearch(){
  const q = $('#gq').value.trim(), ts = tokens(q), box = $('#gRes');
  if(!ts.length){ box.innerHTML = '<p class="tip">ابحث بأي كلمة، بتشكيل أو بدونه، وبالهمزة أو بدونها. أمثلة: «طواف»، «الحائض»، «ميقات مصر»، «سيد الاستغفار»، «الكهف».</p>'; return; }
  const pool = INDEX.filter(it => gFilter === 'all' || it.type === gFilter);
  const rank = it => { const t = norm(it.title), all = norm(it.title + ' ' + it.body); return ts.filter(x => all.includes(x)).length * 4 + ts.filter(x => t.includes(x)).length * 3 + (t.startsWith(ts[0]) ? 2 : 0); };
  HITS = pool.filter(it => matches(it.title + ' ' + it.body, ts));
  let partial = false;
  if(!HITS.length && ts.length > 1){ HITS = pool.filter(it => { const h = norm(it.title + ' ' + it.body); return ts.some(x => h.includes(x)); }); partial = HITS.length > 0; }
  HITS = HITS.map(it => ({it, score: rank(it)})).sort((a,b) => b.score - a.score);
  let html = '';
  Object.keys(GROUPS).forEach(g => {
    const list = HITS.filter(h => h.it.type === g); if(!list.length) return;
    const lim = gFilter === 'all' ? 6 : 50;
    html += `<div class="grp">${GROUPS[g]} — ${ar(list.length)}</div>` + list.slice(0, lim).map(h => `<button class="hit" data-k="${HITS.indexOf(h)}"><span class="ht">${hl(h.it.title, q)}</span><span class="hs">${hl(h.it.body.slice(0, 220), q)}</span></button>`).join('')
      + (list.length > lim ? `<button class="btn" data-more="${g}" style="margin-bottom:.4rem">عرض كل نتائج ${GROUPS[g]}</button>` : '');
  });
  html += `<div class="grp">آيات القرآن</div><button class="btn primary" id="gAyah">ابحث عن «${esc(q)}» في آيات القرآن</button><div class="aresults" id="gAyahRes" style="margin-top:.6rem"></div>`;
  box.innerHTML = (partial ? '<p class="tip">لا توجد نتيجة فيها كل الكلمات معًا؛ هذه نتائج فيها بعضها.</p>' : '') + (HITS.length ? '' : '<p class="sempty">لا نتائج في محتوى الموقع. جرّب كلمة أخرى أو ابحث في الآيات بالأسفل.</p>') + html;
}
$('#gq').addEventListener('input', runSearch);
$('#gRes').addEventListener('click', e => {
  const more = e.target.closest('[data-more]');
  if(more){ $(`#gChips [data-g="${more.dataset.more}"]`).click(); return; }
  if(e.target.closest('#gAyah')){ ayahSearch($('#gq').value, $('#gAyahRes')); return; }
  const a = e.target.closest('.ahit'); if(a){ closeSearch(); openSurah(+a.dataset.s, +a.dataset.a); return; }
  if(e.target.closest('[data-close]')){ $('#gAyahRes').classList.remove('open'); return; }
  const h = e.target.closest('.hit'); if(h){ const it = HITS[+h.dataset.k].it; closeSearch(); it.go(); }
});
function openSearch(){ $('#searchOv').classList.add('open'); document.body.style.overflow = 'hidden'; runSearch(); setTimeout(() => $('#gq').focus(), 20); }
function closeSearch(){ $('#searchOv').classList.remove('open'); document.body.style.overflow = ''; }
$('#openSearch').onclick = openSearch;
$('#gClose').onclick = closeSearch;
$('#searchOv').addEventListener('click', e => { if(e.target.id === 'searchOv') closeSearch(); });
document.addEventListener('keydown', e => {
  if(e.key === 'Escape' && $('#searchOv').classList.contains('open')) closeSearch();
  if((e.key === '/' || (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey))) && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)){ e.preventDefault(); openSearch(); }
});

/* ---------- تمييز القسم الحالي ---------- */
const links = [...document.querySelectorAll('nav.sections a')];
const io = new IntersectionObserver(es => es.forEach(en => { if(en.isIntersecting){ links.forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#'+en.target.id)); } }), {rootMargin:'-45% 0px -50% 0px'});
document.querySelectorAll('section.block').forEach(s => io.observe(s));

loadSurahs(); loadReciters();

/* ===================== الإصدار ٣ ===================== */

/* ---------- آخر موضع وحجم الخط والتفسير ---------- */
const mmss = s => arD(Math.floor(s / 60)) + ':' + arD(String(Math.floor(s % 60)).padStart(2, '0'));
function setLast(n, sn, page){
  sn = sn || current; const l = store.get('zad-last', null);
  if(l && l.s === sn && l.a === n) return;
  store.set('zad-last', {s:sn, a:n, name:sName(sn), page:page || 0, ts:Date.now()});
  updateContinue();
}
function setMark(n, sn){
  sn = sn || current; MARK = {s:sn, a:n, name:sName(sn)}; store.set('zad-mark', MARK);
  document.querySelectorAll('.mushaf .aya.bm').forEach(e => e.classList.remove('bm'));
  const el = aEl(n, sn); if(el) el.classList.add('bm');
  updateContinue();
}
function updateContinue(){
  const l = store.get('zad-last', null), L = store.get('zad-listen', null), m = MARK;
  const row = (id, on, txt) => { const el = $(id); el.hidden = !on; if(on) el.querySelector('span').textContent = txt; };
  row('#cRead', !!l, l ? `آخر قراءة: سورة ${l.name} — الآية ${ar(l.a)}` + (l.page ? ` (صفحة ${ar(l.page)})` : '') : '');
  row('#cListen', !!L, L ? `آخر استماع: سورة ${L.name}` + (L.mode === 'ayah' ? ` — الآية ${ar(L.a)}` : ` — عند الدقيقة ${mmss(L.t || 0)}`) + (L.recName ? ` — ${L.recName}` : '') : '');
  row('#cMark', !!m, m ? `علامتك: سورة ${m.name} — الآية ${ar(m.a)}` : '');
  $('#cont').classList.toggle('show', !!(l || L || m));
  const hc = $('#heroCont'); hc.hidden = !(l || L);
  if(l) hc.textContent = `كمّل القراءة من حيث وقفت: سورة ${l.name} — الآية ${ar(l.a)}`;
  else if(L) hc.textContent = `كمّل الاستماع من حيث وقفت: سورة ${L.name}`;
}
$('#cRead').querySelector('button').onclick = () => { const l = store.get('zad-last', null); if(l) openSurah(l.s, l.a); };
$('#cListen').querySelector('button').onclick = () => resumeListen();
$('#cMark').querySelector('button').onclick = () => { if(MARK) openSurah(MARK.s, MARK.a); };
$('#heroCont').onclick = () => { const l = store.get('zad-last', null); if(l) openSurah(l.s, l.a); else resumeListen(); };
updateContinue();

let QS = store.get('zad-qs', 1);
const applyQS = () => document.documentElement.style.setProperty('--qscale', QS);
applyQS();
$('#fontUp').onclick = () => { QS = Math.min(1.8, +(QS + .1).toFixed(1)); store.set('zad-qs', QS); applyQS(); };
$('#fontDown').onclick = () => { QS = Math.max(.8, +(QS - .1).toFixed(1)); store.set('zad-qs', QS); applyQS(); };
$('#tafsirBtn').setAttribute('aria-pressed', TAFSIR);
$('#tafsirBtn').onclick = () => { TAFSIR = !TAFSIR; store.set('zad-tafsir', TAFSIR); $('#tafsirBtn').setAttribute('aria-pressed', TAFSIR); $('#tafsirSel').hidden = !TAFSIR; if(TAFSIR && typeof VIEW !== 'undefined' && VIEW === 'page') setView('ayat'); else if(CUR_AYAHS.length) renderMushaf(); };

/* ---------- قراء الآيات ---------- */
const AYAH_FALLBACK = [['ar.alafasy','مشاري العفاسي'],['ar.husary','محمود خليل الحصري'],['ar.minshawi','محمد صديق المنشاوي'],['ar.abdulbasitmurattal','عبد الباسط عبد الصمد'],['ar.mahermuaiqly','ماهر المعيقلي'],['ar.abdurrahmaansudais','عبد الرحمن السديس'],['ar.ahmedajamy','أحمد العجمي'],['ar.muhammadayyoub','محمد أيوب'],['ar.hudhaify','علي الحذيفي'],['ar.shaatree','أبو بكر الشاطري']];
(async function loadAyahEds(){
  let list;
  try{
    const j = await fetchJSON(`${API_Q}/edition?format=audio&type=versebyverse`);
    list = j.data.filter(e => e.language === 'ar').map(e => [e.identifier, e.name]);
    if(!list.length) throw 0;
  }catch(e){ list = AYAH_FALLBACK; }
  $('#ayahReciter').innerHTML = list.map(([id,n]) => `<option value="${id}">${esc(n)}</option>`).join('');
  const saved = store.get('zad-ayahrec', 'ar.alafasy');
  $('#ayahReciter').value = list.some(x => x[0] === saved) ? saved : list[0][0];
})();
$('#ayahReciter').onchange = () => { store.set('zad-ayahrec', $('#ayahReciter').value); const playing = !$('#rAudio').paused; const a = CUR_AYAHS[ayahIdx]; setAudio(playing, a ? a.n : 1); };
syncModeUI();

/* ---------- قائمة خيارات الآية ---------- */
let SHEET_A = null;
const sName = n => SURAHS[n-1] ? cleanName(SURAHS[n-1].name) : '';
$('#rText').addEventListener('click', e => {
  const el = e.target.closest('.aya'); if(!el) return;
  if($('#rText').classList.contains('hidetext') && !el.classList.contains('reveal')){ el.classList.add('reveal'); return; }
  const sn = +el.dataset.s, n = +el.dataset.n;
  const pool = (typeof VIEW !== 'undefined' && VIEW === 'page') ? PAGE_AYAHS : CUR_AYAHS;
  SHEET_A = pool.find(a => a.s === sn && a.n === n); if(!SHEET_A) return;
  $('#shTitle').textContent = `سورة ${sName(sn)} — الآية ${ar(n)}`;
  $('#shPrev').textContent = SHEET_A.t;
  $('#sheet').classList.add('open');
});
const closeSheet = () => $('#sheet').classList.remove('open');
$('#shClose').onclick = closeSheet;
$('#shPlay').onclick = async () => {
  if(!SHEET_A) return; const a = SHEET_A; closeSheet();
  playMode = 'ayah'; store.set('zad-mode','ayah');
  if(a.s !== current) await ensureSurah(a.s);
  setAudio(true, a.n);
};
$('#shMark').onclick = () => { if(!SHEET_A) return; setMark(SHEET_A.n, SHEET_A.s); toast('وُضعت علامتك هنا، وتجدها في أعلى قسم القرآن'); closeSheet(); };
$('#shCopy').onclick = async () => {
  if(!SHEET_A) return;
  try{ await navigator.clipboard.writeText(`﴿${SHEET_A.t}﴾ [${sName(SHEET_A.s)}: ${SHEET_A.n}]`); toast('نُسخ نص الآية'); closeSheet(); }
  catch(e){ toast('تعذر النسخ على هذا المتصفح'); }
};
$('#shShare').onclick = () => { if(!SHEET_A) return; shareImage({text:`﴿${SHEET_A.t}﴾`, source:`سورة ${sName(SHEET_A.s)} — الآية ${ar(SHEET_A.n)}`, quran:true}); };
document.addEventListener('keydown', e => { if(e.key === 'Escape') closeSheet(); });

/* ---------- المشاركة كصورة ---------- */
async function shareImage({text, source, quran, head}){
  const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const fam = quran ? '"Amiri Quran", "Amiri", serif' : '"Amiri", serif';
  try{ await Promise.all([document.fonts.load('60px "Amiri Quran"'), document.fonts.load('60px "Amiri"'), document.fonts.load('700 40px "Amiri"')]); }catch(e){}
  const CV = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  x.fillStyle = CV('--hero') || '#17171A'; x.fillRect(0, 0, W, H);
  x.strokeStyle = 'rgba(232,212,154,.07)'; x.lineWidth = 2;
  for(let i = 0; i < W; i += 90) for(let j = 0; j < H; j += 90){ x.beginPath(); x.moveTo(i+45,j+8); x.lineTo(i+82,j+45); x.lineTo(i+45,j+82); x.lineTo(i+8,j+45); x.closePath(); x.stroke(); }
  x.strokeStyle = CV('--hero-line') || '#B9964A'; x.lineWidth = 4; x.strokeRect(50, 50, W-100, H-100); x.lineWidth = 1.5; x.strokeRect(66, 66, W-132, H-132);
  x.fillStyle = CV('--band1') || '#1F1E1C'; x.fillRect(68, 140, W-136, 92); x.fillStyle = CV('--hero-line') || '#C9A24E'; x.fillRect(68, 140, W-136, 3); x.fillRect(68, 229, W-136, 3);
  x.direction = 'rtl'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = CV('--hero-accent') || '#D9BC72'; x.font = '44px "Amiri", serif'; x.fillText(head || (quran ? 'قال الله تعالى' : 'قال رسول الله ﷺ'), W/2, 188);
  const maxW = W - 220, top0 = 290, maxH = H - 600;
  const wrap = sz => { x.font = `${sz}px ${fam}`; const ls = []; let cur = ''; for(const w of text.split(/\s+/)){ const t = cur ? cur + ' ' + w : w; if(x.measureText(t).width > maxW && cur){ ls.push(cur); cur = w; } else cur = t; } if(cur) ls.push(cur); return ls; };
  let size = 78, lines;
  for(;;){ lines = wrap(size); if(lines.length * size * 1.9 <= maxH || size <= 30) break; size -= 4; }
  const lh = size * 1.9, y0 = top0 + (maxH - lines.length * lh) / 2 + lh / 2;
  x.fillStyle = CV('--hero-ink') || '#EFE6CF'; x.font = `${size}px ${fam}`;
  lines.forEach((l, i) => x.fillText(l, W/2, y0 + i * lh));
  x.fillStyle = CV('--hero-muted') || '#BDB49C'; x.font = '38px "Amiri", serif'; x.fillText(source, W/2, H - 240);
  x.fillStyle = CV('--hero-line') || '#C9A24E'; x.fillRect(W/2 - 60, H - 196, 120, 2);
  x.font = '700 40px "Amiri", serif'; x.fillText('زاد المسلم', W/2, H - 145);
  const blob = await new Promise(r => c.toBlob(r, 'image/png'));
  const file = new File([blob], 'zad-almuslim.png', {type:'image/png'});
  if(navigator.canShare && navigator.canShare({files:[file]})){
    try{ await navigator.share({files:[file], title:'زاد المسلم'}); return; }catch(e){ if(e.name === 'AbortError') return; }
  }
  saveBlob(blob, 'zad-almuslim.png');
}
$('#hdShare').onclick = () => shareImage({text:'«' + hd[0] + '»', source:hsrc(hd[1])});
$('#hlist').addEventListener('click', e => { const b = e.target.closest('[data-h]'); if(!b) return; const h = HADITH[+b.dataset.h]; shareImage({text:'«' + h[0] + '»', source:hsrc(h[1])}); });

/* ---------- خطة الختمة ---------- */
const PAGES = 604, DAY = 864e5;
const today0 = () => { const d = new Date(); d.setHours(0,0,0,0); return d; };
function renderKhatma(){
  const k = store.get('zad-khatma', null), box = $('#khatma');
  if(!k){
    box.innerHTML = `<h3>خطة الختمة</h3><p class="small" style="margin-top:0">اختر المدة، ونقسّم لك المصحف (٦٠٤ صفحات) على الأيام، ونتابع معك التقدم.</p>
      <div class="notify"><select id="kDays" aria-label="مدة الختمة">${[7,10,15,20,30,60].map(d => `<option value="${d}" ${d===30?'selected':''}>في ${ar(d)} يومًا</option>`).join('')}</select>
      <button class="btn primary" id="kStart">ابدأ الختمة</button></div>`;
    $('#kStart').onclick = () => { store.set('zad-khatma', {days:+$('#kDays').value, start:today0().getTime(), done:0}); renderKhatma(); };
    return;
  }
  const daily = Math.ceil(PAGES / k.days);
  const day = Math.max(1, Math.floor((today0() - k.start) / DAY) + 1);
  const expected = Math.min(PAGES, day * daily);
  const pct = Math.round(k.done / PAGES * 100);
  if(k.done >= PAGES){
    box.innerHTML = `<h3>خطة الختمة</h3><p class="lapmsg">ختمت القرآن الكريم، تقبّل الله منك.</p><div class="pbar"><i style="width:100%"></i></div><button class="btn primary" id="kNew">ابدأ ختمة جديدة</button>`;
    $('#kNew').onclick = () => { store.set('zad-khatma', null); renderKhatma(); }; return;
  }
  const from = k.done + 1, to = Math.min(PAGES, k.done + daily);
  const status = k.done >= expected ? 'أنت على الموعد، بارك الله فيك.' : `متأخر ${ar(expected - k.done)} صفحة عن الخطة.`;
  box.innerHTML = `<h3>خطة الختمة</h3>
    <p class="small" style="margin:0">اليوم ${ar(Math.min(day, k.days))} من ${ar(k.days)} — ${ar(daily)} صفحة يوميًا</p>
    <div class="pbar"><i style="width:${pct}%"></i></div>
    <p style="margin:.2rem 0">قرأت ${ar(k.done)} صفحة من ${ar(PAGES)} (${ar(pct)}٪). ${status}</p>
    <p style="margin:.2rem 0 .8rem"><b>وردك التالي:</b> من صفحة ${ar(from)} إلى ${ar(to)}</p>
    <div class="hactions"><button class="btn primary" id="kOpen">افتح وردي</button><button class="btn" id="kDone">أتممت الورد</button><button class="btn" id="kUndo">تراجع</button><button class="btn" id="kStop">إلغاء الخطة</button></div>
    <p class="small" id="kHint"></p>`;
  $('#kOpen').onclick = async () => {
    $('#kHint').textContent = 'جارٍ فتح الورد…';
    try{ const j = await fetchJSON(`${API_Q}/page/${from}/quran-uthmani`); const a = j.data.ayahs[0]; $('#kHint').textContent = ''; openSurah(a.surah.number, a.numberInSurah); }
    catch(e){ $('#kHint').textContent = 'تعذر فتح الورد الآن. تأكد من الاتصال.'; }
  };
  $('#kDone').onclick = () => { k.done = to; store.set('zad-khatma', k); renderKhatma(); };
  $('#kUndo').onclick = () => { k.done = Math.max(0, k.done - daily); store.set('zad-khatma', k); renderKhatma(); };
  $('#kStop').onclick = () => { if(confirm('إلغاء خطة الختمة الحالية؟')){ store.set('zad-khatma', null); renderKhatma(); } };
}
renderKhatma();

/* ---------- الحفظ بدون إنترنت ---------- */
function savedList(){ return store.get('zad-saved', []); }
function renderSaved(){
  const l = savedList();
  $('#olist').innerHTML = l.length ? l.map((x,i) => `<li><span>${esc(x.label)}</span><button data-del="${i}">حذف</button></li>`).join('') : '<li class="small">لا توجد تلاوات محفوظة بعد.</li>';
}
$('#olist').addEventListener('click', async e => {
  const b = e.target.closest('[data-del]'); if(!b) return;
  const l = savedList(), it = l[+b.dataset.del];
  try{ await (await caches.open('zad-audio')).delete(it.url); }catch(err){}
  l.splice(+b.dataset.del, 1); store.set('zad-saved', l); renderSaved();
});
renderSaved();
const NO_CACHE_MSG = 'الحفظ بدون نت يعمل بعد رفع الموقع على رابط https مثل GitHub Pages.';
$('#saveOff').onclick = async () => {
  if(!HAS_CACHE){ $('#aHint').textContent = NO_CACHE_MSG; return; }
  const r = curReciter(), s = SURAHS[current-1], url = surahUrl(); if(!r || !s || !url) return;
  if(r.list && !r.list.has(current)){ $('#aHint').textContent = 'هذه السورة غير متاحة لهذا القارئ.'; return; }
  const btn = $('#saveOff'), lbl = btn.querySelector('span'); btn.disabled = true; lbl.textContent = 'جارٍ الحفظ…';
  try{
    const cache = await caches.open('zad-audio');
    let res; try{ res = await fetch(url, {mode:'cors'}); if(!res.ok) throw 0; }catch(e){ res = await fetch(url, {mode:'no-cors'}); }
    await cache.put(url, res);
    await fetchJSON(textUrl(current)).catch(()=>{});
    const l = savedList().filter(x => x.url !== url); l.push({url, label:`سورة ${cleanName(s.name)} — ${r.name}`}); store.set('zad-saved', l);
    renderSaved(); $('#aHint').textContent = 'حُفظت التلاوة، وتقدر تسمعها بدون إنترنت.';
  }catch(e){ $('#aHint').textContent = 'تعذر الحفظ الآن. تأكد من الاتصال ومن وجود مساحة كافية.'; }
  btn.disabled = false; lbl.textContent = 'حفظ للاستماع بدون نت';
};
$('#saveAllText').onclick = async () => {
  if(!HAS_CACHE){ $('#saveAllHint').textContent = NO_CACHE_MSG; return; }
  const btn = $('#saveAllText'); btn.disabled = true; let fail = 0;
  for(let n = 1; n <= 114; n++){
    $('#saveAllHint').textContent = `جارٍ الحفظ: ${ar(n)} من ١١٤…`;
    try{ await fetchJSON(textUrl(n)); }catch(e){ fail++; }
  }
  btn.disabled = false;
  $('#saveAllHint').textContent = fail ? `حُفظت ${ar(114 - fail)} سورة، وتعذر ${ar(fail)}. اضغط مرة أخرى لإكمال الباقي.` : 'حُفظ نص القرآن كاملًا مع التفسير، ويعمل الآن بدون إنترنت.';
  if(!fail) store.set('zad-alltext', true);
};
if(store.get('zad-alltext', false)) $('#saveAllHint').textContent = 'نص القرآن كاملًا محفوظ على هذا الجهاز.';

/* ---------- رمضان ويوم عرفة ---------- */
function hijri(d){
  const p = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {day:'numeric', month:'numeric', year:'numeric'}).formatToParts(d);
  const g = t => parseInt(p.find(x => x.type === t).value, 10);
  return {d:g('day'), m:g('month'), y:g('year')};
}
function untilHijri(m, d){
  const t0 = today0();
  for(let i = 0; i < 400; i++){ const t = new Date(t0.getFullYear(), t0.getMonth(), t0.getDate() + i, 12); const h = hijri(t); if(h.m === m && h.d === d) return {i, h}; }
  return null;
}
(function renderSeasons(){
  try{
    const now = hijri(new Date(new Date().setHours(12))), out = [];
    if(now.m === 9) out.push(`نحن في رمضان — اليوم <b>${ar(now.d)}</b>`);
    else { const r = untilHijri(9, 1); if(r) out.push(r.i === 0 ? 'اليوم أول رمضان' : `رمضان بعد <b>${daysAr(r.i)}</b>`); }
    if(now.m === 12 && now.d === 9) out.push('<b>اليوم يوم عرفة</b>');
    else { const a = untilHijri(12, 9); if(a) out.push(`يوم عرفة بعد <b>${daysAr(a.i)}</b>`); }
    $('#seasons').insertAdjacentHTML('afterbegin', out.map(x => `<span title="حسب تقويم أم القرى، وقد يختلف يومًا حسب رؤية الهلال">${x}</span>`).join(''));
  }catch(e){}
})();

/* ---------- الأذان والتنبيهات (الإصدار ٨) ---------- */
const NOTI = Object.assign({on:false, lead:0, p:['Fajr','Dhuhr','Asr','Maghrib','Isha'], dua:false}, store.get('zad-noti', {}));
if(store.get('zad-noti-v8', false) !== true){ NOTI.lead = 0; store.set('zad-noti-v8', true); store.set('zad-noti', NOTI); }
let notified = store.get('zad-notified', '');
const saveNoti = () => store.set('zad-noti', NOTI);
$('#notifyOn').checked = NOTI.on && 'Notification' in window && Notification.permission === 'granted';
$('#notifyLead').value = NOTI.lead;
$('#notifyLead').onchange = e => { NOTI.lead = +e.target.value; saveNoti(); };
$('#duaAfter').checked = !!NOTI.dua;
$('#duaAfter').onchange = e => { NOTI.dua = e.target.checked; saveNoti(); };
$('#pChk').innerHTML = [['Fajr','الفجر'],['Dhuhr','الظهر'],['Asr','العصر'],['Maghrib','المغرب'],['Isha','العشاء']].map(([k,n]) => `<label><input type="checkbox" value="${k}" ${NOTI.p.includes(k) ? 'checked' : ''}> ${n}</label>`).join('');
$('#pChk').onchange = () => { NOTI.p = [...$('#pChk').querySelectorAll('input:checked')].map(i => i.value); saveNoti(); };
$('#notifyOn').onchange = async e => {
  if(e.target.checked){
    unlockAudio();
    if('Notification' in window && Notification.permission !== 'granted'){
      const perm = await Notification.requestPermission();
      if(perm !== 'granted') $('#notifyHint').textContent = 'سيعمل صوت الأذان والموقع مفتوح، لكن الإشعارات غير مسموحة. فعّلها من إعدادات المتصفح للموقع لتظهر على الشاشة.';
    }
    if('Notification' in window && Notification.permission === 'granted') $('#notifyHint').textContent = 'تم التفعيل. يعمل الأذان والموقع مفتوح. لو قفلت الشاشة أو المتصفح قد يوقفه الهاتف، والأضمن وقتها تقويم موبايلك.';
    cacheAdhan();
  }
  NOTI.on = e.target.checked; saveNoti();
};
function beep(){
  try{
    const A = new (window.AudioContext || window.webkitAudioContext)();
    [0, .35, .7].forEach((t, i) => { const o = A.createOscillator(), g = A.createGain(); o.frequency.value = [660, 784, 988][i]; g.gain.setValueAtTime(.0001, A.currentTime + t); g.gain.exponentialRampToValueAtTime(.25, A.currentTime + t + .05); g.gain.exponentialRampToValueAtTime(.0001, A.currentTime + t + .32); o.connect(g).connect(A.destination); o.start(A.currentTime + t); o.stop(A.currentTime + t + .35); });
  }catch(e){}
}
// sound: 'beep' | 'adhan' | {fajr:true}
async function fireNotify(title, body, sound){
  if(sound && sound.adhan) playAlert(sound.fajr); else beep();
  navigator.vibrate && navigator.vibrate([200,100,200]);
  if(!('Notification' in window) || Notification.permission !== 'granted') return;
  try{
    const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
    if(reg){ await reg.showNotification(title, {body, icon:'icon-192.png', badge:'icon-192.png', lang:'ar', dir:'rtl', tag:'zad-adhan', renotify:true, requireInteraction:!!(sound && sound.adhan)}); return; }
    new Notification(title, {body, icon:'icon-192.png', lang:'ar', dir:'rtl'});
  }catch(e){}
}
let prevNx = null;
function notifyCheck(nx, diff){
  const was = prevNx; prevNx = {k:nx.k, n:nx.n, diff};
  if(!NOTI.on) return;
  const day = new Date().toDateString(), where = PLACE ? `حسب مواقيت ${PLACE}` : 'زاد المسلم';
  const once = key => { if(notified === key || store.get('zad-notified', '') === key) return false; notified = key; store.set('zad-notified', key); return true; };
  const atAdhan = p => { if(NOTI.p.includes(p.k) && once(day + 'at' + p.k)) fireNotify(`حان الآن موعد أذان ${p.n}`, where + (p.k === 'Isha' && typeof tomorrowNote === 'function' ? tomorrowNote() : ''), {adhan:true, fajr:p.k === 'Fajr'}); };
  if(diff <= 3) atAdhan(nx);
  else if(was && was.k !== nx.k && was.diff <= 150) atAdhan(was);
  else if(NOTI.lead && NOTI.p.includes(nx.k) && diff <= NOTI.lead * 60 && diff > NOTI.lead * 60 - 120 && once(day + 'pre' + nx.k + NOTI.lead))
    fireNotify(`أذان ${nx.n} بعد ${ar(Math.round(diff / 60))} دقيقة`, where);
}
$('#notifyTest').onclick = async () => {
  unlockAudio();
  if('Notification' in window && Notification.permission === 'default') await Notification.requestPermission();
  fireNotify('تجربة الأذان', 'هكذا سيصلك الإشعار عند كل صلاة.', {adhan:true});
};

/* ---------- حاسبة الزكاة ---------- */
const num = id => { const v = String($(id).value || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[٬,\s]/g, '').replace('٫', '.'); return Math.max(0, parseFloat(v) || 0); };
const money = v => v.toLocaleString('ar-EG', {maximumFractionDigits:2});
function calcZakat(){
  const price = num('#zGold'), cur = $('#zCur').value.trim(), worn = $('#zWornOn').checked;
  $('#zWornBox').hidden = !worn;
  const g24 = num('#zSaved') * (+$('#zSavedK').value) / 24 + (worn ? num('#zWorn') * (+$('#zWornK').value) / 24 : 0);
  const goldV = g24 * price, cash = num('#zCash'), trade = num('#zTrade'), recv = num('#zRecv'), debt = num('#zDebt');
  const total = cash + goldV + trade + recv - debt, nisab = 85 * price, box = $('#zres');
  if(!price){ box.innerHTML = 'أدخل سعر جرام الذهب عيار ٢٤ اليوم أولًا، لنحسب النصاب.'; return; }
  const rows = `<table><tr><td>النقود والمدخرات</td><td>${money(cash)} ${cur}</td></tr><tr><td>قيمة الذهب (${money(g24)} جرام عيار ٢٤)</td><td>${money(goldV)} ${cur}</td></tr><tr><td>عروض التجارة والديون المرجوّة</td><td>${money(trade + recv)} ${cur}</td></tr><tr><td>يُخصم: ديون حالّة عليك</td><td>${money(debt)} ${cur}</td></tr><tr><td>صافي المال</td><td>${money(total)} ${cur}</td></tr><tr><td>النصاب (٨٥ جرام ذهب عيار ٢٤)</td><td>${money(nisab)} ${cur}</td></tr></table>`;
  if(total <= 0){ box.innerHTML = 'أدخل أموالك لنحسب الزكاة.'; return; }
  box.innerHTML = total < nisab
    ? `<div>مالك لم يبلغ النصاب، فلا زكاة عليك فيه الآن.</div>${rows}`
    : `<div>الزكاة الواجبة عليك</div><div class="big">${money(total * .025)} ${cur}</div>${g24 ? `<div class="small">أو ما يعادل ${money(g24 * .025)} جرام ذهب عيار ٢٤ عن الذهب وحده</div>` : ''}${rows}`;
}
$('#zform').addEventListener('input', calcZakat); $('#zform').addEventListener('change', calcZakat);
calcZakat();

/* ---------- أسماء الله الحسنى ---------- */
const ASMA = [['الله','الاسم الجامع لصفات الكمال، المعبود بحق'],['الرحمن','ذو الرحمة الواسعة التي وسعت كل الخلق'],['الرحيم','الراحم لعباده المؤمنين في الدنيا والآخرة'],['الملك','المالك لكل شيء، المتصرف فيه بلا منازع'],['القدوس','المنزّه عن كل نقص وعيب'],['السلام','السالم من كل آفة، ومنه السلامة لعباده'],['المؤمن','المصدّق رسله بالآيات، المؤمّن عباده من الظلم'],['المهيمن','الرقيب الحافظ القائم على خلقه'],['العزيز','الغالب الذي لا يُغلب'],['الجبار','الذي يجبر كسر عباده، ونفذت مشيئته في خلقه'],['المتكبر','المتعالي عن صفات الخلق، صاحب الكبرياء'],['الخالق','الموجد للأشياء من العدم'],['البارئ','الذي برأ الخلق مميزًا بعضه عن بعض'],['المصور','الذي صوّر المخلوقات على صور مختلفة'],['الغفار','كثير المغفرة لذنوب عباده'],['القهار','الذي قهر كل شيء وخضع له كل شيء'],['الوهاب','كثير العطايا بلا عوض ولا سؤال'],['الرزاق','المتكفل بأرزاق جميع الخلق'],['الفتاح','الذي يفتح أبواب الرحمة والرزق، ويحكم بين عباده'],['العليم','الذي أحاط علمه بكل شيء'],['القابض','الذي يقبض الرزق والأرواح بحكمته'],['الباسط','الذي يبسط الرزق لمن يشاء برحمته'],['الخافض','الذي يخفض الجبارين والمتكبرين'],['الرافع','الذي يرفع أولياءه بالطاعة'],['المعز','الذي يهب العزة لمن يشاء'],['المذل','الذي يذل من يشاء من أعدائه'],['السميع','الذي يسمع كل صوت مهما خفي'],['البصير','الذي يرى كل شيء ظاهرًا وباطنًا'],['الحكم','الحاكم بين عباده بالعدل'],['العدل','الذي لا يظلم مثقال ذرة'],['اللطيف','العالم بدقائق الأمور، الرفيق بعباده'],['الخبير','العالم ببواطن الأشياء وخفاياها'],['الحليم','الذي لا يعجل بالعقوبة مع القدرة'],['العظيم','ذو العظمة والجلال في ذاته وصفاته'],['الغفور','الساتر للذنوب المتجاوز عنها'],['الشكور','الذي يثيب على القليل من العمل بالكثير'],['العلي','العالي فوق خلقه ذاتًا وقدرًا وقهرًا'],['الكبير','الأكبر من كل شيء'],['الحفيظ','الحافظ لكل شيء، الحافظ لعباده'],['المقيت','المتكفل بأقوات الخلق، المقتدر عليهم'],['الحسيب','الكافي عباده، والمحاسب لهم'],['الجليل','ذو الجلال والعظمة'],['الكريم','كثير الخير والعطاء'],['الرقيب','المطّلع على كل شيء، لا يغيب عنه شيء'],['المجيب','الذي يجيب دعاء من دعاه'],['الواسع','الواسع في علمه ورحمته وعطائه'],['الحكيم','الذي يضع الأشياء في مواضعها'],['الودود','المحب لأوليائه، المحبوب في قلوبهم'],['المجيد','الواسع الشرف والكرم'],['الباعث','الذي يبعث الخلق بعد الموت'],['الشهيد','الحاضر المطّلع على كل شيء'],['الحق','الثابت الذي لا شك فيه، وكل ما سواه زائل'],['الوكيل','الكافي المتكفل بأمور من توكل عليه'],['القوي','صاحب القوة التامة'],['المتين','الشديد القوة الذي لا يلحقه تعب'],['الولي','الناصر المتولي أمور عباده المؤمنين'],['الحميد','المحمود في ذاته وصفاته وأفعاله'],['المحصي','الذي أحصى كل شيء عددًا'],['المبدئ','الذي بدأ الخلق أول مرة'],['المعيد','الذي يعيد الخلق بعد فنائهم'],['المحيي','الذي يخلق الحياة ويحيي الموتى'],['المميت','مقدّر الموت على من يشاء'],['الحي','الدائم الحياة بلا بداية ولا نهاية'],['القيوم','القائم بنفسه، المقيم لغيره'],['الواجد','الغني الذي لا يعوزه شيء'],['الماجد','الواسع المجد والكرم'],['الواحد','المتفرد في ذاته وصفاته وأفعاله'],['الصمد','الذي تقصده الخلائق في حوائجها'],['القادر','الذي لا يعجزه شيء'],['المقتدر','التام القدرة على كل شيء'],['المقدم','الذي يقدّم من يشاء بحكمته'],['المؤخر','الذي يؤخر من يشاء بحكمته'],['الأول','الذي ليس قبله شيء'],['الآخر','الذي ليس بعده شيء'],['الظاهر','الذي ليس فوقه شيء'],['الباطن','الذي ليس دونه شيء'],['الوالي','المالك المدبّر لأمور الخلق'],['المتعالي','المنزّه عن صفات المخلوقين'],['البر','كثير الإحسان إلى عباده'],['التواب','الذي يقبل توبة عباده مرة بعد مرة'],['المنتقم','الذي يعاقب المصرّين على المعاصي بعدله'],['العفو','الذي يمحو السيئات ويتجاوز عنها'],['الرؤوف','شديد الرحمة بعباده'],['مالك الملك','المتصرف في ملكه كيف يشاء'],['ذو الجلال والإكرام','المستحق للتعظيم، المكرم لأوليائه'],['المقسط','العادل في حكمه'],['الجامع','الذي يجمع الخلائق ليوم الحساب'],['الغني','المستغني عن كل ما سواه'],['المغني','الذي يغني من يشاء من عباده'],['المانع','الذي يمنع ما يشاء بحكمته'],['الضار','المقدّر للضر على من يشاء بحكمته'],['النافع','الذي يوصل النفع إلى من يشاء'],['النور','منوّر السماوات والأرض، وهادي القلوب'],['الهادي','الذي يهدي عباده إلى الحق'],['البديع','الخالق على غير مثال سابق'],['الباقي','الدائم الذي لا يفنى'],['الوارث','الباقي بعد فناء الخلق'],['الرشيد','الذي يرشد خلقه إلى مصالحهم'],['الصبور','الذي لا يعجل بعقوبة العصاة']];
function renderAsma(q){
  const ts = tokens(q || '');
  const list = ASMA.map((a,i) => [...a, i]).filter(([n,m]) => !ts.length || matches(n + ' ' + m, ts));
  $('#asmaList').innerHTML = list.length ? list.map(([n,m,i]) => `<div id="as-${i}"><i>${ar(i+1)}</i><b>${hl(n, q || '')}</b><span>${hl(m, q || '')}</span></div>`).join('') : '<p class="muted">لا يوجد اسم مطابق.</p>';
}
$('#asmaFilter').addEventListener('input', e => renderAsma(e.target.value));
renderAsma('');
ASMA.forEach(([n,m],i) => INDEX.push({type:'asma', title:n, body:m, go:() => { $('#asmaFilter').value = ''; renderAsma(''); scrollToEl($('#as-' + i)); }}));
$('#gChips').innerHTML = [['all','الكل'], ...Object.entries(GROUPS)].map(([k,v]) => `<button aria-pressed="${k===gFilter}" data-g="${k}">${v}</button>`).join('');

/* ---------- التثبيت كتطبيق ---------- */
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; $('#installBtn').style.display = 'inline-flex'; });
$('#installBtn').onclick = async () => { if(!deferredPrompt) return; deferredPrompt.prompt(); await deferredPrompt.userChoice; deferredPrompt = null; $('#installBtn').style.display = 'none'; };
window.addEventListener('appinstalled', () => { $('#installBtn').style.display = 'none'; });
if(/iphone|ipad|ipod/i.test(navigator.userAgent) && !navigator.standalone) $('#iosHint').hidden = false;
if('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(()=>{});

/* ===================== الإصدار ٤ ===================== */
let toastT = null;
function toast(msg){ const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2400); }
const ICON_PLAY = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M17 5v14L6 12z"/></svg>';
const ICON_PAUSE = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>';

/* ---------- المظهر ---------- */
const THEMES = ['auto','light','dark'], THEME_N = {auto:'تلقائي حسب الجهاز', light:'فاتح', dark:'داكن'};
let THEME = store.get('zad-theme', 'auto');
function applyTheme(){
  if(THEME === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = THEME;
}

applyTheme();

/* ---------- السرعة ---------- */
let SPEED = store.get('zad-speed', 1);
$('#speed').value = String(SPEED);
const applySpeed = () => { const au = $('#rAudio'); au.defaultPlaybackRate = SPEED; au.playbackRate = SPEED; };
$('#speed').onchange = e => { SPEED = +e.target.value; store.set('zad-speed', SPEED); applySpeed(); };
['loadedmetadata','play'].forEach(ev => $('#rAudio').addEventListener(ev, applySpeed));

/* ---------- التفاسير ---------- */
const TAFSIR_FALLBACK = [['ar.muyassar','التفسير الميسر'],['ar.jalalayn','تفسير الجلالين'],['ar.qurtubi','تفسير القرطبي'],['ar.baghawi','تفسير البغوي'],['ar.waseet','التفسير الوسيط'],['ar.miqbas','تنوير المقباس (المنسوب لابن عباس)']];
const TAFSIR_NAMES = Object.fromEntries(TAFSIR_FALLBACK);
if(TAFSIR_NAMES[TAFSIR_ED]) TAFSIR_NAME = TAFSIR_NAMES[TAFSIR_ED];
(async function loadTafsirs(){
  let list;
  try{
    const j = await fetchJSON(`${API_Q}/edition?format=text&type=tafsir&language=ar`);
    list = j.data.map(e => [e.identifier, TAFSIR_NAMES[e.identifier] || e.name]); if(!list.length) throw 0;
  }catch(e){ list = TAFSIR_FALLBACK; }
  $('#tafsirSel').innerHTML = list.map(([id,n]) => `<option value="${id}">${esc(n)}</option>`).join('');
  if(!list.some(x => x[0] === TAFSIR_ED)){ TAFSIR_ED = list[0][0]; TAFSIR_NAME = list[0][1]; }
  $('#tafsirSel').value = TAFSIR_ED;
})();
$('#tafsirSel').hidden = !TAFSIR;
$('#tafsirSel').onchange = async e => {
  TAFSIR_ED = e.target.value; TAFSIR_NAME = e.target.selectedOptions[0].textContent;
  store.set('zad-tafsired', TAFSIR_ED); store.set('zad-tafsirname', TAFSIR_NAME);
  if(!current) return;
  toast('جارٍ تحميل ' + TAFSIR_NAME + '…');
  try{ CUR_AYAHS = await loadSurahData(current); renderMushaf(); }catch(err){ toast('تعذر تحميل هذا التفسير الآن'); }
};

/* ---------- صفحات المصحف ---------- */
const JUZ_PAGES = [1,22,42,62,82,102,121,142,162,182,201,222,242,262,282,302,322,342,362,382,402,422,442,462,482,502,522,542,562,582];
let VIEW = store.get('zad-view', 'ayat'), PAGE = 1, PAGE_AYAHS = [];
$('#juzSel').innerHTML += JUZ_PAGES.map((p,i) => `<option value="${p}">الجزء ${ar(i+1)}</option>`).join('');
async function openPage(p, focus){
  p = Math.min(604, Math.max(1, p)); PAGE = p;
  ['#pnav','#pnav2'].forEach(x => $(x).hidden = false);
  $('#rText').classList.remove('withtafsir');
  const info = `صفحة ${ar(p)} من ٦٠٤`;
  $('#pgInfo').textContent = info; $('#pgInfo2').textContent = info;
  try{
    let j = null, G = null;
    try{ [j, G] = await Promise.all([fetchJSON(`${API_Q}/page/${p}/quran-uthmani`), TAJ ? fetchJSON(`${API_Q}/page/${p}/quran-tajweed`).catch(() => null) : null]); }
    catch(e){ const L = await savedAyahs(); if(!L) throw e; PAGE_AYAHS = L.filter(a => a.page === p); if(!PAGE_AYAHS.length) throw e; }
    if(PAGE !== p) return;                                   // قلب المستخدم الصفحة قبل وصول الرد
    if(j) PAGE_AYAHS = j.data.ayahs.map((a,i) => { const st = a.numberInSurah === 1 && a.surah.number !== 1 && a.surah.number !== 9; const ga = G && G.data && G.data.ayahs[i]; return {s:a.surah.number, n:a.numberInSurah, juz:a.juz, page:p, sname:cleanName(a.surah.name), t: st ? stripBism(noBom(a.text)) : noBom(a.text), tj: ga ? tajHtml(ga.text, st) : ''}; });
    const f = PAGE_AYAHS[0];
    let html = `<div class="mpage"><div class="mhead"><span>سورة ${esc(f.sname)}</span><span>الجزء ${ar(f.juz)}</span></div><div>`;
    PAGE_AYAHS.forEach(a => {
      if(a.n === 1) html += `<span class="sband">سورة ${esc(a.sname)}</span>` + (a.s !== 1 && a.s !== 9 ? '<span class="bism">بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ</span>' : '');
      html += ayahSpan(a) + ' ';
    });
    html += `</div><div class="mfoot"><span><b>${ar(p)}</b></span></div></div>`;
    $('#rText').innerHTML = html;
    const i2 = `صفحة ${ar(p)} — الجزء ${ar(f.juz)}`; $('#pgInfo').textContent = i2; $('#pgInfo2').textContent = i2;
    if(playMode === 'ayah' && ayahIdx >= 0 && !$('#rAudio').paused){ const a = CUR_AYAHS[ayahIdx]; const el = a && aEl(a.n, a.s); if(el) el.classList.add('playing'); }
    if(focus){ const el = aEl(focus.n, focus.s); if(el){ el.scrollIntoView({block:'start'}); flash(el); } }
    store.set('zad-page', p);
    if(p < 604) fetchJSON(`${API_Q}/page/${p+1}/quran-uthmani`).catch(()=>{});
  }catch(e){ $('#rText').innerHTML = '<p class="err">تعذر تحميل الصفحة. تأكد من الاتصال، أو احفظ نص القرآن مسبقًا.</p>'; }
}
async function ensureSurah(n){
  if(current === n && CUR_AYAHS.length) return;
  current = n; ayahIdx = -1; setReaderHead(n);
  try{ CUR_AYAHS = await loadSurahData(n); }catch(e){ CUR_AYAHS = []; }
}
function setView(v){
  VIEW = v; store.set('zad-view', v);
  document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === v));
  if(v === 'page' && TAFSIR){ TAFSIR = false; store.set('zad-tafsir', false); $('#tafsirBtn').setAttribute('aria-pressed', false); $('#tafsirSel').hidden = true; }
  if(!CUR_AYAHS.length) return;
  if(v === 'page'){
    const a = (ayahIdx >= 0 && CUR_AYAHS[ayahIdx]) || CUR_AYAHS[0];
    openPage(a.page);
  } else {
    renderMushaf();
  }
}
document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => setView(b.dataset.view));
setView(VIEW);
const flip = (d, fromBottom) => { openPage(PAGE + d).then(() => { if(fromBottom) $('#reader').scrollIntoView({block:'start'}); }); };
$('#pnav').addEventListener('click', e => { const b = e.target.closest('[data-pg]'); if(b) flip(+b.dataset.pg, false); });
$('#pnav2').addEventListener('click', e => { const b = e.target.closest('[data-pg]'); if(b) flip(+b.dataset.pg, true); });
let tx = null, ty = null;
$('#rText').addEventListener('touchstart', e => { tx = e.touches[0].clientX; ty = e.touches[0].clientY; }, {passive:true});
$('#rText').addEventListener('touchend', e => {
  if(VIEW !== 'page' || tx === null) return;
  const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty; tx = null;
  if(Math.abs(dx) > 70 && Math.abs(dx) > 2 * Math.abs(dy)) flip(dx > 0 ? 1 : -1, true);
});
$('#juzSel').onchange = async e => {
  const p = +e.target.value; if(!p) return; e.target.value = '';
  setView('page'); $('#reader').classList.add('open');
  await openPage(p);
  const f = PAGE_AYAHS[0]; if(f){ await ensureSurah(f.s); setAudio(false, f.n); }
  $('#reader').scrollIntoView({block:'start'});
};

/* ---------- وضع الحفظ ---------- */
const HIFZ = {active:false, from:1, to:1, each:3, range:3, gap:1, rep:0, loop:0};
let wakeLock = null;
async function keepAwake(on){ try{ if(on && 'wakeLock' in navigator && !wakeLock){ wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => wakeLock = null); } else if(!on && wakeLock){ await wakeLock.release(); wakeLock = null; } }catch(e){} }
document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'visible' && HIFZ.active) keepAwake(true); });
$('#hifzBtn').onclick = () => {
  const open = $('#hifzBox').hidden; $('#hifzBox').hidden = !open; $('#hifzBtn').setAttribute('aria-pressed', open);
  if(open && CUR_AYAHS.length){ const L = CUR_AYAHS.length; $('#hFrom').max = L; $('#hTo').max = L; if(+$('#hTo').value <= 1 || +$('#hTo').value > L) $('#hTo').value = Math.min(L, 5); }
};
function hifzStatus(){
  if(!HIFZ.active) return;
  const a = CUR_AYAHS[ayahIdx];
  $('#hStatus').textContent = `الآية ${ar(a ? a.n : HIFZ.from)} — التكرار ${ar(HIFZ.rep + 1)} من ${ar(HIFZ.each)} — المقطع ${ar(HIFZ.loop + 1)}${HIFZ.range ? ' من ' + ar(HIFZ.range) : ''}`;
}
$('#hStart').onclick = () => {
  if(!CUR_AYAHS.length){ toast('افتح سورة أولًا'); return; }
  const L = CUR_AYAHS.length;
  let f = Math.max(1, Math.min(L, +$('#hFrom').value || 1)), t = Math.max(1, Math.min(L, +$('#hTo').value || f));
  if(t < f) [f, t] = [t, f];
  $('#hFrom').value = f; $('#hTo').value = t;
  Object.assign(HIFZ, {active:true, from:f, to:t, each:+$('#hEach').value, range:+$('#hRange').value, gap:+$('#hGap').value, rep:0, loop:0});
  playMode = 'ayah'; store.set('zad-mode', 'ayah');
  setAudio(true, f).then(hifzStatus);
  keepAwake(true);
};
function hifzStop(msg){ HIFZ.active = false; keepAwake(false); if(msg !== '') $('#hStatus').textContent = msg || 'توقف التكرار.'; }
$('#hStop').onclick = () => { $('#rAudio').pause(); hifzStop(); };
async function hifzNext(){
  const au = $('#rAudio'), a = CUR_AYAHS[ayahIdx]; if(!a){ hifzStop(); return; }
  HIFZ.rep++;
  let next = ayahIdx;
  if(HIFZ.rep >= HIFZ.each){
    HIFZ.rep = 0;
    if(a.n < HIFZ.to) next = ayahIdx + 1;
    else { HIFZ.loop++; if(HIFZ.range && HIFZ.loop >= HIFZ.range){ hifzStop('انتهى التكرار، بارك الله في حفظك.'); toast('انتهى التكرار'); return; } next = HIFZ.from - 1; }
  }
  hifzStatus();
  setTimeout(async () => {
    if(!HIFZ.active) return;
    try{
      const urls = await ayahUrls(current);
      if(next === ayahIdx){ au.currentTime = 0; } else { ayahIdx = next; au.src = urls[next]; }
      au.play().catch(()=>{});
      hifzStatus();
    }catch(e){ hifzStop('تعذر تحميل التلاوة. تأكد من الاتصال.'); }
  }, HIFZ.gap * 1000);
}
$('#hHide').onchange = e => { $('#rText').classList.toggle('hidetext', e.target.checked); document.querySelectorAll('.aya.reveal').forEach(x => x.classList.remove('reveal')); };

/* ---------- الإذاعات ---------- */
const radA = $('#radioAudio'), rA = $('#rAudio');
let RADIOS = [], RADIO_I = -1;
const RFEAT = ['القاهرة','تفسير','الرقية','العفاسي','عبدالباسط','عبد الباسط','المنشاوي','الحصري','السديس','الشريم','المعيقلي','الدوسري','الطبلاوي','البنا'];
async function loadRadios(){
  try{
    const j = await fetchJSON('https://mp3quran.net/api/v3/radios?language=ar');
    const rank = r => { const i = RFEAT.findIndex(f => r.name.includes(f)); return i < 0 ? 99 : i; };
    RADIOS = j.radios.filter(r => r.url).map(r => ({name:r.name.trim(), url:r.url})).sort((a,b) => rank(a) - rank(b) || a.name.localeCompare(b.name,'ar'));
    renderRadios('');
  }catch(e){ $('#radios').innerHTML = '<p class="err">تعذر تحميل الإذاعات. تأكد من الاتصال ثم <button class="btn" id="radioRetry">أعد المحاولة</button></p>'; $('#radioRetry').onclick = loadRadios; }
}
function renderRadios(q){
  const ts = tokens(q);
  const list = RADIOS.map((r,i) => ({...r, i})).filter(r => !ts.length || matches(r.name, ts));
  $('#radios').innerHTML = list.length ? list.map(r => `<button data-r="${r.i}" class="${r.i === RADIO_I ? 'on' : ''}"><span class="pi">${r.i === RADIO_I && !radA.paused ? ICON_PAUSE : ICON_PLAY}</span><span>${hl(r.name, q)}</span></button>`).join('') : '<p class="muted">لا توجد إذاعة بهذا الاسم.</p>';
}
$('#radioFilter').addEventListener('input', e => renderRadios(e.target.value));
$('#radios').addEventListener('click', e => {
  const b = e.target.closest('[data-r]'); if(!b) return;
  const i = +b.dataset.r;
  if(i === RADIO_I && !radA.paused){ radA.pause(); return; }
  playRadio(i);
});
function playRadio(i){
  const r = RADIOS[i]; if(!r) return;
  RADIO_I = i; radA.src = r.url; radA.play().catch(() => toast('تعذر تشغيل هذه الإذاعة الآن، جرّب غيرها'));
}
radA.addEventListener('error', () => { if(radA.getAttribute('src')) toast('تعذر تشغيل هذه الإذاعة الآن، جرّب غيرها'); });
['play','pause'].forEach(ev => radA.addEventListener(ev, () => renderRadios($('#radioFilter').value)));
loadRadios();

/* ---------- المشغل المصغّر وأزرار شاشة القفل ---------- */
let ACTIVE = null, playerSeen = false, radioSeen = false;
new IntersectionObserver(es => es.forEach(en => { playerSeen = en.isIntersecting; updateMini(); })).observe($('.player'));
new IntersectionObserver(es => es.forEach(en => { radioSeen = en.isIntersecting; updateMini(); })).observe($('#radios'));
function miniInfo(){
  if(ACTIVE === 'radio') return {t: RADIOS[RADIO_I] ? RADIOS[RADIO_I].name : 'إذاعة القرآن', s:'بث مباشر'};
  const a = (playMode === 'ayah' && CUR_AYAHS[ayahIdx]) ? ` — الآية ${ar(CUR_AYAHS[ayahIdx].n)}` : '';
  const rec = playMode === 'ayah' ? ($('#ayahReciter').selectedOptions[0] || {}).textContent : (curReciter() || {}).name;
  return {t: 'سورة ' + sName(current) + a, s: (rec || '') + (HIFZ.active ? ' — وضع الحفظ' : '')};
}
function activeAudio(){ return ACTIVE === 'radio' ? radA : rA; }
function updateMini(){
  const au = activeAudio();
  const visible = ACTIVE === 'radio' ? radioSeen : playerSeen;
  const show = !!ACTIVE && !!au.getAttribute('src') && !visible;
  $('#mini').hidden = !show; document.body.classList.toggle('has-mini', show);
  if(!ACTIVE) return;
  const i = miniInfo();
  $('#mTitle').textContent = i.t; $('#mSub').textContent = i.s;
  $('#mPlay').innerHTML = au.paused ? ICON_PLAY : ICON_PAUSE;
  $('#mNext').hidden = ACTIVE === 'radio' && RADIOS.length < 2;
  if('mediaSession' in navigator){
    try{
      navigator.mediaSession.metadata = new MediaMetadata({title:i.t, artist:i.s, album:'زاد المسلم', artwork:[{src:'icon-512.png', sizes:'512x512', type:'image/png'}]});
      navigator.mediaSession.playbackState = au.paused ? 'paused' : 'playing';
    }catch(e){}
  }
}
async function goNext(dir){
  if(ACTIVE === 'radio'){ if(RADIOS.length) playRadio((RADIO_I + dir + RADIOS.length) % RADIOS.length); return; }
  if(playMode === 'ayah' && CUR_AYAHS.length){
    const i = ayahIdx + dir;
    if(i >= 0 && i < CUR_AYAHS.length){ const urls = await ayahUrls(current); ayahIdx = i; rA.src = urls[i]; rA.play().catch(()=>{}); return; }
  }
  const n = current + dir; if(n >= 1 && n <= 114) openSurah(n, 0, true);
}
rA.addEventListener('play', () => { ACTIVE = 'quran'; if(!radA.paused) radA.pause(); updateMini(); });
radA.addEventListener('play', () => { ACTIVE = 'radio'; if(!rA.paused) rA.pause(); updateMini(); });
['pause','playing','ended'].forEach(ev => { rA.addEventListener(ev, updateMini); radA.addEventListener(ev, updateMini); });
$('#mPlay').onclick = () => { const au = activeAudio(); au.paused ? au.play().catch(()=>{}) : au.pause(); };
$('#mNext').onclick = () => goNext(1);
$('#mClose').onclick = () => { rA.pause(); radA.pause(); if(HIFZ.active) hifzStop(); ACTIVE = null; $('#mini').hidden = true; document.body.classList.remove('has-mini'); };
if('mediaSession' in navigator){
  try{
    navigator.mediaSession.setActionHandler('play', () => activeAudio().play());
    navigator.mediaSession.setActionHandler('pause', () => activeAudio().pause());
    navigator.mediaSession.setActionHandler('nexttrack', () => goNext(1));
    navigator.mediaSession.setActionHandler('previoustrack', () => goNext(-1));
  }catch(e){}
}

/* ---------- صوت الأذان ---------- */
const AR_DL = 'https://archive.org/download/';
const ADHANS = {
  afasy:{n:'مشاري العفاسي', u:'azan-alafasy/azan-hejaz-2013-other.mp3', f:'azan-alafasy/azan-hejaz-2013-al-fajr.mp3'},
  makkah:{n:'الحرم المكي', u:'athan-makkah-1426h.rm/athan-makkah-1426h.rm.mp3', f:'MakkahFajrAdhan6913SheikhAliMullah/Makkah%20Fajr%20Adhan%206-9-13%20Sheikh%20Ali%20Mullah.mp3'},
  qatami:{n:'ناصر القطامي', u:'adhan.notifications/Nasser_al_Qatami_Adhan.mp3'},
  imadi:{n:'أحمد العمادي', u:'adhan.notifications/Ahmed_al_Imadi_Adhan.mp3'},
  hamathani:{n:'ماجد الحمذاني', u:'adhan.notifications/Majed_al_Hamathani_Adhan.mp3'},
  slimane:{n:'مختار حاج سليمان', u:'adhan.notifications/Mokhtar_Hadj_Slimane_Adhan.mp3'}
};
const DUA_URL = AR_DL + 'adhan.notifications/Dua_after_Adhan.mp3';
let SOUND = store.get('zad-sound', 'afasy'), USER_ADHAN = null, ADHAN = null;
if(SOUND === 'site' || !(SOUND in ADHANS || SOUND === 'user' || SOUND === 'beep')) SOUND = 'afasy';
$('#notifySound').value = SOUND; $('#adhanPick').hidden = SOUND !== 'user';
const adhanUrls = () => { const a = ADHANS[SOUND]; return a ? [AR_DL + a.u, AR_DL + (a.f || a.u)] : []; };
// يحفظ الأذان المختار على الجهاز ليعمل فورًا وبدون نت
async function cacheAdhan(){
  if(!HAS_CACHE) return;
  try{
    const c = await caches.open('zad-adhan');
    for(const u of [...adhanUrls(), ...(NOTI.dua ? [DUA_URL] : [])]){
      if(await c.match(u)) continue;
      const r = await fetch(u); if(r.ok) await c.put(u, new Response(await r.blob(), {headers:{'Content-Type':'audio/mpeg'}}));
    }
  }catch(e){}
}
async function cachedSrc(u){
  if(!HAS_CACHE) return u;
  try{ const m = await (await caches.open('zad-adhan')).match(u); if(m) return URL.createObjectURL(await m.blob()); }catch(e){}
  return u;
}
$('#notifySound').onchange = async e => {
  SOUND = e.target.value; store.set('zad-sound', SOUND); $('#adhanPick').hidden = SOUND !== 'user';
  if(SOUND === 'user' && !(await userAdhanSrc())) $('#notifyHint').textContent = 'اضغط «اختر ملف الأذان» واختر ملف صوت الأذان من جهازك.';
  else if(ADHANS[SOUND]){ $('#notifyHint').textContent = `الأذان بصوت ${ADHANS[SOUND].n}. جارٍ حفظه على جهازك ليعمل فورًا…`; await cacheAdhan(); $('#notifyHint').textContent = `الأذان بصوت ${ADHANS[SOUND].n} — محفوظ على جهازك.`; }
};
$('#duaAfter').addEventListener('change', () => { if(NOTI.dua) cacheAdhan(); });
$('#adhanFile').onchange = async e => {
  const f = e.target.files[0]; if(!f) return;
  USER_ADHAN = URL.createObjectURL(f);
  if(HAS_CACHE){ try{ await (await caches.open('zad-adhan')).put('./__user-adhan', new Response(f, {headers:{'Content-Type': f.type || 'audio/mpeg'}})); }catch(err){} }
  store.set('zad-adhan-name', f.name);
  $('#notifyHint').textContent = `سيُستخدم الأذان: ${f.name}`; toast('حُفظ ملف الأذان');
};
async function userAdhanSrc(){
  if(USER_ADHAN) return USER_ADHAN;
  if(!HAS_CACHE) return null;
  try{ const m = await (await caches.open('zad-adhan')).match('./__user-adhan'); if(m){ USER_ADHAN = URL.createObjectURL(await m.blob()); return USER_ADHAN; } }catch(e){}
  return null;
}
// المتصفح يمنع تشغيل الصوت تلقائيًا إلا بعد لمسة من المستخدم: نجهّز مشغلًا واحدًا عند أول لمسة
let ADHAN_EL = null;
function silentWav(){ const n = 800, b = new ArrayBuffer(44 + n), v = new DataView(b), w = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0,'RIFF'); v.setUint32(4, 36 + n, true); w(8,'WAVE'); w(12,'fmt '); v.setUint32(16,16,true); v.setUint16(20,1,true); v.setUint16(22,1,true); v.setUint32(24,8000,true); v.setUint32(28,8000,true); v.setUint16(32,1,true); v.setUint16(34,8,true); w(36,'data'); v.setUint32(40,n,true); for(let i=0;i<n;i++) v.setUint8(44+i,128);
  return URL.createObjectURL(new Blob([b], {type:'audio/wav'})); }
function unlockAudio(){
  if(ADHAN_EL) return;
  ADHAN_EL = new Audio(); ADHAN_EL.preload = 'auto';
  ADHAN_EL.src = silentWav();
  ADHAN_EL.play().then(() => ADHAN_EL.pause()).catch(() => {});
}
addEventListener('pointerdown', unlockAudio, {once:true, capture:true});
addEventListener('keydown', unlockAudio, {once:true, capture:true});
async function playAlert(fajr){
  if(SOUND === 'beep'){ beep(); return; }
  let src = null;
  if(SOUND === 'user') src = await userAdhanSrc();
  else if(ADHANS[SOUND]){ const [u, f] = adhanUrls(); src = await cachedSrc(fajr ? f : u); }
  if(!src){ beep(); return; }
  if(!ADHAN_EL){ ADHAN_EL = new Audio(); }
  ADHAN = ADHAN_EL; ADHAN.pause(); ADHAN.src = src; ADHAN.dataset.dua = NOTI.dua ? '1' : '';
  ADHAN.onended = async () => {
    if(ADHAN.dataset.dua){ ADHAN.dataset.dua = ''; ADHAN.src = await cachedSrc(DUA_URL); ADHAN.play().catch(() => {}); return; }
    $('#adhanStop').hidden = true;
  };
  $('#adhanStop').hidden = false;
  ADHAN.play().catch(() => { $('#adhanStop').hidden = true; beep(); });
}
$('#adhanStop').onclick = () => { if(ADHAN){ ADHAN.dataset.dua = ''; ADHAN.pause(); } $('#adhanStop').hidden = true; };
if(store.get('zad-adhan-name', '') && SOUND === 'user') $('#notifyHint').textContent = `الأذان المختار: ${store.get('zad-adhan-name','')}`;
if(NOTI.on) setTimeout(cacheAdhan, 4000);

/* ---------- إضافة المواقيت لتقويم الموبايل (ملف ics) ---------- */
$('#icsBtn').onclick = async () => {
  if(!TIMINGS || !PL){ toast('اختر مدينتك أولًا'); return; }
  const btn = $('#icsBtn'); btn.disabled = true; const old = btn.textContent; btn.textContent = 'جارٍ التجهيز…';
  try{
    const d = PC.parts(Date.now(), TZ), n2 = shiftDay(d.y, d.m + 1, 1, 0), months = [[d.y, d.m], [n2[0], n2[1]]];
    let days = [];
    try{ for(const [y, m] of months){ const j = await fetchJSON(apiUrl(PL, 'month', y, m)); if(!j.data.every(x => goodTimings(x.timings))) throw 0; days = days.concat(j.data.map(x => fixDay(x, PL))); } }
    catch(e){ days = Array.from({length:30}, (_, i) => localDay(PL, ...shiftDay(d.y, d.m, d.d, i))); if(days.some(x => !x)) throw e; }
    const t0 = Date.UTC(d.y, d.m - 1, d.d);
    days = days.filter(x => { const [dd, mm, yy] = x.date.gregorian.date.split('-').map(Number); return Date.UTC(yy, mm - 1, dd) >= t0; }).slice(0, 30);
    const P = [['Fajr','الفجر'],['Dhuhr','الظهر'],['Asr','العصر'],['Maghrib','المغرب'],['Isha','العشاء']].filter(([k]) => NOTI.p.includes(k));
    const pad = v => String(v).padStart(2, '0'), stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
    const L = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//zad-almuslim//ar','CALSCALE:GREGORIAN','X-WR-CALNAME:مواقيت الصلاة — زاد المسلم'];
    days.forEach(x => {
      const [dd, mm, yy] = x.date.gregorian.date.split('-');
      P.forEach(([k, n]) => {
        const late = k === 'Isha' && x.timings.Isha.slice(0, 5) < x.timings.Maghrib.slice(0, 5) ? 864e5 : 0;
        const start = new Date(PC.wallToEpoch(+yy, +mm, +dd, x.timings[k], TZ) + late).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';   // لحظة مطلقة: صحيحة مهما كانت منطقة الجهاز
        L.push('BEGIN:VEVENT', `UID:zad-${yy}${mm}${dd}-${k}@zad-almuslim`, `DTSTAMP:${stamp}`, `DTSTART:${start}`, 'DURATION:PT15M', `SUMMARY:أذان ${n}`, `DESCRIPTION:${PLACE || ''} — زاد المسلم`, 'TRANSP:TRANSPARENT',
          'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:حان موعد أذان ${n}`, 'TRIGGER:PT0M', 'END:VALARM');
        if(NOTI.lead) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:أذان ${n} بعد ${NOTI.lead} دقيقة`, `TRIGGER:-PT${NOTI.lead}M`, 'END:VALARM');
        L.push('END:VEVENT');
      });
    });
    L.push('END:VCALENDAR');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([L.join('\r\n')], {type:'text/calendar;charset=utf-8'}));
    a.download = 'mawaqit-zad-almuslim.ics'; document.body.appendChild(a); a.click(); a.remove();
    $('#notifyHint').textContent = `تم تجهيز مواقيت ${ar(days.length)} يومًا. افتح الملف واختر «إضافة» إلى التقويم، فيصلك تنبيه عند كل أذان حتى لو كان الموقع مقفولًا. كرّرها كل شهر.`;
  }catch(e){ toast('تعذر تجهيز المواقيت الآن، حاول مرة أخرى'); }
  btn.disabled = false; btn.textContent = old;
};

/* ---------- الأيام الفاضلة ---------- */
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); x.setHours(12,0,0,0); return x; };
function virtues(dt){
  const h = hijri(dt), wd = dt.getDay(), out = [];
  const eidF = h.m === 10 && h.d === 1, eidA = h.m === 12 && h.d === 10, tash = h.m === 12 && h.d >= 11 && h.d <= 13, haram = eidF || eidA || tash;
  if(h.m === 9) out.push({t:'شهر رمضان', d: h.d >= 21 ? 'من العشر الأواخر — تحرَّ ليلة القدر في الليالي الوتر، واجتهد في القيام والدعاء.' : 'شهر الصيام والقيام والقرآن.', fast:1});
  if(eidF) out.push({t:'عيد الفطر', d:'يحرم صيامه، ويُسن التكبير وصلاة العيد.', no:1});
  if(h.m === 10 && h.d >= 2) out.push({t:'ستّ من شوال', d:'«من صام رمضان ثم أتبعه ستًا من شوال كان كصيام الدهر» — مسلم', fast:1});
  if(h.m === 12 && h.d <= 8) out.push({t:'العشر الأوائل من ذي الحجة', d:'أحب الأيام إلى الله فيها العمل الصالح؛ فأكثر من الذكر والتكبير والصيام.', fast:1});
  if(h.m === 12 && h.d === 9) out.push({t:'يوم عرفة', d:'صيامه لغير الحاج يكفّر السنة الماضية والباقية — مسلم', fast:1});
  if(eidA) out.push({t:'عيد الأضحى', d:'يحرم صيامه، ويُسن التكبير وصلاة العيد والأضحية.', no:1});
  if(tash) out.push({t:'أيام التشريق', d:'أيام أكل وشرب وذكر لله، ولا يُصام فيها.', no:1});
  if(h.m === 1){
    if(h.d === 9) out.push({t:'تاسوعاء', d:'يُستحب صيامه مع عاشوراء.', fast:1});
    else if(h.d === 10) out.push({t:'يوم عاشوراء', d:'صيامه يكفّر السنة الماضية — مسلم', fast:1});
    else out.push({t:'شهر الله المحرم', d:'«أفضل الصيام بعد رمضان شهر الله المحرم» — مسلم', fast:1});
  }
  if(h.m === 8) out.push({t:'شهر شعبان', d:'كان النبي ﷺ يكثر الصيام فيه — متفق عليه', fast:1});
  if(h.d >= 13 && h.d <= 15 && h.m !== 9 && !haram) out.push({t:'من الأيام البيض', d:'صيام ثلاثة أيام من كل شهر كصيام الدهر، والأفضل أن تكون الأيام البيض.', fast:1});
  if((wd === 1 || wd === 4) && h.m !== 9 && !haram) out.push({t: wd === 1 ? 'يوم الاثنين' : 'يوم الخميس', d:'تُعرض فيه الأعمال على الله، ويُستحب صيامه — الترمذي', fast:1});
  if(wd === 5) out.push({t:'يوم الجمعة', d:'اقرأ سورة الكهف، وأكثر من الصلاة على النبي ﷺ، وتحرَّ ساعة الإجابة.'});
  return out;
}
const isFastDay = dt => { const v = virtues(dt); return !v.some(x => x.no) && v.some(x => x.fast); };
function tomorrowNote(){
  const v = virtues(addDays(new Date(), 1));
  if(v.some(x => x.no)) return '';
  const f = v.filter(x => x.fast && x.t !== 'شهر رمضان').map(x => x.t);
  return f.length ? ` — غدًا ${f.join('، ')}: يُستحب صيامه` : '';
}
const hijriLabel = d => { try{ return new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', {weekday:'long', day:'numeric', month:'long'}).format(d); }catch(e){ return ''; } };
function renderFadl(){
  const now = addDays(new Date(), 0), tom = addDays(new Date(), 1);
  const block = (label, d) => { const v = virtues(d); return `<p class="fhead">${label} — ${hijriLabel(d)}</p>` + (v.length ? v.map(x => `<div class="fadl"><b>${x.t}</b><span>${x.d}</span></div>`).join('') : '<div class="fadl"><span>«أحب الأعمال إلى الله أدومها وإن قلّ» — متفق عليه</span></div>'); };
  $('#fadlNow').innerHTML = block('اليوم', now) + block('غدًا', tom);
  const OCC = [[9,1,'بداية شهر رمضان'],[10,1,'عيد الفطر'],[12,1,'بداية العشر من ذي الحجة'],[12,9,'يوم عرفة'],[12,10,'عيد الأضحى'],[1,1,'رأس السنة الهجرية'],[1,10,'يوم عاشوراء']];
  const up = OCC.map(([m,d,t]) => { const r = untilHijri(m, d); return r ? {t, i:r.i} : null; }).filter(Boolean);
  for(let i = 1; i < 40; i++){ if(hijri(addDays(new Date(), i)).d === 13){ up.push({t:'بداية الأيام البيض', i}); break; } }
  up.sort((a,b) => a.i - b.i);
  const g = i => addDays(new Date(), i).toLocaleDateString('ar-EG', {day:'numeric', month:'long'});
  $('#fadlNext').innerHTML = up.slice(0, 6).map(x => `<li><span>${x.t}</span><span class="small">${x.i === 0 ? 'اليوم' : `بعد ${daysAr(x.i)} — ${g(x.i)}`}</span></li>`).join('');
  const tn = tomorrowNote();
  if(tn) $('#seasons').insertAdjacentHTML('beforeend', `<span>${tn.replace(' — ', '')}</span>`);
}
try{ renderFadl(); }catch(e){}

/* ---------- المتابعة اليومية ---------- */
const TKEYS = [['fajr','الفجر'],['dhuhr','الظهر'],['asr','العصر'],['maghrib','المغرب'],['isha','العشاء'],['quran','ورد القرآن'],['am','أذكار الصباح'],['pm','أذكار المساء'],['fast','صيام اليوم']];
const PRAYER_KEYS = ['fajr','dhuhr','asr','maghrib','isha'];
const dkey = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
let TR = store.get('zad-track', {});
function trackSet(k, on){
  const key = dkey(new Date()), set = new Set(TR[key] || []);
  on ? set.add(k) : set.delete(k); TR[key] = [...set];
  const cut = dkey(addDays(new Date(), -90)); Object.keys(TR).forEach(x => { if(x < cut) delete TR[x]; });
  store.set('zad-track', TR); renderTracker();
}
function renderTracker(){
  const today = new Date(), done = new Set(TR[dkey(today)] || []);
  const keys = TKEYS.filter(([k]) => k !== 'fast' || isFastDay(today) || done.has('fast'));
  $('#tToday').innerHTML = keys.map(([k,n]) => `<button data-t="${k}" aria-pressed="${done.has(k)}">${done.has(k) ? '✓ ' : ''}${n}</button>`).join('');
  let streak = 0;
  for(let i = PRAYER_KEYS.every(k => done.has(k)) ? 0 : 1; i < 90; i++){ const s = new Set(TR[dkey(addDays(today, -i))] || []); if(PRAYER_KEYS.every(k => s.has(k))) streak++; else break; }
  const pc = PRAYER_KEYS.filter(k => done.has(k)).length;
  $('#tStat').textContent = `صليت ${ar(pc)} من ٥ فروض اليوم` + (streak ? ` — ${streak > 2 && streak < 11 ? ar(streak) + ' أيام متتالية' : streak === 2 ? 'يومان متتاليان' : streak === 1 ? 'يوم' : ar(streak) + ' يومًا متتاليًا'} بالفروض كاملة` : '');
  const days = Array.from({length:7}, (_,i) => addDays(today, i - 6));
  const wn = d => d.toLocaleDateString('ar-EG', {weekday:'short'});
  $('#tWeek').innerHTML = `<tr><th></th>${days.map(d => `<th>${wn(d)}</th>`).join('')}</tr>` +
    TKEYS.filter(([k]) => k !== 'fast').map(([k,n]) => `<tr><td>${n}</td>${days.map(d => `<td><span class="dot ${(TR[dkey(d)] || []).includes(k) ? 'on' : ''}"></span></td>`).join('')}</tr>`).join('');
}
$('#tToday').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if(!b) return; const on = b.getAttribute('aria-pressed') !== 'true'; trackSet(b.dataset.t, on); if(on && navigator.vibrate) navigator.vibrate(15); });
renderTracker();
$('#dhikrs').addEventListener('click', () => {
  const map = {'أذكار الصباح':'am', 'أذكار المساء':'pm'}, k = map[adhkarCat]; if(!k) return;
  if(ADHKAR[adhkarCat].every((d,i) => remain[adhkarCat + i] === 0)){ trackSet(k, true); toast('أتممت ' + adhkarCat + '، تقبّل الله منك'); }
});
$('#khatma').addEventListener('click', e => { if(e.target.closest('#kDone')){ trackSet('quran', true); toast('سُجّل ورد القرآن لليوم'); } });
document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'visible'){ renderTracker(); } });

/* ===================== الإصدار ٥ ===================== */

/* ---------- التجويد الملوّن ---------- */
$('#tajBtn').setAttribute('aria-pressed', TAJ); $('#tjLegend').hidden = !TAJ;
$('#tajBtn').onclick = async () => {
  TAJ = !TAJ; store.set('zad-taj', TAJ);
  $('#tajBtn').setAttribute('aria-pressed', TAJ); $('#tjLegend').hidden = !TAJ;
  if(!current) return;
  if(TAJ) toast('جارٍ تحميل التجويد الملوّن…');
  try{ CUR_AYAHS = await loadSurahData(current); VIEW === 'page' ? openPage(PAGE) : renderMushaf(); }
  catch(e){ toast('تعذر تحميل التجويد الآن'); }
};

/* ---------- روابط الآيات ---------- */
function routeHash(){
  const h = decodeURIComponent(location.hash);
  const m = h.match(/^#(\d{1,3})(?::(\d{1,3}))?$/), pm = h.match(/^#p(\d{1,3})$/);
  if(m){ const sn = +m[1], a = m[2] ? +m[2] : 0; if(sn >= 1 && sn <= 114){ $('#reader').classList.add('open'); openSurah(sn, a); } }
  else if(pm){ const p = +pm[1]; if(p >= 1 && p <= 604){ setView('page'); $('#reader').classList.add('open'); openPage(p).then(async () => { const f = PAGE_AYAHS[0]; if(f){ await ensureSurah(f.s); setAudio(false, f.n); } $('#reader').scrollIntoView({block:'start'}); }); } }
}
window.addEventListener('hashchange', routeHash);
const baseUrl = () => location.href.split('#')[0];
$('#shLink').onclick = async () => {
  if(!SHEET_A) return;
  const url = `${baseUrl()}#${SHEET_A.s}:${SHEET_A.n}`, title = `سورة ${sName(SHEET_A.s)} — الآية ${ar(SHEET_A.n)}`;
  if(navigator.share){ try{ await navigator.share({title, text:title, url}); closeSheet(); return; }catch(e){ if(e.name === 'AbortError') return; } }
  try{ await navigator.clipboard.writeText(url); toast('نُسخ رابط الآية'); closeSheet(); }catch(e){ toast(url); }
};

/* ---------- إعدادات المواقيت ---------- */
const METHODS = [3, 4, 5, 8, 9, 10, 16, 23, 21, 19, 18, 13, 1, 2, 12, 14, 22, 11, 17, 20, 15].map(id => [String(id), PC.NAMES[id]]);
function pparams(def){
  const P = store.get('zad-pray', {}), t = P.tune || {};
  const method = P.method && P.method !== 'auto' ? P.method : def;
  return `&method=${method}&school=${P.school || 0}&tune=0,${t.Fajr || 0},0,${t.Dhuhr || 0},${t.Asr || 0},${t.Maghrib || 0},0,${t.Isha || 0},0`;
}
$('#pMethodSel').innerHTML = '<option value="auto">تلقائيًا حسب البلد</option>' + METHODS.map(([v,n]) => `<option value="${v}">${n}</option>`).join('');
$('#pMethod').addEventListener('click', e => { if(!e.target.closest('#pMethodChange')) return; const d = $('.psettings'); d.open = true; $('#pMethodSel').scrollIntoView({block:'center'}); $('#pMethodSel').focus({preventScroll:true}); });
$('#pMethodSel').addEventListener('change', e => { store.set('zad-pray', {...(store.get('zad-pray', {}) || {}), method:e.target.value}); reloadPlace(); toast('تغيّرت طريقة الحساب'); });
$('#tunes').innerHTML = [['Fajr','الفجر'],['Dhuhr','الظهر'],['Asr','العصر'],['Maghrib','المغرب'],['Isha','العشاء']].map(([k,n]) => `<label>${n}<input type="number" step="1" min="-30" max="30" inputmode="numeric" data-tune="${k}" value="0"></label>`).join('');
(function fillPray(){ const P = store.get('zad-pray', {}); $('#pMethodSel').value = P.method || 'auto'; $('#pSchool').value = String(P.school || 0); document.querySelectorAll('[data-tune]').forEach(i => i.value = (P.tune || {})[i.dataset.tune] || 0); })();
function setPlaceOption(label){
  const sel = $('#citySel'); const old = sel.querySelector('[value="x"]'); if(old) old.remove();
  sel.insertAdjacentHTML('afterbegin', `<option value="x">${esc(label)}</option>`); sel.value = 'x';
}
function reloadPlace(){
  const pl = store.get('zad-place', {type:'city', i:0}) || {};
  if(pl.type === 'loc'){ LOC = {lat:pl.lat, lon:pl.lon}; setPlaceOption('موقعك الحالي'); }
  else if(pl.type === 'addr') setPlaceOption(pl.q);
  else { const o = $('#citySel').querySelector('[value="x"]'); if(o) o.remove(); $('#citySel').value = CITIES[pl.i] ? pl.i : 0; }
  loadTimes();
}
addEventListener('online', () => { if(SOURCE !== 'api') loadTimes(); });
$('#addrBtn').onclick = () => { const q = $('#addrIn').value.trim(); if(!q){ toast('اكتب اسم مدينتك ودولتك'); return; } store.set('zad-place', {type:'addr', q}); $('#addrIn').value = ''; reloadPlace(); };
$('#addrIn').addEventListener('keydown', e => { if(e.key === 'Enter'){ e.preventDefault(); $('#addrBtn').click(); } });
$('#pSave').onclick = () => {
  const tune = {}; document.querySelectorAll('[data-tune]').forEach(i => tune[i.dataset.tune] = Math.max(-30, Math.min(30, parseInt(i.value, 10) || 0)));
  store.set('zad-pray', {method:$('#pMethodSel').value, school:+$('#pSchool').value, tune});
  const q = $('#addrIn').value.trim(); if(q){ store.set('zad-place', {type:'addr', q}); $('#addrIn').value = ''; }
  reloadPlace(); toast('حُفظت إعدادات المواقيت');
};

/* ---------- ركن الأطفال ---------- */
const KSURAH = [[1,'الفاتحة'],[112,'الإخلاص'],[113,'الفلق'],[114,'الناس'],[108,'الكوثر'],[103,'العصر'],[110,'النصر'],[109,'الكافرون'],[111,'المسد'],[105,'الفيل'],[106,'قريش'],[107,'الماعون'],[97,'القدر'],[99,'الزلزلة']];
$('#kSurahs').innerHTML = KSURAH.map(([n,t]) => `<button data-ks="${n}">${t}</button>`).join('');
$('#kSurahs').addEventListener('click', async e => {
  const b = e.target.closest('[data-ks]'); if(!b) return;
  setView('ayat'); await openSurah(+b.dataset.ks);
  if(!CUR_AYAHS.length) return;
  $('#hifzBox').hidden = false; $('#hifzBtn').setAttribute('aria-pressed', true);
  $('#hFrom').value = 1; $('#hTo').value = CUR_AYAHS.length; $('#hEach').value = '3'; $('#hRange').value = '3'; $('#hGap').value = '1';
  $('#hStart').click(); $('#reader').scrollIntoView({block:'start'});
});
function stepper(el, steps){
  let i = 0;
  const r = () => {
    const [t, sm] = steps[i];
    el.innerHTML = `<div class="kstep"><span class="kn">${ar(i+1)}</span><div class="kt"><div>${t}${sm ? `<small>${sm}</small>` : ''}</div></div><div class="kdots">${steps.map((_,j) => `<i class="${j <= i ? 'on' : ''}"></i>`).join('')}</div><div class="hactions"><button class="btn" data-k="-1" ${i === 0 ? 'hidden' : ''}>السابق</button><button class="btn primary" data-k="1">${i === steps.length - 1 ? 'ابدأ من جديد' : 'التالي'}</button></div></div>`;
  };
  el.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if(!b) return; const d = +b.dataset.k; i = (d === 1 && i === steps.length - 1) ? 0 : Math.max(0, i + d); r(); });
  r();
}
stepper($('#kWudu'), [
  ['انوِ الوضوء بقلبك، وقل:', 'بسم الله'],
  ['اغسل كفيك ثلاث مرات', ''],
  ['تمضمض واستنشق الماء ثلاث مرات', ''],
  ['اغسل وجهك ثلاث مرات', 'من منابت الشعر إلى أسفل الذقن'],
  ['اغسل يديك إلى المرفقين ثلاث مرات', 'اليمنى أولًا ثم اليسرى'],
  ['امسح رأسك وأذنيك مرة واحدة', ''],
  ['اغسل قدميك إلى الكعبين ثلاث مرات', 'اليمنى أولًا ثم اليسرى'],
  ['وبعد الوضوء قل:', 'أشهد أن لا إله إلا الله وحده لا شريك له، وأشهد أن محمدًا عبده ورسوله']
]);
stepper($('#kSalah'), [
  ['قف مستقبلًا القبلة، وانوِ الصلاة بقلبك', ''],
  ['ارفع يديك وقل:', 'الله أكبر'],
  ['ضع يدك اليمنى على اليسرى، واقرأ الفاتحة ثم سورة قصيرة', ''],
  ['قل «الله أكبر» واركع، وقل:', 'سبحان ربي العظيم — ثلاث مرات'],
  ['ارفع من الركوع وقل:', 'سمع الله لمن حمده، ربنا ولك الحمد'],
  ['قل «الله أكبر» واسجد، وقل:', 'سبحان ربي الأعلى — ثلاث مرات'],
  ['اجلس بين السجدتين وقل:', 'رب اغفر لي'],
  ['اسجد السجدة الثانية، وقل:', 'سبحان ربي الأعلى — ثلاث مرات'],
  ['قم للركعة الثانية، وافعل مثل الأولى', ''],
  ['بعد السجدتين اجلس واقرأ التشهد', 'التحيات لله، والصلوات والطيبات…'],
  ['سلّم يمينًا ثم يسارًا وقل:', 'السلام عليكم ورحمة الله']
]);
const KQ = [['كم عدد الصلوات المفروضة في اليوم والليلة؟',['ثلاث','خمس','سبع'],1],['ما أول سورة في المصحف؟',['الفاتحة','البقرة','الناس'],0],['كم عدد أركان الإسلام؟',['أربعة','خمسة','ستة'],1],['في أي شهر نصوم؟',['شعبان','رمضان','شوال'],1],['من خاتم الأنبياء والمرسلين؟',['موسى عليه السلام','عيسى عليه السلام','محمد ﷺ'],2],['إلى أي جهة نتجه في الصلاة؟',['الكعبة المشرفة','المسجد النبوي','المسجد الأقصى'],0],['كم عدد سور القرآن الكريم؟',['١٠٠','١١٤','١٢٠'],1],['ماذا نقول قبل أن نأكل؟',['الحمد لله','بسم الله','الله أكبر'],1],['أي سورة تعدل ثلث القرآن؟',['الإخلاص','الكوثر','الفلق'],0],['إذا عطس أحد وقال «الحمد لله»، ماذا نقول له؟',['يرحمك الله','شكرًا','صباح الخير'],0]];
let qi = 0, qscore = 0, qlock = false;
function renderQuiz(){
  if(qi >= KQ.length){
    $('#kQuiz').innerHTML = `<div class="kstep"><p class="kq">نتيجتك ${ar(qscore)} من ${ar(KQ.length)} — ${qscore >= 8 ? 'ممتاز، بارك الله فيك!' : qscore >= 5 ? 'أحسنت، حاول مرة أخرى لتصل للعلامة الكاملة' : 'لا بأس، جرّب مرة أخرى'}</p><button class="btn primary" id="qAgain">العب مرة أخرى</button></div>`;
    $('#qAgain').onclick = () => { qi = 0; qscore = 0; renderQuiz(); }; return;
  }
  const [q, opts] = KQ[qi];
  $('#kQuiz').innerHTML = `<p class="small" style="margin:0">السؤال ${ar(qi+1)} من ${ar(KQ.length)}</p><p class="kq">${q}</p><div class="kopts">${opts.map((o,j) => `<button data-o="${j}">${o}</button>`).join('')}</div>`;
  qlock = false;
}
$('#kQuiz').addEventListener('click', e => {
  const b = e.target.closest('[data-o]'); if(!b || qlock) return; qlock = true;
  const right = KQ[qi][2], pick = +b.dataset.o;
  $('#kQuiz').querySelectorAll('[data-o]')[right].classList.add('ok');
  if(pick === right){ qscore++; navigator.vibrate && navigator.vibrate(30); } else b.classList.add('no');
  setTimeout(() => { qi++; renderQuiz(); }, 1100);
});
renderQuiz();

/* ---------- النسخة الاحتياطية ---------- */
$('#bkExport').onclick = () => {
  try{
    const data = {};
    for(let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); if(k.startsWith('zad-') && !['zad-notified','zad-sync-ts','zad-cloud','zad-geo'].includes(k)) data[k] = localStorage.getItem(k); }
    saveBlob(new Blob([JSON.stringify({app:'zad-almuslim', v:5, date:new Date().toISOString(), data}, null, 1)], {type:'application/json'}), `zad-backup-${dkey(new Date())}.json`);
    toast('نُزّلت النسخة الاحتياطية');
  }catch(e){ $('#bkHint').textContent = 'تعذر الوصول لبيانات الموقع على هذا المتصفح.'; }
};
$('#bkImport').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if(!f) return;
  try{
    const o = JSON.parse(await f.text()); if(o.app !== 'zad-almuslim' || !o.data) throw 0;
    if(!confirm('سيستبدل الاسترجاع بياناتك الحالية على هذا الجهاز. متابعة؟')) return;
    Object.entries(o.data).forEach(([k,v]) => { if(!k.startsWith('zad-') || typeof v !== 'string') return; try{ JSON.parse(v); }catch(e){ return; } store.set(k, JSON.parse(v)); });
    toast('تم الاسترجاع، جارٍ إعادة التحميل…'); setTimeout(() => location.reload(), 900);
  }catch(err){ $('#bkHint').textContent = 'هذا الملف ليس نسخة احتياطية من زاد المسلم.'; }
};
$('#bkReset').onclick = () => {
  if(!confirm('مسح كل بياناتك من هذا الجهاز؟ لا يمكن التراجع.')) return;
  try{ Object.keys(localStorage).filter(k => k.startsWith('zad-')).forEach(k => localStorage.removeItem(k)); }catch(e){}
  location.reload();
};


/* ===================== الإصدار ٦ ===================== */

/* ---------- التصاميم ---------- */
const SKINS = [
  ['kiswa','الكسوة','أسود وذهبي','#17171A','#F5F3EE','#A9843A'],
  ['haram','الحرم','رخام أبيض وذهب','#F1EDE4','#FAF9F5','#B8913E'],
  ['rawda','الروضة','أخضر زمردي وذهب','#0B4A35','#F1F6F2','#AE883A'],
  ['layl','ليالي رمضان','كحلي ليلي وذهب','#10173A','#F3F4F9','#C99A45'],
  ['makhtoota','المخطوطة','ورق عتيق وحبر بني','#3B2617','#F3EAD8','#A8752B']
];
let SKIN = store.get('zad-skin', 'kiswa'), HF = store.get('zad-hfont', 'amiri'), FS = store.get('zad-fs', 'md');
function applyLook(){
  const d = document.documentElement;
  d.dataset.skin = SKIN;
  if(HF === 'amiri') delete d.dataset.hfont; else d.dataset.hfont = HF;
  if(FS === 'md') delete d.dataset.fs; else d.dataset.fs = FS;
  applyTheme();
  $('#skinList').innerHTML = SKINS.map(([k,n,dsc,a,b,c]) => `<button data-skin="${k}" aria-pressed="${k === SKIN}"><span class="sw" style="--a:${a};--b:${b};--c:${c}"></span><b>${n}</b><small>${dsc}</small></button>`).join('');
  document.querySelectorAll('[data-lm]').forEach(b => b.setAttribute('aria-pressed', b.dataset.lm === THEME));
  document.querySelectorAll('[data-hf]').forEach(b => b.setAttribute('aria-pressed', b.dataset.hf === HF));
  document.querySelectorAll('#fsSeg [data-fs]').forEach(b => b.setAttribute('aria-pressed', b.dataset.fs === FS));
  const m = document.querySelector('meta[name=theme-color]'); if(m) m.content = getComputedStyle(d).getPropertyValue('--hero').trim() || '#17171A';
}
$('#themeBtn').onclick = () => { $('#skinOv').classList.add('open'); document.body.style.overflow = 'hidden'; };
const closeSkin = () => { $('#skinOv').classList.remove('open'); document.body.style.overflow = ''; };
$('#skinClose').onclick = closeSkin;
$('#skinOv').addEventListener('click', e => {
  if(e.target.id === 'skinOv'){ closeSkin(); return; }
  const sk = e.target.closest('[data-skin]'), lm = e.target.closest('[data-lm]'), hf = e.target.closest('[data-hf]'), fs = e.target.closest('#fsSeg [data-fs]');
  if(sk){ SKIN = sk.dataset.skin; store.set('zad-skin', SKIN); }
  if(lm){ THEME = lm.dataset.lm; store.set('zad-theme', THEME); }
  if(hf){ HF = hf.dataset.hf; store.set('zad-hfont', HF); }
  if(fs){ FS = fs.dataset.fs; store.set('zad-fs', FS); }
  if(sk || lm || hf || fs) applyLook();
});
document.addEventListener('keydown', e => { if(e.key === 'Escape' && $('#skinOv').classList.contains('open')) closeSkin(); });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyLook());
applyLook();
if(!store.get('zad-seen-skins', false)){ setTimeout(() => toast(matchMedia('(max-width:560px)').matches ? 'تقدر تغيّر التصميم والمظهر من القائمة' : 'تقدر تغيّر التصميم من زر الألوان فوق'), 2500); store.set('zad-seen-skins', true); }

/* ---------- ظهور الأقسام بنعومة ---------- */
if(!matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window){
  const ro = new IntersectionObserver(es => es.forEach(en => { if(en.isIntersecting){ en.target.classList.add('seen'); ro.unobserve(en.target); } }), {rootMargin:'0px 0px -8% 0px'});
  document.querySelectorAll('section.block > .wrap').forEach(w => { w.classList.add('reveal'); ro.observe(w); });
}

/* ---------- العودة لأعلى ---------- */
let ttRaf = 0;
addEventListener('scroll', () => { if(ttRaf) return; ttRaf = requestAnimationFrame(() => { ttRaf = 0; $('#toTop').classList.toggle('show', scrollY > 900); }); }, {passive:true});
$('#toTop').onclick = () => scrollTo({top:0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});

/* ===================== الإصدار ٧ ===================== */

/* ---------- كمّل من حيث وقفت: القراءة ---------- */
let readT = 0;
function trackRead(){
  if(!current || !$('#reader').classList.contains('open')) return;
  const box = $('#rText'), els = box.querySelectorAll('.aya'); if(!els.length) return;
  const line = $('.topbar').getBoundingClientRect().bottom + 44, rb = box.getBoundingClientRect();
  if(rb.bottom < line || rb.top > innerHeight * .75) return;
  let pick = null;
  for(const el of els){ const r = el.getClientRects()[0]; if(!r) continue; if(r.top <= line) pick = el; else break; }
  if(!pick) pick = els[0];
  const sn = +pick.dataset.s, n = +pick.dataset.n;
  const a = (VIEW === 'page' ? PAGE_AYAHS : CUR_AYAHS).find(x => x.s === sn && x.n === n);
  setLast(n, sn, a ? a.page : 0);
}
function scheduleRead(){ clearTimeout(readT); readT = setTimeout(trackRead, 1200); }
addEventListener('scroll', scheduleRead, {passive:true});

/* ---------- كمّل من حيث وقفت: الاستماع ---------- */
let listenT = 0;
function saveListen(force){
  if(!current || HIFZ.active) return;
  const s = +rA.dataset.s || current;
  if(playMode === 'ayah'){
    const a = CUR_AYAHS[ayahIdx]; if(!a) return;
    store.set('zad-listen', {mode:'ayah', s:a.s, a:a.n, name:sName(a.s), recName:(($('#ayahReciter').selectedOptions[0] || {}).textContent || '').trim()});
    updateContinue(); return;
  }
  const t = Math.floor(rA.currentTime || 0); if(t < 5) return;
  const now = Date.now(); if(!force && now - listenT < 5000) return; listenT = now;
  const r = curReciter() || {};
  store.set('zad-listen', {mode:'surah', s, name:sName(s), t, d:Math.floor(rA.duration || 0), rec:r.label || '', recName:r.name || ''});
  updateContinue();
}
rA.addEventListener('timeupdate', () => { if(playMode === 'surah' && !rA.paused) saveListen(false); });
rA.addEventListener('pause', () => { if(playMode === 'surah' && !rA.ended) saveListen(true); });
rA.addEventListener('ended', () => { if(playMode === 'surah' && !$('#autoNext').checked){ try{ localStorage.removeItem('zad-listen'); }catch(e){} updateContinue(); } });
async function resumeListen(){
  const L = store.get('zad-listen', null); if(!L) return;
  playMode = L.mode === 'ayah' ? 'ayah' : 'surah'; store.set('zad-mode', playMode);
  if(playMode === 'surah' && L.rec){ const r = RECITERS.find(x => x.label === L.rec); if(r){ $('#reciter').value = r.i; store.set('zad-reciter', r.label); } }
  await openSurah(L.s, playMode === 'ayah' ? L.a : 0);
  if(playMode === 'surah'){
    const t = Math.max(0, (L.t || 0) - 3);
    const seek = () => { try{ if(Math.abs(rA.currentTime - t) > 2) rA.currentTime = t; }catch(e){} };
    rA.addEventListener('loadedmetadata', seek, {once:true});
    try{ rA.currentTime = t; }catch(e){}
  }
  rA.play().catch(() => toast('اضغط زر التشغيل لمتابعة الاستماع'));
}

/* ---------- باقة رمضان ---------- */
const RM_Q = new URLSearchParams(location.search), RM_PREVIEW = RM_Q.has('ramadan');
const noonNow = () => { const d = new Date(); d.setHours(12, 0, 0, 0); return d; };
function rmState(){
  const h = hijri(noonNow()), year = h.m <= 9 ? h.y : h.y + 1;
  if(RM_PREVIEW) return {on:true, day:Math.min(29, Math.max(1, parseInt(RM_Q.get('ramadan'), 10) || 10)), year};
  return {on:h.m === 9, day:h.d, year};
}
let RM = rmState(), IMSAK = null, imsakKey = '', rmSeen = false;
const t5 = s => String(s || '').slice(0, 5);
const f12 = hm => { let [h, m] = hm.split(':').map(Number); h = h % 12 || 12; return arD(h) + ':' + arD(String(m).padStart(2, '0')); };
const imsakUrl = () => apiUrl(PL || getPlace(), 'hijri', RM.year, 9);
// إمساكية محسوبة على الجهاز: من أول رمضان إلى آخره بتقويم أم القرى
function localImsak(){
  const pl = PL || getPlace(); if(pl.lat == null) return null;
  const n = new Date(), out = [];
  for(let i = -40; i < 400; i++){
    const [y, m, d] = shiftDay(n.getFullYear(), n.getMonth() + 1, n.getDate(), i), h = PC.hijri(y, m, d);
    if(h.y === RM.year && h.m === 9){ const x = localDay(pl, y, m, d); if(!x) return null; out.push(x); } else if(out.length) break;
  }
  return out.length >= 29 ? out : null;
}
async function renderImsak(force){
  const url = imsakUrl(); if(!force && url === imsakKey && IMSAK) return;
  imsakKey = url; IMSAK = null;
  const tb = $('#imsakTable'); tb.innerHTML = '<tbody><tr><td class="muted">جارٍ تحميل الإمساكية…</td></tr></tbody>';
  try{
    let rowsData = null;
    try{ const j = await fetchJSON(url); if(Array.isArray(j.data) && j.data.length >= 29 && j.data.every(x => goodTimings(x.timings))) rowsData = j.data.map(x => fixDay(x, PL || getPlace())); }catch(e){}
    if(url !== imsakKey) return;
    IMSAK = rowsData || localImsak(); if(!IMSAK) throw 0;
    const gd = g => { const [dd, mm, yy] = g.split('-').map(Number); return new Date(yy, mm - 1, dd, 12); };
    const n = new Date(), todayG = `${String(n.getDate()).padStart(2, '0')}-${String(n.getMonth() + 1).padStart(2, '0')}-${n.getFullYear()}`;
    const rows = IMSAK.map((x, i) => {
      const g = gd(x.date.gregorian.date), T = x.timings;
      const today = RM_PREVIEW ? i + 1 === RM.day : x.date.gregorian.date === todayG;
      return `<tr class="${today ? 'today' : g.getDay() === 5 ? 'fri' : ''}"><td>${ar(i + 1)}</td><td>${g.toLocaleDateString('ar-EG', {weekday:'short'})} <span class="gd">${g.toLocaleDateString('ar-EG', {day:'numeric', month:'short'})}</span><span class="gn">${ar(g.getDate())}/${ar(g.getMonth() + 1)}</span></td><td>${f12(t5(T.Imsak))}</td><td>${f12(t5(T.Fajr))}</td><td class="sr">${f12(t5(T.Sunrise))}</td><td>${f12(t5(T.Dhuhr))}</td><td>${f12(t5(T.Asr))}</td><td class="iftar">${f12(t5(T.Maghrib))}</td><td>${f12(t5(T.Isha))}</td></tr>`;
    }).join('');
    tb.innerHTML = '<thead><tr><th>رمضان</th><th>اليوم</th><th>الإمساك</th><th>الفجر</th><th class="sr">الشروق</th><th>الظهر</th><th>العصر</th><th>المغرب</th><th>العشاء</th></tr></thead><tbody>' + rows + '</tbody>';
    $('#imsakTitle').textContent = `إمساكية رمضان ${arD(RM.year)} هـ` + (PLACE ? ` — ${PLACE}` : '');
    const first = gd(IMSAK[0].date.gregorian.date).toLocaleDateString('ar-EG', {weekday:'long', day:'numeric', month:'long', year:'numeric'});
    const mid = String(prayPrefs(PL || getPlace()).method), meth = (METHODS.find(x => x[0] === mid) || [])[1] + (IMSAK[0].local ? '، محسوبة على جهازك بدون إنترنت' : '');
    $('#imsakNote').textContent = `أول رمضان حسب التقويم: ${first}. قد تختلف بداية الشهر ونهايته يومًا حسب رؤية الهلال في بلدك. الإمساك احتياطي قبل الفجر بعشر دقائق، والصيام يبدأ من أذان الفجر.` + (meth ? ` طريقة الحساب: ${meth}.` : '');
  }catch(e){
    if(url !== imsakKey) return;
    imsakKey = '';
    tb.innerHTML = '<tbody><tr><td class="err">تعذر تحميل الإمساكية. تأكد من الاتصال ثم <button class="btn" id="imsakRetry">أعد المحاولة</button></td></tr></tbody>';
    const b = $('#imsakRetry'); if(b) b.onclick = () => renderImsak(true);
  }
}
function renderRmNow(){
  const box = $('#rmNow');
  if(RM.on){
    box.innerHTML = `<h3>اليوم ${ar(RM.day)} من رمضان</h3><p class="rmlabel" id="rmLabel">جارٍ الحساب…</p><div class="rmcount" id="rmCount">--:--:--</div><p class="small" id="rmTimes"></p><p class="rmdua">«ذَهَبَ الظَّمَأُ، وَابْتَلَّتِ الْعُرُوقُ، وَثَبَتَ الْأَجْرُ إِنْ شَاءَ اللَّهُ»</p><p class="small">دعاء الإفطار — أبو داود</p>` + (RM_PREVIEW ? '<p class="small">هذه معاينة لشكل القسم في رمضان. <a href="./#ramadan">ارجع للوضع العادي</a></p>' : '');
    if(TIMINGS) $('#rmTimes').textContent = `الفجر ${fmt12(t5(TIMINGS.Fajr))} — المغرب ${fmt12(t5(TIMINGS.Maghrib))}` + (PLACE ? ` — ${PLACE}` : '');
    return;
  }
  const r = untilHijri(9, 1), d = r ? addDays(new Date(), r.i) : null;
  box.innerHTML = `<h3>باقي على رمضان</h3><div class="rmcount days">${r ? daysAr(r.i) : '—'}</div>` +
    (d ? `<p class="small">أول رمضان المتوقع: ${d.toLocaleDateString('ar-EG', {weekday:'long', day:'numeric', month:'long', year:'numeric'})}، وقد يختلف يومًا حسب رؤية الهلال.</p>` : '') +
    '<ul class="plain small"><li>اقضِ ما عليك من أيام رمضان الماضي قبل دخول الشهر.</li><li>أكثر من الصيام في شعبان، فقد كان النبي ﷺ يكثر الصيام فيه (متفق عليه).</li><li>ابدأ من الآن وردًا يوميًا من القرآن، لتدخل رمضان وأنت معتاد عليه.</li></ul>' +
    '<p class="small"><a href="./?ramadan=10#ramadan">معاينة شكل القسم في رمضان</a></p>';
}
function rmTick(now, nx, diff){
  suhoorCheck(nx, diff);
  if(!RM.on || !TIMINGS) return;
  const lab = $('#rmLabel'), cnt = $('#rmCount'); if(!lab || !cnt) return;
  const sec = k => { const [h, m] = t5(TIMINGS[k]).split(':').map(Number); return h * 3600 + m * 60; };
  const f = sec('Fajr'), mg = sec('Maghrib'); let label, d;
  if(now < f){ label = 'باقي على أذان الفجر ونهاية السحور'; d = f - now; }
  else if(now < mg){ label = 'باقي على الإفطار'; d = mg - now; }
  else { label = 'باقي على فجر الغد'; d = 86400 - now + f; }
  lab.textContent = label;
  cnt.textContent = arD([Math.floor(d / 3600), Math.floor(d % 3600 / 60), d % 60].map(v => String(v).padStart(2, '0')).join(':'));
}
function onTimes(){ RM = rmState(); renderRmNow(); if(rmSeen) renderImsak(); }
new IntersectionObserver((es, ob) => { if(es.some(e => e.isIntersecting)){ rmSeen = true; ob.disconnect(); renderImsak(); } }, {rootMargin:'600px 0px'}).observe($('#ramadan'));
renderRmNow();

/* تذكير السحور */
const SUH = store.get('zad-suhoor', {on:false, lead:45});
let suhDay = store.get('zad-suhoor-day', '');
$('#suhoorOn').checked = !!SUH.on; $('#suhoorLead').value = String(SUH.lead);
$('#suhoorLead').onchange = e => { SUH.lead = +e.target.value; store.set('zad-suhoor', SUH); };
$('#suhoorOn').onchange = async e => {
  SUH.on = e.target.checked; store.set('zad-suhoor', SUH);
  if(!SUH.on) return;
  let ok = false;
  if('Notification' in window){ try{ ok = (await Notification.requestPermission()) === 'granted'; }catch(err){} }
  $('#suhoorHint').textContent = ok ? 'تم تفعيل تذكير السحور. يعمل والموقع مفتوح، ولا تعتمد عليه وحده وأنت نائم: اضبط منبّه الهاتف أيضًا.' : 'الإشعارات غير مسموحة على هذا المتصفح، فسيعمل التذكير بالصوت فقط والموقع مفتوح.';
};
function suhoorCheck(nx, diff){
  if(!SUH.on || !nx || nx.k !== 'Fajr') return;
  const L = SUH.lead * 60;
  if(diff <= L && diff > L - 150){
    const key = new Date().toDateString() + SUH.lead; if(suhDay === key) return;
    suhDay = key; store.set('zad-suhoor-day', key);
    fireNotify('وقت السحور', `باقي ${ar(Math.round(diff / 60))} دقيقة على أذان الفجر`);
  }
}

/* جدول عبادات رمضان */
const RHAB = [['f','الصيام'],['t','التراويح'],['q','ورد القرآن'],['s','الصدقة']];
const rmKey = () => 'zad-rm-' + RM.year;
function rmStat(D){
  const cnt = k => Object.values(D).filter(v => v.includes(k)).length;
  $('#rmStat').textContent = RHAB.map(([k, n]) => `${n}: ${ar(cnt(k))}`).join(' — ') + ' (من ٣٠ يومًا)';
}
function renderRmGrid(){
  const D = store.get(rmKey(), {});
  $('#rmGrid').innerHTML = `<thead><tr><th>اليوم</th>${RHAB.map(h => `<th>${h[1]}</th>`).join('')}</tr></thead><tbody>` +
    Array.from({length:30}, (_, i) => { const d = i + 1, set = D[d] || []; return `<tr class="${RM.on && RM.day === d ? 'today' : ''}"><td>${ar(d)}</td>${RHAB.map(([k, n]) => `<td><button data-d="${d}" data-k="${k}" aria-pressed="${set.includes(k)}" aria-label="${n}، يوم ${ar(d)}">✓</button></td>`).join('')}</tr>`; }).join('') + '</tbody>';
  rmStat(D);
}
$('#rmGrid').addEventListener('click', e => {
  const b = e.target.closest('button[data-d]'); if(!b) return;
  const D = store.get(rmKey(), {}), d = b.dataset.d, set = new Set(D[d] || []), on = b.getAttribute('aria-pressed') !== 'true';
  on ? set.add(b.dataset.k) : set.delete(b.dataset.k);
  if(set.size) D[d] = [...set]; else delete D[d];
  store.set(rmKey(), D); b.setAttribute('aria-pressed', on); rmStat(D);
  if(on && navigator.vibrate) navigator.vibrate(12);
});
renderRmGrid();

/* التبويبات والأزرار */
function showRm(id){
  [...$('#rmTabs').children].forEach(x => x.setAttribute('aria-selected', x.dataset.rm === id));
  document.querySelectorAll('.rmpanel').forEach(p => p.hidden = p.id !== id);
  if(id === 'rm-imsak'){ rmSeen = true; renderImsak(); }
}
$('#rmTabs').addEventListener('click', e => { const b = e.target.closest('button'); if(b) showRm(b.dataset.rm); });
$('#rmPrint').onclick = async () => { showRm('rm-imsak'); await renderImsak(); if(IMSAK) printMode('print-ramadan'); else toast('تعذر تحميل الإمساكية، تأكد من الاتصال'); };
$('#rmKhatma').onclick = () => {
  const k = store.get('zad-khatma', null);
  if(k && k.done > 0 && k.done < PAGES && !confirm('عندك ختمة جارية. هل تبدأ ختمة جديدة في ٣٠ يومًا؟')) return;
  store.set('zad-khatma', {days:30, start:today0().getTime(), done:0}); renderKhatma();
  toast('بدأت ختمة رمضان: ٢١ صفحة كل يوم'); $('#khatma').scrollIntoView({block:'center'});
};
$('#rmDuas').onclick = () => { setAdhkarCat('رمضان'); $('#adhkar').scrollIntoView({block:'start'}); };
$('#rmGreet').onclick = () => shareImage({text:'رمضان مبارك، تقبّل الله منا ومنكم الصيام والقيام وصالح الأعمال', source:'كل عام وأنتم بخير', head:'تهنئة بشهر رمضان'});

/* إضافة أحكام رمضان إلى البحث */
GROUPS.ramadan = 'رمضان';
document.querySelectorAll('#rm-fiqh li, #rm-last10 li').forEach(el => {
  const p = el.closest('.rmpanel'); let h = el.parentElement.previousElementSibling;
  while(h && h.tagName !== 'H3') h = h.previousElementSibling;
  INDEX.push({type:'ramadan', title:`${p.dataset.label}: ${h ? h.textContent.trim() : ''}`, body:el.textContent.replace(/\s+/g, ' ').trim() + ' رمضان صيام صوم', go:() => { showRm(p.id); setTimeout(() => scrollToEl(el), 30); }});
});
$('#gChips').innerHTML = [['all','الكل'], ...Object.entries(GROUPS)].map(([k, v]) => `<button aria-pressed="${k === gFilter}" data-g="${k}">${v}</button>`).join('');
if(RM_PREVIEW && location.hash === '#ramadan') setTimeout(() => $('#ramadan').scrollIntoView({block:'start'}), 300);

/* ---------- الإصدار ٨: شاشات منفصلة + قائمة همبرجر + شريط سفلي ---------- */
(() => {
  const SECS = [...document.querySelectorAll('main > section[data-scr]')];
  const NAMES = {quran:'القرآن الكريم', radio:'الإذاعات', prayer:'المواقيت', tasbih:'القبلة والسبحة', adhkar:'الأذكار', hadith:'الأحاديث', asma:'الأسماء الحسنى', fatwa:'الفتاوى', zakat:'حاسبة الزكاة', tracker:'متابعتي', league:'الرابطة', mydata:'النسخة الاحتياطية'};
  const groupOf = id => { const s = document.getElementById(id); return s && s.dataset.scr; };
  const firstOf = g => SECS.find(s => s.dataset.scr === g);
  // شريط تنقّل داخل الشاشات المدموجة
  [...new Set(SECS.map(s => s.dataset.scr))].forEach(g => {
    const list = SECS.filter(s => s.dataset.scr === g);
    if(list.length < 2) return;
    const bar = document.createElement('nav'); bar.className = 'subnav'; bar.setAttribute('aria-label', 'أجزاء هذا القسم');
    bar.innerHTML = list.map(s => `<a href="#${s.id}">${NAMES[s.id] || s.id}</a>`).join('');
    list[0].querySelector('.wrap').prepend(bar);
  });
  let SCREEN = '';
  const drawer = $('#drawer'), burger = $('#burger');
  function mark(){ document.querySelectorAll('[data-go]').forEach(a => a.classList.toggle('on', a.dataset.go === SCREEN)); }
  function showScreen(g){
    if(!g || g === SCREEN) return false;
    SCREEN = g; document.body.dataset.screen = g; mark(); closeDrawer();
    window.dispatchEvent(new Event('scroll'));
    return true;
  }
  const _siv = Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView = function(o){
    const s = this.closest && this.closest('main > section[data-scr]');
    if(s && s.dataset.scr !== SCREEN) showScreen(s.dataset.scr);
    return _siv.call(this, o);
  };
  function go(id){
    const g = groupOf(id); if(!g) return false;
    showScreen(g);
    const sec = document.getElementById(id);
    if(sec === firstOf(g)) scrollTo({top:0, behavior:'auto'});
    else _siv.call(sec, {block:'start'});
    return true;
  }
  function fromHash(){
    const h = decodeURIComponent(location.hash).slice(1);
    if(!h) return showScreen('home') || scrollTo(0, 0);
    if(/^(\d{1,3}(:\d{1,3})?|p\d{1,3})$/.test(h)) return showScreen('quran');
    if(groupOf(h)) return go(h);
    const el = document.getElementById(h);
    if(el && el.closest('main > section[data-scr]')) showScreen(el.closest('main > section').dataset.scr);
  }
  addEventListener('hashchange', fromHash);
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]'); if(!a || e.defaultPrevented) return;
    const id = a.getAttribute('href').slice(1);
    if(!groupOf(id)) return;
    e.preventDefault(); closeDrawer();
    if(location.hash === '#' + id) go(id); else location.hash = id;
  });
  // القائمة الجانبية
  function openDrawer(){ drawer.hidden = false; requestAnimationFrame(() => drawer.classList.add('open')); burger.setAttribute('aria-expanded', 'true'); document.body.style.overflow = 'hidden'; setTimeout(() => { const f = drawer.querySelector('a.on') || drawer.querySelector('a'); f && f.focus({preventScroll:true}); }, 60); }
  function closeDrawer(){ if(drawer.hidden) return; drawer.classList.remove('open'); burger.setAttribute('aria-expanded', 'false'); document.body.style.overflow = ''; setTimeout(() => { if(!drawer.classList.contains('open')) drawer.hidden = true; }, 260); }
  burger.onclick = () => drawer.hidden ? openDrawer() : closeDrawer();
  $('#bMenu').onclick = openDrawer;
  drawer.addEventListener('click', e => { if(e.target.closest('[data-close]')) closeDrawer(); });
  addEventListener('keydown', e => { if(e.key === 'Escape') closeDrawer(); });
  $('#dSearch').onclick = () => { closeDrawer(); $('#openSearch').click(); };
  $('#dTheme').onclick = () => { closeDrawer(); $('#themeBtn').click(); };
  // خيارات القارئ
  const rd = $('#reader'), ob = $('#optBtn');
  const setOpts = on => { rd.classList.toggle('opts', on); ob.setAttribute('aria-expanded', on); ob.textContent = on ? 'إخفاء الخيارات' : 'خيارات القراءة والاستماع'; store.set('zad-opts', on); };
  setOpts(!!store.get('zad-opts', false));
  ob.onclick = () => setOpts(!rd.classList.contains('opts'));
  $('#hifzBtn') && $('#hifzBtn').addEventListener('click', () => setOpts(true));
  fromHash();
})();

// المواقيت تُحسب فورًا على الجهاز، لذلك نبدأها بعد تعريف كل الأقسام التي تستعملها
reloadPlace();
