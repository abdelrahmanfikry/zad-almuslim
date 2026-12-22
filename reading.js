/* reading.js — راحة القراءة والاستماع: وضع القراءة، الآيات المحفوظة، المسافة بين السطور، مؤقت النوم، وخط اليوم.
   يعمل فوق app.js ويستخدم: $, ar, arD, esc, store, toast, PRAYERS, TIMINGS, TZ, PC, fmt12, rA, radA */
'use strict';

/* ---------- الآيات المحفوظة (غير «علامتي» الواحدة) ---------- */
const getMarks = () => { const m = store.get('zad-marks', []); return Array.isArray(m) ? m.filter(x => x && x.s >= 1 && x.s <= 114 && x.a >= 1) : []; };
function toggleSaved(s, a){
  const L = getMarks(), i = L.findIndex(x => x.s === s && x.a === a);
  if(i >= 0) L.splice(i, 1); else L.unshift({s, a, ts:Date.now()});
  store.set('zad-marks', L.slice(0, 300)); drawMarks();
  return i < 0;
}
function drawMarks(){
  const L = getMarks(), box = $('#marksList');
  $('#marksCount').textContent = L.length ? ar(L.length) : '';
  box.innerHTML = L.length ? L.map(x => `<li><button class="mgo" data-s="${+x.s}" data-a="${+x.a}">سورة ${esc(sName(x.s) || ar(x.s))} — الآية ${ar(x.a)}</button><button class="mdel" data-s="${+x.s}" data-a="${+x.a}" aria-label="إزالة سورة ${esc(sName(x.s))} الآية ${ar(x.a)} من المحفوظات">إزالة</button></li>`).join('')
    : '<li class="small">اضغط على أي آية ثم «احفظ الآية»، فتجدها هنا.</li>';
}
$('#marksList').addEventListener('click', e => {
  const g = e.target.closest('.mgo'), d = e.target.closest('.mdel');
  if(g) openSurah(+g.dataset.s, +g.dataset.a);
  if(d) toggleSaved(+d.dataset.s, +d.dataset.a);
});
drawMarks();
$('#rText').addEventListener('click', () => { if(SHEET_A && $('#sheet').classList.contains('open')) $('#shSave').textContent = getMarks().some(x => x.s === SHEET_A.s && x.a === SHEET_A.n) ? 'أزل من المحفوظات' : 'احفظ الآية'; });
$('#shSave').onclick = () => { if(!SHEET_A) return; toast(toggleSaved(SHEET_A.s, SHEET_A.n) ? 'حُفظت الآية، وتجدها في «آياتي المحفوظة»' : 'أُزيلت من المحفوظات'); closeSheet(); };

/* ---------- المسافة بين سطور المصحف ---------- */
let QLH = Math.min(3.2, Math.max(1.9, +store.get('zad-qlh', 2.3) || 2.3));
const applyLH = () => document.documentElement.style.setProperty('--qlh', QLH);
applyLH();
const stepLH = d => { QLH = Math.min(3.2, Math.max(1.9, +(QLH + d).toFixed(1))); store.set('zad-qlh', QLH); applyLH(); };
$('#lhDown').onclick = () => stepLH(-.2);
$('#lhUp').onclick = () => stepLH(.2);

/* ---------- حجم خط الأذكار ---------- */
let AZ = Math.min(1.8, Math.max(.8, +store.get('zad-azfs', 1) || 1));
const applyAZ = () => document.documentElement.style.setProperty('--azscale', AZ);
applyAZ();
const stepAZ = d => { AZ = Math.min(1.8, Math.max(.8, +(AZ + d).toFixed(1))); store.set('zad-azfs', AZ); applyAZ(); };
$('#azDown').onclick = () => stepAZ(-.1);
$('#azUp').onclick = () => stepAZ(.1);

