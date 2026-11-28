{
/* 投稿キット：予定・カテゴリ別・日付別の3画面＋投稿詳細。
   データは KIT_PREVIEW（プレビュー）か、Edge Function「kit-api」（鍵付きURL）から読む */
const C = window.KIT_CONFIG;
const PV = window.KIT_PREVIEW || null;
const $app = document.getElementById('app');
const $tabs = document.getElementById('tabs');
const $bar = document.getElementById('bar');
const $back = document.getElementById('back');
const $toast = document.getElementById('toast');
const STATUS = {draft:'作成中', ready:'準備完了', published:'公開済'};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store = {get(k, d){ try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch(e){ return d; } },
               set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch(e){} }};
let tid;
function toast(msg, ng){ $toast.textContent = msg; $toast.classList.toggle('ng', !!ng); $toast.classList.add('on'); clearTimeout(tid); tid = setTimeout(() => $toast.classList.remove('on'), ng ? 4200 : 1800); }

/* ---------- 日付（日本時間） ---------- */
const fmtDay = new Intl.DateTimeFormat('ja-JP', {timeZone:C.timeZone, month:'numeric', day:'numeric', weekday:'short'});
const fmtTime = new Intl.DateTimeFormat('ja-JP', {timeZone:C.timeZone, hour:'2-digit', minute:'2-digit'});
const dayKey = d => new Intl.DateTimeFormat('sv-SE', {timeZone:C.timeZone}).format(d);
const t = p => p.scheduled_at ? new Date(p.scheduled_at).getTime() : 0;

