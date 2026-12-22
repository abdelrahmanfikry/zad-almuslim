/* زاد المسلم — الحساب والمزامنة والرابطة (Firebase) — الإصدار ٩
   يعمل مع app.js (يستخدم: $, ar, store, toast, TR, renderTracker, updateContinue, renderKhatma, fireNotify, dkey, addDays, PRAYER_KEYS, TKEYS) */
const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';
const CONFIG = {
  apiKey: 'AIzaSyAGqJqn6nk8YtG-xFNNXZTs1rN0mjlNhlk',
  authDomain: 'zad-almuslim-2ed1f.firebaseapp.com',
  projectId: 'zad-almuslim-2ed1f',
  storageBucket: 'zad-almuslim-2ed1f.firebasestorage.app',
  messagingSenderId: '465865756669',
  appId: '1:465865756669:web:cc05bb5763ba4be8d6d394'
};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const el = id => document.getElementById(id);

/* ---------- المفاتيح التي تُزامَن ---------- */
const SYNC = ['zad-last','zad-listen','zad-mark','zad-khatma','zad-track','zad-check','zad-reciter','zad-place','zad-pray','zad-noti','zad-sound','zad-suhoor','zad-tafsired','zad-tafsirname','zad-qs','zad-marks'];
const isSync = k => SYNC.includes(k) || /^zad-rm-\d+$/.test(k);
const TS = () => store.get('zad-sync-ts', {});
let FX = null, USER = null, pushT = 0, pubT = 0, applying = false;

/* المكان في القراءة والاستماع يتغيّر كل ثوانٍ: نجمعه ونرفعه مرة كل دقيقتين وعند مغادرة الصفحة،
   وباقي البيانات (المتابعة، الختمة، العلامات) بعد ثوانٍ. هكذا لا نستهلك حصة Firestore المجانية */
const SLOW = ['zad-last','zad-listen'], SLOW_MS = 120000;
let dirty = false, lastPush = 0, pushAt = 0;
function queuePush(k){
  const at = Date.now() + (SLOW.includes(k) ? Math.max(4000, SLOW_MS - (Date.now() - lastPush)) : 2500);
  if(pushAt && pushAt <= at) return;
  clearTimeout(pushT); pushAt = at; pushT = setTimeout(push, at - Date.now());
}
// نلتقط كل حفظ محلي لمفاتيح المزامنة
const _set = store.set;
store.set = function(k, v){
  _set.call(store, k, v);
  if(applying || !isSync(k)) return;
  const t = TS(); t[k] = Date.now(); _set.call(store, 'zad-sync-ts', t);
  dirty = true;
  if(USER) queuePush(k);
  if(k === 'zad-track' && USER){ clearTimeout(pubT); pubT = setTimeout(publishStats, 3000); }
};