/* ---------- وضع القراءة: النص وحده على الشاشة كلها ---------- */
let READING = false, readFocus = null;
function drawReadBar(){
  if(!READING) return;
  $('#rdTitle').textContent = VIEW === 'page' ? `صفحة ${ar(PAGE)}` : `سورة ${sName(current)}`;
  $('#rdPlay').innerHTML = rA.paused ? ICON_PLAY : ICON_PAUSE;
  $('#rdPlay').setAttribute('aria-label', rA.paused ? 'تشغيل التلاوة' : 'إيقاف مؤقت');
  const dark = getComputedStyle(document.documentElement).colorScheme.includes('dark');
  $('#rdTheme').setAttribute('aria-pressed', dark); $('#rdTheme').setAttribute('aria-label', dark ? 'الوضع الفاتح' : 'الوضع الداكن');
}
/* مكان القارئ: الآية التي عند السطر المقروء، وموضعه داخلها (مهم في الآيات الطويلة) */
const readLine = () => READING ? 80 : $('.topbar').getBoundingClientRect().height + 40;
function readSpot(){
  const y = readLine(), el = [...document.querySelectorAll('#rText .aya')].find(x => x.getBoundingClientRect().bottom > y); if(!el) return null;
  const r = el.getBoundingClientRect(); return {el, k: Math.max(0, Math.min(1, (y - r.top) / r.height)), above: r.top > y};
}
function toSpot(p){
  if(!p || !p.el.isConnected) return; const r = p.el.getBoundingClientRect();
  scrollTo({top: scrollY + r.top + (p.above ? 0 : p.k * r.height) - readLine(), behavior:'instant'});
}
function setReading(on, moved){
  if(on === READING) return;
  if(on && !$('#rText .aya')){ toast('افتح سورة أولًا'); return; }
  const spot = moved ? null : readSpot();
  READING = on;
  if(on){
    readFocus = document.activeElement;
    // المتصفح يرجّع التمرير القديم وحده عند الرجوع، فيضيع مكان القارئ: نوقفه على مدخل الصفحة قبل إضافة مدخل القراءة
    try{ history.scrollRestoration = 'manual'; history.pushState({reading:1}, ''); }catch(e){}
  }
  document.body.classList.toggle('reading', on); $('#readBar').hidden = !on; $('#readBar').classList.remove('away');
  if(on){ drawReadBar(); $('#rdExit').focus({preventScroll:true}); }
  else if(readFocus && readFocus.focus) readFocus.focus({preventScroll:true});
  keepAwake(on || HIFZ.active);
  toSpot(spot); requestAnimationFrame(() => { toSpot(spot); if(!on) setTimeout(() => { try{ history.scrollRestoration = 'auto'; }catch(e){} }, 300); });
}
// زر الخروج يمر من نفس طريق زر الرجوع في الهاتف، فيُحفظ المكان بطريقة واحدة
function exitReading(){
  if(!READING) return;
  if(history.state && history.state.reading){ history.back(); setTimeout(() => setReading(false), 500); } else setReading(false);
}
$('#readBtn').onclick = () => setReading(true);
$('#rdExit').onclick = exitReading;
$('#rdDown').onclick = () => $('#fontDown').click();
$('#rdUp').onclick = () => $('#fontUp').click();
$('#rdTheme').onclick = () => { THEME = getComputedStyle(document.documentElement).colorScheme.includes('dark') ? 'light' : 'dark'; store.set('zad-theme', THEME); applyLook(); drawReadBar(); };
$('#rdPlay').onclick = () => { if(rA.getAttribute('src')) rA.paused ? rA.play().catch(() => toast('تعذر تشغيل التلاوة الآن')) : rA.pause(); else setAudio(true, 1); };
addEventListener('popstate', () => { if(READING) setReading(false); });
addEventListener('hashchange', () => { if(READING) setReading(false, true); });
document.addEventListener('keydown', e => {
  if(/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName) || document.querySelector('.sheet.open,.overlay.open')) return;
  if(e.key === 'Escape' && READING) exitReading();
  // في المصحف تُقلب الصفحة التالية نحو اليسار
  if(VIEW === 'page' && document.body.dataset.screen === 'quran' && $('#reader').classList.contains('open') && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')){ e.preventDefault(); flip(e.key === 'ArrowLeft' ? 1 : -1, true); }
});
document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'visible' && READING) keepAwake(true); });
['play','pause','ended'].forEach(ev => rA.addEventListener(ev, drawReadBar));
new MutationObserver(drawReadBar).observe($('#rTitle'), {childList:true});
new MutationObserver(drawReadBar).observe($('#pgInfo'), {childList:true});
let lastY = 0;
addEventListener('scroll', () => { if(!READING) return; const y = scrollY; if(Math.abs(y - lastY) < 12) return; $('#readBar').classList.toggle('away', y > lastY && y > 120); lastY = y; }, {passive:true});

/* ---------- مؤقت النوم ---------- */
let sleepT = 0, sleepMode = '', sleepDue = false, sleepEnd = 0;
function clearSleep(){ clearTimeout(sleepT); sleepMode = ''; sleepDue = false; sleepEnd = 0; $('#sleep').value = ''; }
function stopForSleep(){ rA.pause(); radA.pause(); if(HIFZ.active) hifzStop(); clearSleep(); toast('توقفت التلاوة حسب مؤقت النوم'); }
$('#sleep').onchange = e => {
  const v = e.target.value; clearTimeout(sleepT); sleepDue = false; sleepMode = v; if(!v) return;
  if(v === 'end'){ toast('تتوقف التلاوة بعد نهاية هذه السورة'); return; }
  sleepEnd = Date.now() + v * 6e4; toast(`تتوقف التلاوة بعد ${ar(v)} دقيقة`);
  sleepT = setTimeout(() => { if(playMode === 'ayah' && !rA.paused && radA.paused) sleepDue = true; else stopForSleep(); }, v * 6e4);
};
// تُستدعى من app.js عند نهاية آية أو سورة: true تعني توقف هنا
function sleepHit(kind){ if(sleepDue || (kind === 'surah' && sleepMode === 'end')){ stopForSleep(); return true; } return false; }