/* ---------- 鍵（URLの # の後ろに付く合言葉。サーバーの記録には残らない） ---------- */
function takeKey(){
  const m = location.hash.match(/[&#]k=([A-Za-z0-9_-]{20,})/);
  if(m) store.set('kit.key', m[1]);   // URLから消さない（このままブックマークできるように）
  return store.get('kit.key', null);
}
async function call(body){
  const key = takeKey(); if(!key) throw Object.assign(new Error('鍵がありません'), {nokey:true});
  const r = await fetch(C.supabaseUrl + '/functions/v1/kit-api', {method:'POST', headers:{'Content-Type':'application/json', 'apikey':C.publishableKey}, body:JSON.stringify({...body, key})});
  if(r.status === 403) throw Object.assign(new Error('鍵が正しくありません'), {nokey:true});
  if(!r.ok) throw new Error('サーバーの応答：HTTP ' + r.status);
  return r.json();
}
/* データ：一覧は軽い項目だけ、詳細は開いた記事の本文と画像だけを読む */
let LIST = null, MAGS = null;
async function load(){
  if(LIST) return;
  if(PV){ MAGS = PV.magazines; LIST = PV.posts.map(({body_md, x_text, post_images, ...p}) => p); return; }
  const j = await call({op:'list'}); MAGS = j.magazines; LIST = j.posts;
}
async function getPost(id){
  if(PV){ const p = PV.posts.find(x => x.id === id); return p && {...p, post_images:(p.post_images || []).map(i => ({...i, url: PV.images[i.storage_path]}))}; }
  return (await call({op:'post', id})).post;
}
const magName = id => (MAGS || []).find(m => m.id === id)?.name || '';
const showPub = () => store.get('kit.showPublished', false);

/* ---------- 一覧の部品 ---------- */
function card(p, opt = {}){
  return `<li><a class="card ${opt.big ? 'big' : ''}" href="#post-${esc(p.id)}">
    <div class="meta"><span class="time">${esc(opt.timeOnly ? fmtTime.format(new Date(p.scheduled_at)) : (p.scheduled_at ? fmtDay.format(new Date(p.scheduled_at)) + ' ' + fmtTime.format(new Date(p.scheduled_at)) : '日時未定'))}</span>
    <span class="chip ${esc(p.status)}">${esc(STATUS[p.status] || '')}</span>${opt.noMag ? '' : `<span class="mag">${esc(magName(p.magazine_id))}</span>`}</div>
    <div class="t">${esc(p.title)}</div></a></li>`;
}
const list = (ps, opt) => `<ul class="list">${ps.map(p => card(p, opt)).join('')}</ul>`;
const empty = msg => `<p class="empty">${esc(msg)}</p>`;
function pubToggle(){
  return `<label class="toggle"><input type="checkbox" id="pub" ${showPub() ? 'checked' : ''}><span>公開済みも表示</span></label>`;
}
function bindToggle(){ const c = document.getElementById('pub'); if(c) c.onchange = () => { store.set('kit.showPublished', c.checked); route(); }; }
const visible = ps => ps.filter(p => showPub() || p.status !== 'published');

/* ---------- 画面 ---------- */
function homeView(){
  const tk = dayKey(new Date()), now = Date.now();
  const open = LIST.filter(p => p.status !== 'published' && p.scheduled_at);
  const today = open.filter(p => dayKey(new Date(p.scheduled_at)) === tk).sort((a, b) => t(a) - t(b));
  const later = open.filter(p => t(p) > now && dayKey(new Date(p.scheduled_at)) !== tk).sort((a, b) => t(a) - t(b));
  $app.innerHTML = `<section class="block today"><h1>今日の投稿 <small>${esc(fmtDay.format(new Date()))}</small></h1>
      ${today.length ? list(today, {big:true, timeOnly:true}) : empty('今日の投稿はありません')}</section>
    <section class="block"><h2>これからの投稿 <small>${later.length}件</small></h2>${later.length ? list(later) : empty('予定はありません')}</section>`;
}
function categoryView(id){
  id = id || store.get('kit.cat', MAGS[0]?.id); store.set('kit.cat', id);
  const count = mid => visible(LIST.filter(p => p.magazine_id === mid)).length;
  const ps = visible(LIST.filter(p => p.magazine_id === id)).sort((a, b) => t(b) - t(a));
  const m = MAGS.find(x => x.id === id);
  $app.innerHTML = `<div class="cats" role="tablist">${MAGS.map(x => `<a role="tab" aria-selected="${x.id === id}" href="#category-${esc(x.id)}" class="${x.id === id ? 'on' : ''}" style="--c:${esc(x.color)}"><span>${esc(x.name)}</span><b>${count(x.id)}件</b></a>`).join('')}</div>
    <section class="block"><div class="head"><h1 style="--c:${esc(m?.color)}" class="cat">${esc(m?.name)}</h1>${pubToggle()}</div>
    ${ps.length ? list(ps, {noMag:true}) : empty('記事はありません')}</section>`;
  bindToggle();
}
function datesView(){
  const tk = dayKey(new Date()), st = new Date(tk + 'T00:00:00+09:00').getTime();
  const ps = visible(LIST.filter(p => p.scheduled_at));
  const up = ps.filter(p => t(p) >= st).sort((a, b) => t(a) - t(b));      // 今日から近い順
  const past = ps.filter(p => t(p) < st).sort((a, b) => t(b) - t(a));     // 過去は新しい順
  const group = arr => { let html = '', k = null;
    for(const p of arr){ const d = dayKey(new Date(p.scheduled_at));
      if(d !== k){ html += (k ? '</ul>' : '') + `<h2 class="day ${d === tk ? 'is-today' : ''}">${esc(fmtDay.format(new Date(p.scheduled_at)))}${d === tk ? '<em>今日</em>' : ''}</h2><ul class="list">`; k = d; }
      html += card(p, {timeOnly:true}); }
    return html ? html + '</ul>' : ''; };
  $app.innerHTML = `<section class="block"><div class="head"><h1>日付別</h1>${pubToggle()}</div>
    ${up.length ? group(up) : empty('これからの記事はありません')}
    ${past.length ? `<h2 class="pasthead">過去の記事</h2>${group(past)}` : ''}</section>`;
  bindToggle();
}
let CUR = null;
/* 本文の最後の行がハッシュタグだけなら、本文から切り離して別枠に出す */
function splitTags(md, extra){
  const lines = (md || '').replace(/\s+$/, '').split('\n');
  const last = (lines[lines.length - 1] || '').trim();
  let tags = [];
  if(/^(#[^\s#]+\s*)+$/.test(last)){ tags = last.split(/\s+/).filter(Boolean); lines.pop(); }
  if(!tags.length && Array.isArray(extra)) tags = extra.map(t => String(t).startsWith('#') ? String(t) : '#' + t);
  return {body: lines.join('\n').replace(/\s+$/, '') + '\n', tags};
}
async function postView(id){
  const p = await getPost(id); if(!p){ $app.innerHTML = empty('記事が見つかりません'); return; }
  const imgs = (p.post_images || []).sort((a, b) => a.sort - b.sort);
  const header = imgs.find(i => i.kind === 'header');
  const sp = splitTags(p.body_md, p.hashtags);
  CUR = {p, header, body: sp.body, tags: sp.tags};
  let md = sp.body;
  for(const im of imgs.filter(i => i.kind === 'inline')) md = md.split('(image:' + im.file_name + ')').join('(' + im.url + ')');
  const html = DOMPurify.sanitize(marked.parse(md, {gfm:true, breaks:true}));
  const isData = header && String(header.url).startsWith('data:');
  $app.innerHTML = `<section class="sec"><h2>タイトル</h2><p class="ttl">${esc(p.title)}</p><div class="row"><button type="button" data-act="title">タイトルをコピー</button></div></section>
   <section class="sec"><h2>見出し画像</h2>${header ? `<img class="img" src="${esc(header.url)}" alt="見出し画像" width="1280" height="670"><div class="row"><button type="button" data-act="image">画像を保存</button>${isData ? '' : `<a class="lnk" href="${esc(header.url)}" target="_blank" rel="noopener">画像を開く</a>`}</div><p class="hint">保存できないときは、画像を長押しして保存してください。</p>` : empty('見出し画像はまだありません')}</section>
   <section class="sec"><h2>ハッシュタグ</h2>${sp.tags.length ? `<p class="hint" style="margin-top:0">noteの公開設定で入れてください。タグを押すと1つずつコピーできます。</p><div class="tags">${sp.tags.map((t, i) => `<button type="button" class="tag" data-act="tag" data-i="${i}">${esc(t)}</button>`).join('')}</div><div class="row"><button type="button" data-act="tags">まとめてコピー</button></div>` : empty('ハッシュタグはありません')}</section>
   <section class="sec"><h2>本文</h2><div class="row" style="margin-top:0"><button type="button" data-act="body">本文を全文コピー</button></div>
     <article class="art">${html}</article>
     <div class="row"><button type="button" data-act="body">本文を全文コピー</button><button type="button" class="ghost" data-act="raw">原文を表示</button></div>
     <div class="row" id="verify"><button type="button" data-act="rich">書式付きでコピー</button><button type="button" class="ghost" data-act="verify">コピー内容を確認</button></div>
     <p class="vres" id="vres" aria-live="polite"></p>
     <textarea class="raw" id="raw" readonly hidden></textarea></section>
   <section class="sec"><h2>X投稿文</h2><p class="xt" id="xt"></p><div class="row"><button type="button" data-act="x">X投稿文をコピー</button></div></section>`;
  document.getElementById('raw').value = sp.body;
  document.getElementById('xt').innerHTML = esc(p.x_text).replace('（noteのURL）', '<mark>（noteのURL）</mark>');
}

/* ---------- コピーと保存 ---------- */
/* 予備のコピー（古い方式）。iPhoneでは「選択できていないのに成功を返す」ことがあるため、
   画面内に置いた編集可能な欄を実際に全選択できたか確かめてからコピーし、確かめられなければ失敗扱いにする */
function copyFallback(text){
  const ta = document.createElement('textarea'); ta.value = text;
  ta.setAttribute('aria-hidden', 'true'); ta.contentEditable = 'true';
  ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;padding:0;border:0;opacity:0.01;font-size:16px;z-index:-1';
  document.body.appendChild(ta);
  let ok = false;
  try {
    ta.focus({preventScroll:true}); ta.select(); ta.setSelectionRange(0, text.length);
    const selected = ta.selectionEnd - ta.selectionStart === text.length;
    if(selected) ok = document.execCommand('copy') === true;
  } catch(e){}
  ta.blur(); ta.remove(); return ok;
}
/* 本文の書き込み：Markdown原文を text/plain だけで書く（ChatGPTのコードブロックのコピーと同じ形）。
   rich=true のときは text/html（書式付き）も一緒に書く */
async function writeClipboard(text, html){
  const cb = navigator.clipboard;
  if(cb && window.isSecureContext){
    try {
      if(html && window.ClipboardItem && cb.write){
        // iPhoneのSafariは、タップの処理の中で ClipboardItem を同期的に作る必要がある
        await cb.write([new ClipboardItem({'text/plain': new Blob([text], {type:'text/plain'}), 'text/html': new Blob([html], {type:'text/html'})})]);
      } else {
        await cb.writeText(text);
      }
      return {ok:true, how:'api'};
    } catch(e){ if(html) return {ok:false, reason:e && e.name}; var reason = e && e.name; }
  }
  if(html) return {ok:false, reason:'unsupported'};
  return copyFallback(text) ? {ok:true, how:'legacy'} : {ok:false, reason};
}
let LAST = null;   // 直前に本文としてコピーした内容（確認用）
async function copyText(text, label, html){
  if(!text){ toast(label + 'がありません', true); return; }
  const r = await writeClipboard(text, html);
  if(r.ok){
    if(label === '本文'){ LAST = text; const v = document.getElementById('verify'); if(v) v.hidden = false; }
    return toast(label === '本文' ? 'コピーしました（' + text.length + '文字）' : 'コピーしました');
  }
  toast('コピーできませんでした' + (r.reason ? '（' + r.reason + '）' : '') + '。「原文を表示」を長押しして全選択し、コピーしてください', true);
  if(label === '本文'){ const raw = document.getElementById('raw'); raw.hidden = false; raw.focus(); raw.select(); }
}
/* クリップボードの中身を実際に読み出して、Markdown原文と照合する（iPhoneでは「ペースト」の確認が出る） */
const stats = s => ({chars:s.length, lines:s.split('\n').length, h:(s.match(/^#{2,3} /gm) || []).length, code:Math.floor((s.match(/^```/gm) || []).length / 2), bold:(s.match(/\*\*[^*\n]+\*\*/g) || []).length});
async function verifyClipboard(){
  const out = document.getElementById('vres'); const want = CUR && CUR.body;
  if(!want){ return; }
  let got;
  try { got = await navigator.clipboard.readText(); }
  catch(e){ out.className = 'vres ng'; out.textContent = '読み出せませんでした（' + (e && e.name) + '）。「ペースト」の確認が出たら、それをタップしてください。'; return; }
  got = got.replace(/\r\n?/g, '\n');
  const a = stats(want), b = stats(got);
  const row = (k, n) => `${n}：原文 ${a[k]} ／ クリップボード ${b[k]}${a[k] === b[k] ? '' : ' ← 違います'}`;
  if(got === want){ out.className = 'vres ok'; out.textContent = '一致しました。Markdown原文がそのまま入っています。\n' + [row('chars','文字数'), row('h','見出し'), row('code','コード'), row('bold','太字')].join('\n'); return; }
  let i = 0; while(i < got.length && got[i] === want[i]) i++;
  out.className = 'vres ng';
  out.textContent = '一致しません。もう一度「本文を全文コピー」を押してください。\n' + [row('chars','文字数'), row('lines','行数'), row('h','見出し'), row('code','コード'), row('bold','太字')].join('\n') + '\n最初に違う位置：' + (i + 1) + '文字目「' + want.slice(i, i + 12) + '」';
}
/* 書式付き（HTML）：noteが見出し・太字・コードとして受け取れる素直なHTMLにする */
function noteHtml(md){
  return DOMPurify.sanitize(marked.parse(md, {gfm:true, breaks:false}), {ALLOWED_TAGS:['h2','h3','p','strong','em','b','i','ul','ol','li','pre','code','blockquote','a','br','hr','del'], ALLOWED_ATTR:['href']});
}
function dataBlob(u){ const [m, d] = u.split(','); const bin = atob(d); const a = new Uint8Array(bin.length); for(let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new Blob([a], {type: m.slice(5).split(';')[0]}); }
let DL = null;
if(window.claude && window.claude.use){ window.claude.use('downloads').then(d => { DL = d; }).catch(() => {}); }
async function saveImage(){
  if(!CUR || !CUR.header){ toast('見出し画像がありません', true); return; }
  const h = CUR.header;
  try {
    const blob = String(h.url).startsWith('data:') ? dataBlob(h.url) : await (await fetch(h.url)).blob();
    if(DL){ try { await DL.save({filename:h.file_name, data:blob}); toast('保存しました'); } catch(e){ if(!(e && e.code === 'declined')) toast('この画面では保存できません。画像を長押しして保存してください', true); } return; }
    const file = new File([blob], h.file_name, {type: blob.type || 'image/png'});
    if(navigator.canShare && navigator.canShare({files:[file]})){ try { await navigator.share({files:[file]}); return; } catch(e){ if(e && e.name === 'AbortError') return; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = h.file_name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast('保存しました');
  } catch(e){ toast('保存できませんでした。画像を長押しして保存してください', true); }
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if(!b || !CUR) return;
  const a = b.dataset.act;
  if(a === 'title') copyText(CUR.p.title, 'タイトル');
  else if(a === 'x') copyText(CUR.p.x_text, 'X投稿文');
  else if(a === 'body') copyText(CUR.body, '本文');
  else if(a === 'rich') copyText(CUR.body, '本文', noteHtml(CUR.body));
  else if(a === 'verify') verifyClipboard();
  else if(a === 'tags') copyText(CUR.tags.join(' '), 'ハッシュタグ');
  else if(a === 'tag') copyText(CUR.tags[+b.dataset.i], 'ハッシュタグ');
  else if(a === 'image') saveImage();
  else if(a === 'raw'){ const r = document.getElementById('raw'); r.hidden = !r.hidden; }
});

/* ---------- 画面の切り替え ---------- */
let lastList = '#home', inApp = false;
$back.addEventListener('click', () => { if(inApp) history.back(); else location.hash = lastList; });
async function route(){
  takeKey();
  const h = location.hash.replace(/^#/, '').split('&')[0];
  const i = h.indexOf('-'); const view = i < 0 ? (h || 'home') : h.slice(0, i), arg = i < 0 ? '' : h.slice(i + 1);
  const isPost = view === 'post' && arg;
  document.body.classList.toggle('detail', !!isPost);
  $tabs.hidden = !!isPost; $bar.hidden = !isPost; $back.hidden = !isPost;
  $tabs.querySelectorAll('a').forEach(a => a.classList.toggle('on', a.dataset.nav === view));
  CUR = null; $toast.classList.remove('on');
  try {
    await load();
    if(isPost) await postView(arg);
    else { if(view === 'category') categoryView(arg); else if(view === 'dates') datesView(); else homeView(); lastList = location.hash || '#home'; }
    window.scrollTo(0, 0);
  } catch(e){
    $app.innerHTML = e.nokey
      ? `<section class="sec"><p class="err">${esc(e.message)}</p><p class="hint">ブックマークしたURL（またはカレンダーの予定のリンク）から開き直してください。</p></section>`
      : `<section class="sec"><p class="err">読み込めませんでした</p><p class="hint">${esc(e.message)}。通信状態を確かめて、もう一度開いてください。</p><div class="row"><button type="button" onclick="location.reload()">再読み込み</button></div></section>`;
  }
}
window.addEventListener('hashchange', () => { inApp = true; route(); });
route();
}