/* ---------- تحميل Firebase عند الحاجة فقط ---------- */
let loading = null;
function load(){
  if(loading) return loading;
  loading = (async () => {
    const [app, auth, fs] = await Promise.all([import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js'), import(FB + 'firebase-firestore.js')]);
    const a = app.initializeApp(CONFIG);
    const au = auth.getAuth(a); au.languageCode = 'ar';
    let db;
    try{ db = fs.initializeFirestore(a, {localCache: fs.persistentLocalCache()}); }catch(e){ db = fs.getFirestore(a); }
    FX = {auth, fs, au, db};
    auth.onAuthStateChanged(au, onUser);
    return FX;
  })();
  loading.catch(() => { loading = null; showErr('تعذر الاتصال بالخادم. تأكد من الإنترنت وحاول مرة أخرى.'); });
  return loading;
}
function showErr(m){ const e = el('lgErr'); if(!e) return; e.textContent = m || ''; e.hidden = !m; }

/* ---------- الدخول ---------- */
async function googleIn(){
  showErr('');
  const {auth, au} = await load(), prov = new auth.GoogleAuthProvider();
  try{
    if(au.currentUser && au.currentUser.isAnonymous){
      try{ await auth.linkWithPopup(au.currentUser, prov); await onUser(au.currentUser, true); toast('رُبط حسابك بـGoogle'); }
      catch(e){
        if(e.code === 'auth/credential-already-in-use'){ const c = auth.GoogleAuthProvider.credentialFromError(e); if(c) await auth.signInWithCredential(au, c); }
        else throw e;
      }
      return;
    }
    await auth.signInWithPopup(au, prov);
  }catch(e){
    if(e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment'){ await auth.signInWithRedirect(au, prov); return; }
    if(e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') showErr('تعذر تسجيل الدخول: ' + (e.code || e.message));
  }
}
async function guestIn(){
  showErr('');
  const {auth, au} = await load();
  try{ await auth.signInAnonymously(au); }catch(e){ showErr('تعذر الدخول كضيف: ' + (e.code || e.message)); }
}
async function logout(){
  if(!FX) return;
  if(USER && USER.isAnonymous && !confirmLeaveGuest()) return;
  stopAll(); await FX.auth.signOut(FX.au); store.set('zad-cloud', false);
}
function confirmLeaveGuest(){ return window.confirm('أنت داخل كضيف: لو خرجت مش هتقدر ترجع لنفس الحساب. بياناتك على الجهاز ده هتفضل. تكمل؟'); }

/* ---------- المستخدم ---------- */
let unsubs = [], ME = {name:'', circles:[]}, CUR = store.get('zad-circle', '');
function stopAll(){ unsubs.forEach(f => { try{ f(); }catch(e){} }); unsubs = []; circleUnsubs.forEach(f => f()); circleUnsubs = []; feedUnsubs.forEach(f => f()); feedUnsubs = []; }
async function onUser(u, relinked){
  USER = u || null;
  el('lgOut').hidden = !!USER; el('lgIn').hidden = !USER; el('lgArea').hidden = !USER;
  if(!USER){ ME = {name:'', circles:[]}; renderCircles(); return; }
  if(relinked && !USER.isAnonymous) {/* تحديث الواجهة فقط */}
  store.set('zad-cloud', true);
  el('lgLink').hidden = !USER.isAnonymous;
  const ph = el('lgPhoto'); if(USER.photoURL){ ph.src = USER.photoURL; ph.hidden = false; } else ph.hidden = true;
  stopAll();
  const {fs, db} = FX, ref = fs.doc(db, 'users', USER.uid);
  // دمج أول مرة
  try{
    const snap = await fs.getDoc(ref);
    const d = snap.exists() ? snap.data() : {};
    ME = {name: d.name || USER.displayName || store.get('zad-myname', '') || 'ضيف', circles: d.circles || []};
    mergeIn(d.data || {}, d.ts || {});
    // نكتب فقط لو على الجهاز شيء ليس على الحساب
    const lt = TS(), cloud = d.data || {}; let need = !snap.exists() || !d.name;
    for(let i = 0; i < localStorage.length && !need; i++){ const k = localStorage.key(i); if(isSync(k) && localStorage.getItem(k) !== cloud[k] && (lt[k] || 1) >= ((d.ts || {})[k] || 0)) need = true; }
    if(need) await push(true); else setSync('✓ محفوظ على حسابك');
  }catch(e){ setSync('تعذرت المزامنة الآن، ستُعاد تلقائيًا'); }
  el('lgName').textContent = ME.name; el('lgNameIn').value = ME.name;
  // متابعة التغييرات من الأجهزة الأخرى
  unsubs.push(fs.onSnapshot(ref, s => {
    if(!s.exists() || s.metadata.hasPendingWrites) return;
    const d = s.data(); ME.circles = d.circles || []; if(d.name) ME.name = d.name;
    el('lgName').textContent = ME.name;
    mergeIn(d.data || {}, d.ts || {}); renderCircles(); watchFeeds();
  }));
  renderCircles(); watchFeeds(); publishStats();
  const pend = store.get('zad-join', ''); if(pend){ store.set('zad-join', ''); el('lgCode').value = pend; joinCircle(); }
}
function setSync(t){ const s = el('lgSync'); if(s) s.textContent = t; }

/* ---------- المزامنة ---------- */
function mergeTrack(a, b){ const o = {...a}; Object.keys(b || {}).forEach(k => { o[k] = [...new Set([...(o[k] || []), ...b[k]])]; }); return o; }
function mergeIn(data, ts){
  const lt = TS(); let changed = [];
  applying = true;
  try{
    Object.keys(data).forEach(k => {
      if(!isSync(k)) return;
      let v; try{ v = JSON.parse(data[k]); }catch(e){ return; }
      if(k === 'zad-track'){
        const m = mergeTrack(store.get('zad-track', {}), v);
        if(JSON.stringify(m) !== JSON.stringify(store.get('zad-track', {}))){ store.set(k, m); changed.push(k); }
        return;
      }
      if((ts[k] || 0) > (lt[k] || 0)){ store.set(k, v); lt[k] = ts[k]; changed.push(k); }
    });
    _set.call(store, 'zad-sync-ts', lt);
  }finally{ applying = false; }
  if(changed.length) refreshUI(changed);
}
function refreshUI(keys){
  try{
    if(keys.includes('zad-track') && typeof TR !== 'undefined'){ TR = store.get('zad-track', {}); renderTracker(); }
    if(keys.includes('zad-marks') && typeof drawMarks === 'function') drawMarks();
    if(keys.includes('zad-mark') && typeof MARK !== 'undefined'){ MARK = store.get('zad-mark', null); }
    if(typeof updateContinue === 'function') updateContinue();
    if(keys.includes('zad-khatma') && typeof renderKhatma === 'function') renderKhatma();
  }catch(e){}
}
async function push(force){
  clearTimeout(pushT); pushAt = 0;
  if(!USER || !FX || (!dirty && force !== true)) return;
  dirty = false; lastPush = Date.now();
  const lt = TS(), data = {}, ts = {};
  for(let i = 0; i < localStorage.length; i++){
    const k = localStorage.key(i); if(!isSync(k)) continue;
    data[k] = localStorage.getItem(k); ts[k] = lt[k] || 1;
  }
  try{
    const {fs, db} = FX;
    await fs.setDoc(fs.doc(db, 'users', USER.uid), {data, ts, name: ME.name, circles: ME.circles, at: fs.serverTimestamp()}, {merge:true});
    setSync('✓ محفوظ على حسابك — ' + new Date().toLocaleTimeString('ar-EG', {hour:'numeric', minute:'2-digit'}));
  }catch(e){ dirty = true; setSync('تعذر الحفظ الآن، سيُعاد عند الاتصال'); }
}

/* ---------- إحصاءات المتابعة للرابطة ---------- */
const SAT = () => { const d = new Date(); d.setHours(12,0,0,0); d.setDate(d.getDate() - ((d.getDay() + 1) % 7)); return d; };
const weekKey = () => dkey(SAT());
function stats(){
  const T = store.get('zad-track', {}), today = new Date(), done = new Set(T[dkey(today)] || []);
  let pts = 0; for(let d = SAT(); dkey(d) <= dkey(today); d = addDays(d, 1)) pts += (T[dkey(d)] || []).length;
  let streak = 0;
  for(let i = PRAYER_KEYS.every(k => done.has(k)) ? 0 : 1; i < 90; i++){ const s = new Set(T[dkey(addDays(today, -i))] || []); if(PRAYER_KEYS.every(k => s.has(k))) streak++; else break; }
  return {d: dkey(today), n: PRAYER_KEYS.filter(k => done.has(k)).length, q: done.has('quran'), am: done.has('am'), pm: done.has('pm'), wk: weekKey(), pts, streak};
}
let lastPub = '';
async function publishStats(){
  if(!USER || !FX || !ME.circles.length) return;
  const {fs, db} = FX, s = stats(), sig = JSON.stringify([USER.uid, ME.name, USER.photoURL, s, ME.circles.map(c => c.id)]);
  if(sig === lastPub) return; lastPub = sig;
  for(const c of ME.circles){
    try{ await fs.setDoc(fs.doc(db, 'circles', c.id, 'members', USER.uid), {name: ME.name, photo: USER.photoURL || '', ...s, at: fs.serverTimestamp()}, {merge:true}); }catch(e){}
  }
  // خبر تلقائي عند إتمام الصلوات الخمس
  if(s.n === 5 && store.get('zad-done-posted', '') !== s.d){ _set.call(store, 'zad-done-posted', s.d); ME.circles.forEach(c => post(c.id, 'done', 'all')); }
}

/* ---------- الروابط ---------- */
const CODE_CH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), b => CODE_CH[b % CODE_CH.length]).join('');
async function saveMe(){ const {fs, db} = FX; await fs.setDoc(fs.doc(db, 'users', USER.uid), {name: ME.name, circles: ME.circles}, {merge:true}); }
async function createCircle(){
  const name = el('lgNewName').value.trim(); if(!name){ toast('اكتب اسم الرابطة'); return; }
  const {fs, db} = FX; showErr('');
  try{
    let id = newCode();
    for(let i = 0; i < 3 && (await fs.getDoc(fs.doc(db, 'circles', id))).exists(); i++) id = newCode();
    await fs.setDoc(fs.doc(db, 'circles', id), {name, owner: USER.uid, at: fs.serverTimestamp()});
    await fs.setDoc(fs.doc(db, 'circles', id, 'members', USER.uid), {name: ME.name, photo: USER.photoURL || '', ...stats(), at: fs.serverTimestamp()});
    ME.circles = [...ME.circles.filter(c => c.id !== id), {id, name}]; await saveMe();
    el('lgNewName').value = ''; CUR = id; store.set('zad-circle', id); renderCircles(); watchFeeds();
    toast('أُنشئت الرابطة. ادعُ أصحابك بالكود ' + id);
  }catch(e){ showErr('تعذر إنشاء الرابطة: ' + (e.code || e.message)); }
}
async function joinCircle(){
  const id = el('lgCode').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if(id.length !== 6){ toast('الكود ٦ حروف وأرقام'); return; }
  if(!USER){ showErr('سجّل دخولك أولًا ثم اضغط «انضمام».'); return; }
  const {fs, db} = FX; showErr('');
  try{
    const c = await fs.getDoc(fs.doc(db, 'circles', id));
    if(!c.exists()){ showErr('مفيش رابطة بالكود ده. اتأكد منه.'); return; }
    // لا انضمام أبدًا بدون موافقة صريحة: الأعضاء يرون الاسم والصورة والمتابعة
    if(!ME.circles.some(x => x.id === id) && !window.confirm(`تنضم إلى رابطة «${String(c.data().name || '').slice(0, 40)}»؟\n\nأعضاؤها سيرون اسمك وصورتك وعدد فروضك وأورادك وأيامك المتتالية. تقدر تغادر في أي وقت.`)){ el('lgCode').value = ''; return; }
    await fs.setDoc(fs.doc(db, 'circles', id, 'members', USER.uid), {name: ME.name, photo: USER.photoURL || '', ...stats(), at: fs.serverTimestamp()});
    ME.circles = [...ME.circles.filter(x => x.id !== id), {id, name: String(c.data().name || '').slice(0, 40)}]; await saveMe();
    el('lgCode').value = ''; CUR = id; store.set('zad-circle', id); renderCircles(); watchFeeds();
    post(id, 'join', 'all'); toast('انضممت إلى ' + c.data().name);
  }catch(e){ showErr('تعذر الانضمام: ' + (e.code || e.message)); }
}
async function leaveCircle(){
  if(!CUR || !window.confirm('تغادر هذه الرابطة؟')) return;
  const {fs, db} = FX;
  try{ await fs.deleteDoc(fs.doc(db, 'circles', CUR, 'members', USER.uid)); }catch(e){}
  ME.circles = ME.circles.filter(c => c.id !== CUR); await saveMe();
  CUR = ME.circles[0] ? ME.circles[0].id : ''; store.set('zad-circle', CUR); renderCircles(); watchFeeds();
}

/* ---------- عرض الرابطة ---------- */
// المعرّف الحقيقي يُكتب بعد بيانات المستند، فلا ينتحله حقل id مكتوب داخلها
const row = d => ({...d.data(), id: d.id});
const nz = v => Math.max(0, Math.min(1e6, Math.floor(Number(v)) || 0));
let circleUnsubs = [], MEMBERS = [], CHS = [], PROG = {};
function renderCircles(){
  const tabs = el('lgTabs');
  if(!ME.circles.length){ tabs.innerHTML = '<p class="small muted" style="margin:0">لسه مش في أي رابطة. أنشئ واحدة وادعُ أهلك وأصحابك، أو انضم بكود.</p>'; el('lgCircle').hidden = true; return; }
  if(!ME.circles.some(c => c.id === CUR)) CUR = ME.circles[0].id;
  tabs.innerHTML = ME.circles.map(c => `<button data-c="${esc(c.id)}" aria-pressed="${c.id === CUR}">${esc(c.name)}</button>`).join('');
  openCircle(CUR);
}
let opened = '';
function openCircle(id){
  el('lgCircle').hidden = false;
  const c = ME.circles.find(x => x.id === id); if(!c) return;
  el('lgCName').textContent = c.name; el('lgCCode').textContent = c.id;
  if(opened === id && circleUnsubs.length) return;
  circleUnsubs.forEach(f => f()); circleUnsubs = []; opened = id; MEMBERS = []; CHS = []; PROG = {};
  const {fs, db} = FX;
  circleUnsubs.push(fs.onSnapshot(fs.collection(db, 'circles', id, 'members'), s => { MEMBERS = s.docs.map(d => row(d)); renderRank(); renderCh(); }, () => {}));
  circleUnsubs.push(fs.onSnapshot(fs.collection(db, 'circles', id, 'challenges'), s => {
    CHS = s.docs.map(d => row(d)).sort((a, b) => (b.at?.seconds || 0) - (a.at?.seconds || 0));
    CHS.forEach(ch => { if(PROG[ch.id]) return; PROG[ch.id] = {};
      circleUnsubs.push(fs.onSnapshot(fs.collection(db, 'circles', id, 'challenges', ch.id, 'progress'), p => { PROG[ch.id] = Object.fromEntries(p.docs.map(d => [d.id, nz(d.data().n)])); renderCh(); }, () => {})); });
    renderCh();
  }, () => {}));
  renderFeed();
}
function renderRank(){
  const wk = weekKey(), today = dkey(new Date());
  const L = MEMBERS.map(m => ({...m, p: m.wk === wk ? Math.min(63, nz(m.pts)) : 0, streak: nz(m.streak), n: Math.min(5, nz(m.n)), t: m.d === today})).sort((a, b) => b.p - a.p);
  el('lgRank').innerHTML = L.map((m, i) => `<li class="${m.id === USER.uid ? 'me' : ''}">
    <span class="rk">${['🥇','🥈','🥉'][i] || ar(i + 1)}</span>
    <span class="nm"><b>${esc(String(m.name || 'بدون اسم').slice(0, 40))}</b><small>${m.t ? `صلّى ${ar(m.n || 0)} من ٥ اليوم${m.q ? ' · ورد القرآن ✓' : ''}${m.am ? ' · الصباح ✓' : ''}${m.pm ? ' · المساء ✓' : ''}` : 'لم يسجّل اليوم بعد'}${m.streak > 1 ? ` · 🔥 ${ar(m.streak)} يوم` : ''}</small></span>
    <span class="pt">${ar(m.p)}<small> نقطة</small></span>
    ${m.id === USER.uid ? '' : `<span class="ac"><button data-cheer="${esc(m.id)}" title="شجّعه">👏</button><button data-remind="${esc(m.id)}" title="ذكّره">🔔</button></span>`}
  </li>`).join('') || '<li class="muted small">جارٍ التحميل…</li>';
}
const PRESETS = {
  khatma:{title:'ختمة جماعية', target:604, kind:'group', unit:'صفحة'},
  istighfar:{title:'١٠٠٠ استغفار', target:1000, kind:'each', unit:'مرة'},
  salawat:{title:'١٠٠٠ صلاة على النبي ﷺ', target:1000, kind:'each', unit:'مرة'},
  duha:{title:'صلاة الضحى ٧ أيام', target:7, kind:'each', unit:'يوم'},
  qiyam:{title:'قيام الليل ٧ ليالٍ', target:7, kind:'each', unit:'ليلة'}
};
function renderCh(){
  const box = el('lgChList');
  if(!CHS.length){ box.innerHTML = '<p class="muted small">لا توجد تحديات بعد. ابدأ واحدًا وشارك رابطتك فيه.</p>'; return; }
  const nm = id => (MEMBERS.find(m => m.id === id) || {}).name || '…';
  box.innerHTML = CHS.map(ch => {
    const P = PROG[ch.id] || {}, mine = P[USER.uid] || 0, total = Object.values(P).reduce((a, b) => a + b, 0);
    const done = ch.kind === 'group' ? total : mine, pc = Math.min(100, Math.round(done / Math.max(1, nz(ch.target)) * 100));
    const step = ch.target >= 100 ? [1, 10, 100] : ch.target >= 20 ? [1, 5] : [1];
    const rows = Object.entries(P).sort((a, b) => b[1] - a[1]).map(([u, n]) => `<span>${esc(nm(u))}: ${ar(n)}</span>`).join('');
    return `<div class="lgch"><div class="lghead"><b>${esc(ch.title)}</b><small>${ch.kind === 'group' ? `للرابطة: ${ar(total)} من ${ar(ch.target)} ${esc(ch.unit)}` : `نصيبك: ${ar(mine)} من ${ar(ch.target)} ${esc(ch.unit)}`}</small></div>
      <div class="bar"><i style="width:${pc}%"></i></div>
      <div class="hactions">${step.map(s => `<button class="btn" data-add="${esc(ch.id)}" data-n="${s}">+${ar(s)}</button>`).join('')}${mine ? `<button class="btn" data-add="${esc(ch.id)}" data-n="-1">−١</button>` : ''}${ch.by === USER.uid ? `<button class="btn" data-del="${esc(ch.id)}">حذف</button>` : ''}</div>
      ${rows ? `<div class="lgwho small">${rows}</div>` : ''}</div>`;
  }).join('');
}
async function addChallenge(){
  const v = el('lgChPreset').value;
  let ch = PRESETS[v];
  if(v === 'custom'){
    const title = el('lgChTitle').value.trim(), target = Math.max(1, Math.min(100000, +el('lgChTarget').value || 0));
    if(!title){ toast('اكتب اسم التحدي'); return; }
    ch = {title, target, kind: el('lgChKind').value, unit: 'مرة'};
  }
  const {fs, db} = FX;
  try{
    await fs.addDoc(fs.collection(db, 'circles', CUR, 'challenges'), {...ch, by: USER.uid, at: fs.serverTimestamp()});
    el('lgChForm').hidden = true; post(CUR, 'ch', 'all', ch.title); toast('بدأ التحدي، بالتوفيق');
  }catch(e){ showErr('تعذر إضافة التحدي: ' + (e.code || e.message)); }
}
async function addProgress(chId, n){
  const {fs, db} = FX, ch = CHS.find(c => c.id === chId); if(!ch) return;
  const before = (PROG[chId] || {})[USER.uid] || 0, after = Math.max(0, before + n);
  try{
    await fs.setDoc(fs.doc(db, 'circles', CUR, 'challenges', chId, 'progress', USER.uid), {n: after, at: fs.serverTimestamp()});
    if(ch.kind === 'each' && before < ch.target && after >= ch.target) post(CUR, 'chdone', 'all', ch.title);
    if(navigator.vibrate) navigator.vibrate(12);
  }catch(e){ toast('تعذر الحفظ، حاول مرة أخرى'); }
}

/* ---------- الأخبار والتشجيع والإشعارات ---------- */
const MSG = {
  cheer: (f, t) => `👏 ${f} يشجّعك: بارك الله فيك، واصل`,
  remind: (f, t) => `🔔 ${f} يذكّرك: لا تنسَ صلاتك وأذكارك ووردك`,
  done: (f, t) => `✅ ${f} أتمّ الصلوات الخمس اليوم`,
  join: (f, t) => `🤝 ${f} انضم إلى الرابطة`,
  ch: (f, t) => `🏁 ${f} بدأ تحديًا جديدًا: ${t}`,
  chdone: (f, t) => `🎯 ${f} أتمّ نصيبه في تحدي «${t}»`,
  cheerall: (f, t) => `👏 ${f} يشجّع الجميع: ثبّتنا الله وإياكم على الطاعة`
};
async function post(cid, kind, to, t){
  if(!USER || !FX) return;
  const {fs, db} = FX;
  try{ await fs.addDoc(fs.collection(db, 'circles', cid, 'feed'), {from: USER.uid, fromName: ME.name, to, kind, t: (t || '').slice(0, 60), at: fs.serverTimestamp()}); }catch(e){}
}
let feedUnsubs = [], FEED = {};
function watchFeeds(){
  if(!FX || !USER) return;
  const ids = ME.circles.map(c => c.id).sort().join(',');
  if(watchFeeds.ids === ids && feedUnsubs.length) return;
  watchFeeds.ids = ids; feedUnsubs.forEach(f => f()); feedUnsubs = []; FEED = {};
  const {fs, db} = FX;
  ME.circles.forEach(c => {
    let first = true;
    feedUnsubs.push(fs.onSnapshot(fs.query(fs.collection(db, 'circles', c.id, 'feed'), fs.orderBy('at', 'desc'), fs.limit(30)), s => {
      FEED[c.id] = s.docs.map(d => row(d));
      const seen = store.get('zad-feed-seen', 0);
      let maxT = seen;
      s.docChanges().forEach(ch => {
        if(ch.type !== 'added') return;
        const m = ch.doc.data(), t = (m.at && m.at.toMillis) ? m.at.toMillis() : Date.now();
        if(first || t <= seen || m.from === USER.uid) return;
        if(m.to !== 'all' && m.to !== USER.uid) return;
        const txt = (MSG[m.kind] || (() => ''))(m.fromName || '', m.t || '');
        if(txt){ toast(txt); if(typeof fireNotify === 'function') fireNotify(c.name, txt); }
        maxT = Math.max(maxT, t);
      });
      if(first){ const top = FEED[c.id][0]; if(top && top.at && top.at.toMillis) maxT = Math.max(maxT, top.at.toMillis()); }
      first = false; _set.call(store, 'zad-feed-seen', maxT);
      if(c.id === CUR) renderFeed();
    }, () => {}));
  });
}
function renderFeed(){
  const L = FEED[CUR] || [], box = el('lgFeed');
  box.innerHTML = L.filter(m => m.to === 'all' || m.to === USER.uid || m.from === USER.uid).map(m => {
    const toName = m.to !== 'all' ? ((MEMBERS.find(x => x.id === m.to) || {}).name || '') : '';
    const txt = (MSG[m.kind] || (() => ''))(m.from === USER.uid ? ME.name + ' (أنت)' : m.fromName, m.t || '') + (toName && m.from === USER.uid ? ` ← ${toName}` : '');
    const tm = m.at && m.at.toDate ? m.at.toDate().toLocaleString('ar-EG', {weekday:'short', hour:'numeric', minute:'2-digit'}) : '';
    return `<li><span>${esc(txt)}</span><small>${esc(tm)}</small></li>`;
  }).join('') || '<li class="muted small">لا أخبار بعد.</li>';
}

/* ---------- ربط الأزرار ---------- */
function bind(){
  el('lgGoogle').onclick = googleIn; el('lgLink').onclick = googleIn; el('lgGuest').onclick = guestIn; el('lgOutBtn').onclick = logout;
  el('lgNameSave').onclick = async () => { const n = el('lgNameIn').value.trim().slice(0, 30); if(!n) return; ME.name = n; store.set('zad-myname', n); el('lgName').textContent = n; await saveMe(); publishStats(); toast('حُفظ اسمك'); };
  el('lgCreate').onclick = createCircle; el('lgJoin').onclick = joinCircle; el('lgLeave').onclick = leaveCircle;
  el('lgTabs').onclick = e => { const b = e.target.closest('[data-c]'); if(!b) return; CUR = b.dataset.c; store.set('zad-circle', CUR); renderCircles(); };
  el('lgInvite').onclick = async () => {
    const c = ME.circles.find(x => x.id === CUR); if(!c) return;
    const url = location.href.split('#')[0].split('?')[0] + '#join=' + c.id;
    const text = `انضم لرابطتي «${c.name}» على زاد المسلم نتشجع على الصلاة والأذكار والقرآن 🤍\nالكود: ${c.id}\n${url}`;
    if(navigator.share){ try{ await navigator.share({title:'زاد المسلم', text}); return; }catch(e){ if(e.name === 'AbortError') return; } }
    try{ await navigator.clipboard.writeText(text); toast('نُسخت الدعوة، ابعتها لأصحابك'); }catch(e){ window.prompt('انسخ الدعوة:', text); }
  };
  el('lgCheerAll').onclick = () => { post(CUR, 'cheerall', 'all'); toast('وصل تشجيعك للرابطة'); };
  el('lgRank').onclick = e => {
    const c = e.target.closest('[data-cheer]'), r = e.target.closest('[data-remind]');
    if(c){ post(CUR, 'cheer', c.dataset.cheer); toast('وصل تشجيعك 👏'); c.disabled = true; }
    if(r){ post(CUR, 'remind', r.dataset.remind); toast('وصل التذكير 🔔'); r.disabled = true; }
  };
  el('lgChNew').onclick = () => { el('lgChForm').hidden = !el('lgChForm').hidden; };
  el('lgChPreset').onchange = e => { el('lgChCustom').hidden = e.target.value !== 'custom'; };
  el('lgChAdd').onclick = addChallenge;
  el('lgChList').onclick = e => {
    const a = e.target.closest('[data-add]'), d = e.target.closest('[data-del]');
    if(a) addProgress(a.dataset.add, +a.dataset.n);
    if(d && window.confirm('تحذف التحدي؟')) FX.fs.deleteDoc(FX.fs.doc(FX.db, 'circles', CUR, 'challenges', d.dataset.del)).catch(() => {});
  };
}
bind();

// رابط الدعوة: #join=CODE
function joinFromHash(){
  const m = decodeURIComponent(location.hash).match(/^#join=([A-Za-z0-9]{6})$/);
  if(!m) return;
  store.set('zad-join', m[1].toUpperCase()); el('lgCode').value = m[1].toUpperCase();
  location.hash = 'league';
  toast('سجّل دخولك ثم اضغط «انضمام»');
  load().then(() => { if(USER){ store.set('zad-join', ''); joinCircle(); } }).catch(() => {});
}
addEventListener('hashchange', joinFromHash); joinFromHash();

// نحمّل Firebase فورًا لو المستخدم داخل قبل كده، أو عند فتح شاشة الرابطة
if(store.get('zad-cloud', false)) load().catch(() => {});
new IntersectionObserver((es, ob) => { if(es.some(e => e.isIntersecting)){ ob.disconnect(); load().catch(() => {}); } }).observe(el('league'));
document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'visible' && USER){ publishStats(); } else if(USER){ push(); } });