/* ---------- المشغل المصغّر: السابق، تقديم وتأخير، وشريط التقدم ---------- */
$('#mPrev').onclick = () => { if(ACTIVE === 'quran' && playMode === 'surah' && rA.currentTime > 5) rA.currentTime = 0; else goNext(-1); };
const seekBy = d => { if(isFinite(rA.duration)) rA.currentTime = Math.max(0, Math.min(rA.duration - .5, rA.currentTime + d)); };
$('#back10').onclick = () => seekBy(-10);
$('#fwd10').onclick = () => seekBy(10);
rA.addEventListener('timeupdate', () => {
  const f = isFinite(rA.duration) && rA.duration > 0 ? rA.currentTime / rA.duration : 0; $('#mBar').style.transform = `scaleX(${f})`;
  if('mediaSession' in navigator && navigator.mediaSession.setPositionState && f){ try{ navigator.mediaSession.setPositionState({duration:rA.duration, playbackRate:rA.playbackRate, position:Math.min(rA.currentTime, rA.duration)}); }catch(e){} }
});
if('mediaSession' in navigator){ try{ navigator.mediaSession.setActionHandler('seekbackward', () => seekBy(-10)); navigator.mediaSession.setActionHandler('seekforward', () => seekBy(10)); navigator.mediaSession.setActionHandler('seekto', d => { if(ACTIVE === 'quran' && d.seekTime != null) rA.currentTime = d.seekTime; }); }catch(e){} }

/* ---------- خط اليوم في الرئيسية ---------- */
let lineSig = '';
function drawDayLine(now, nx){
  const box = $('#dayline'); if(!box || !TIMINGS) return;
  const [d, m, y] = DAYK.split('-').map(Number), at = k => PC.wallToEpoch(y, m, d, TIMINGS[k], TZ);
  const P = PRAYERS.map(([k, n]) => ({k, n, at:at(k)})); if(P[5].at < P[4].at) P[5].at += 864e5;
  const a = P[0].at, span = P[5].at - a, sig = DAYK + nx.k + nx.at + PLACE + SOURCE;
  if(sig !== lineSig){
    lineSig = sig;
    box.innerHTML = '<i class="dl-track"><b id="dlNow"></b></i>' + P.map(p => `<span class="${p.at <= now ? 'past' : ''}${p.k === nx.k && nx.at === p.at ? ' nx' : ''}" style="--p:${((p.at - a) / span * 100).toFixed(2)}%"><em>${p.n}</em><u>${fmt12(TIMINGS[p.k].slice(0, 5))}</u></span>`).join('');
  }
  const el = $('#dlNow'); if(el) el.style.width = Math.max(0, Math.min(100, (now - a) / span * 100)) + '%';
}
/* اقتراح واحد مناسب للوقت، بدل قائمة إعلانات */
function drawNow(){
  const el = $('#nowCard'); if(!el) return;
  let c = null;
  if(TIMINGS && DAYK){
    const n = Date.now(), [d, m, y] = DAYK.split('-').map(Number), at = k => PC.wallToEpoch(y, m, d, TIMINGS[k], TZ), wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    if(n >= at('Fajr') && n < at('Dhuhr')) c = ['أذكار الصباح', 'وقتها من الفجر', 'أذكار الصباح'];
    else if(n >= at('Asr') && n < at('Isha')) c = ['أذكار المساء', 'وقتها من العصر', 'أذكار المساء'];
    else if(n >= at('Isha') || n < at('Fajr')) c = ['أذكار النوم', 'قبل أن تنام', 'أذكار النوم'];
    if(wd === 5 && n >= at('Fajr') && n < at('Maghrib')) c = ['سورة الكهف', 'اليوم الجمعة', '#18'];
  }
  el.hidden = !c; if(!c) return;
  el.dataset.to = c[2]; el.innerHTML = `<span>${c[1]}</span><b>${c[0]}</b>`;
}
$('#nowCard').onclick = e => { const t = e.currentTarget.dataset.to; if(t === '#18') openSurah(18); else { setAdhkarCat(t); location.hash = 'adhkar'; } };
drawNow(); setInterval(drawNow, 60000); setTimeout(drawNow, 2500);
/* أيقونات الأقسام: نفس رسومات القائمة الجانبية */
document.querySelectorAll('.tiles a').forEach(a => { const s = document.getElementById(a.getAttribute('href').slice(1)), g = s && s.dataset.scr, ic = g && document.querySelector(`#drawer [data-go="${g}"] svg`); if(ic) a.querySelector('i').append(ic.cloneNode(true)); });
/* تنبيه عند انقطاع النت */
const netState = () => { $('#offline').hidden = navigator.onLine; };
addEventListener('online', netState); addEventListener('offline', netState); netState();
