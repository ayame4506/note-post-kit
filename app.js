{
/* 編集デスク（旧称：投稿キット）：ホーム／スケジュール／記事一覧の3画面＋記事詳細（note・Xのタブ）＋通知ページ（右上の🔔）。
   データは KIT_PREVIEW（プレビュー）か、Edge Function「kit-api」（鍵付きURL）から読む。
   公開予定は scheduled_at、実際の公開日時は published_at（RSSで判定）で、別々に扱う */
const C = window.KIT_CONFIG;
const PV = window.KIT_PREVIEW || null;
const $app = document.getElementById('app');
const $tabs = document.getElementById('tabs');
const $bar = document.getElementById('bar');
const $back = document.getElementById('back');
const $brand = document.getElementById('brand');
const $abr = document.getElementById('abr');
const $bell = document.getElementById('bell'), $gear = document.getElementById('gear');
const $toast = document.getElementById('toast');
const STATUS = {draft:'作成中', ready:'準備完了', published:'公開済み'};
const SHORT = {java:'Java', it_ai:'考察', ai_editorial:'AI', none:'他'};
const NOTE_NEW = 'https://note.com/notes/new';
const URL_MARK = '（noteのURL）';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store = {get(k, d){ try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch(e){ return d; } },
               set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch(e){} }};
let tid;
function toast(msg, ng){ $toast.textContent = msg; $toast.classList.toggle('ng', !!ng); $toast.classList.add('on'); clearTimeout(tid); tid = setTimeout(() => $toast.classList.remove('on'), ng ? 4200 : 1800); }
const IC = {
  chev:'<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
  ext:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5"/></svg>',
  cal:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5.5" width="16" height="14" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/></svg>',
  copy:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 00-1-1H5a1 1 0 00-1 1v10a1 1 0 001 1h3"/></svg>',
  dl:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/></svg>',
  check:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  note:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3.5h7l4 4V20a.5.5 0 01-.5.5h-10.5a.5.5 0 01-.5-.5V4a.5.5 0 01.5-.5zM14 3.5V8h4M9 12.5h6M9 16h6"/></svg>',
  x:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4l14 16M19 4L5 20"/></svg>',
  prev:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  sun:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/></svg>',
  bell:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16V11a6 6 0 0112 0v5l1.5 2h-15zM10 20.5a2 2 0 004 0"/></svg>',
  next:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
  chat:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5h14a1 1 0 011 1v9a1 1 0 01-1 1h-8l-4 3.5V16H5a1 1 0 01-1-1V6a1 1 0 011-1zM8 9.5h8M8 12.5h5"/></svg>',
  gear:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/></svg>',
  pin:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4h6l-1 5 3 3v1.5H7V12l3-3zM12 13.5V20"/></svg>'
};

/* ---------- 日付（日本時間） ---------- */
const TZ = C.timeZone;
const fmtMD = new Intl.DateTimeFormat('ja-JP', {timeZone:TZ, month:'numeric', day:'numeric'});
const fmtWd = new Intl.DateTimeFormat('ja-JP', {timeZone:TZ, weekday:'short'});
const fmtTime = new Intl.DateTimeFormat('ja-JP', {timeZone:TZ, hour:'2-digit', minute:'2-digit'});
const fmtLong = new Intl.DateTimeFormat('ja-JP', {timeZone:TZ, month:'long', day:'numeric', weekday:'short'});
const dayKey = d => new Intl.DateTimeFormat('sv-SE', {timeZone:TZ}).format(d);   // YYYY-MM-DD
const md = v => { const d = new Date(v); return fmtMD.format(d) + '（' + fmtWd.format(d) + '）'; };
const mdt = v => md(v) + ' ' + fmtTime.format(new Date(v));
const ts = v => v ? new Date(v).getTime() : 0;
const isPub = p => p.status === 'published';
const when = p => isPub(p) ? (p.published_at || p.scheduled_at) : p.scheduled_at;   // カレンダー・並び順に使う日時
const todayStart = () => new Date(dayKey(new Date()) + 'T00:00:00+09:00').getTime();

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
/* データ：一覧は軽い項目だけ（開くたびにRSSで公開判定）、詳細は開いた記事の本文と画像だけを読む */
let LIST = null, MAGS = null, TASKS = [], MORNING = null, PLANNED = [], DAYS_OFF = [], DRAFTS = {}, DRAFTER = null;
async function load(){
  if(LIST) return;
  if(PV){ MAGS = PV.magazines; TASKS = PV.tasks || []; MORNING = PV.morning || null; PLANNED = PV.planned || []; DAYS_OFF = PV.days_off || []; DRAFTS = PV.drafts || {}; DRAFTER = PV.drafter || null; LIST = PV.posts.map(({body_md, x_text, post_images, ...p}) => ({...p, thumb: (post_images || []).filter(i => i.kind === 'header').map(i => PV.images[i.storage_path])[0] || null})); return; }
  const j = await call({op:'list'}); MAGS = j.magazines; LIST = j.posts; TASKS = j.tasks || []; MORNING = j.morning || null; PLANNED = j.planned || []; DAYS_OFF = j.days_off || []; DRAFTS = j.drafts || {}; DRAFTER = j.drafter || null;
}
/* 🔔とアイコンの件数バッジ＝まだ開いていない通知の件数（開いたら減る。返事をするまでは一覧に残る） */
const unread = () => TASKS.filter(t => !t.seen_at);
function syncBadge(){
  const n = unread().length, bc = document.getElementById('bellcount');
  if(bc){ bc.textContent = n > 99 ? '99+' : String(n); bc.hidden = n === 0; }
  try { if(!navigator.setAppBadge) return; n ? navigator.setAppBadge(n) : navigator.clearAppBadge(); } catch(e){}
}
async function getPost(id){
  if(PV){ const p = PV.posts.find(x => x.id === id); return p && {...p, post_images:(p.post_images || []).map(i => ({...i, url: PV.images[i.storage_path]}))}; }
  return (await call({op:'post', id})).post;
}
const mag = id => (MAGS || []).find(m => m.id === id);
const magName = id => mag(id)?.name || '';

/* ---------- noteの下書きの自動作成（状態の表示） ---------- */
const RUNS = '15:30／19:00／22:30／PC起動時';
const DSTATE = {
  none:{l:'未登録', c:'gy'}, queued:{l:'作成待ち', c:'bl'}, claimed:{l:'作成中', c:'or'}, saved:{l:'保存済み', c:'gr'},
  failed:{l:'失敗', c:'ng'}, needs_review:{l:'要確認', c:'ng'}, stale:{l:'原稿とずれあり', c:'or'}, excluded:{l:'自動で作らない', c:'gy'}
};
const draftOf = p => (p && DRAFTS[p.id]) || null;
const draftKey = d => d ? d.state : 'none';
const draftChip = p => { if(isPub(p) || !['draft','ready'].includes(p.status)) return ''; const d = DSTATE[draftKey(draftOf(p))] || DSTATE.none; return `<span class="chip dr ${d.c}">下書き：${d.l}</span>`; };
const STOPS = {none:'動いています', not_started:'まだ開始していません', owner:'本人がオフにしました'};

/* 記事画面の「noteの下書き」欄 */
function draftSec(p){
  const d = draftOf(p), k = draftKey(d), st = DSTATE[k] || DSTATE.none;
  const msg = d && d.last_error_message ? `<span class="derr">${esc(d.last_error_message)}</span>` : '';
  const link = d && d.note_edit_url && /^https:\/\//.test(d.note_edit_url) ? `<a class="lnk" href="${esc(d.note_edit_url)}" target="_blank" rel="noopener">${IC.ext}noteで下書きを開く</a>` : '';
  const desc = {
    none: '準備完了になり、公開まで36時間を切ると自動で作成待ちに入ります。',
    queued: d && d.requested_at ? `依頼済み（次の実行で作成：${RUNS}）。すぐには作られません。` : `作成待ち（次の実行で作成：${RUNS}）。`,
    claimed: 'いまPCで下書きを作っています。',
    saved: `noteに下書きを保存しました${d && d.saved_at ? '（' + esc(mdt(d.saved_at)) + '）' : ''}。`,
    failed: `作成に失敗しました。${msg}もう一度依頼できます。`,
    needs_review: `確認が必要です。${msg}`,
    stale: '原稿が、noteに保存した下書きから変わっています。作り直すときは「下書き作成を依頼する」を押してください。',
    excluded: 'この記事は、下書きを自動で作りません。作りたいときは「下書き作成を依頼する」を押してください。'
  }[k] || '';
  const off = DRAFTER && !DRAFTER.enabled ? `<p class="hint warn">いまは下書きの自動作成が止まっています（${esc(STOPS[DRAFTER.stop_reason] || DRAFTER.stop_reason || '')}）。依頼しても、<a href="#settings">設定</a>でオンに戻すまで作られません。</p>` : '';
  const canReq = k !== 'claimed', canEx = k !== 'excluded' && k !== 'claimed';
  return `<div class="sh"><h2>noteの下書き</h2><span class="chip dr ${st.c}">${st.l}</span></div>
    <p class="ddesc">${desc}</p>${link}${off}
    <div class="row dbtns">${canReq ? `<button type="button" class="ghost" data-dreq="${esc(p.id)}">下書き作成を依頼する</button>` : ''}${canEx ? `<button type="button" class="ghost" data-dex="${esc(p.id)}">自動で作らない</button>` : ''}</div>`;
}
async function draftAct(btn, op){
  const id = btn.dataset.dreq || btn.dataset.dex; btn.disabled = true;
  try {
    if(PV){ DRAFTS[id] = {...(DRAFTS[id] || {post_id:id}), state: op === 'draft_request' ? 'queued' : 'excluded', requested_at: op === 'draft_request' ? new Date().toISOString() : (DRAFTS[id] || {}).requested_at}; }
    else { const r = await call({op, id}); if(r.ok === false){ toast(r.error || 'できませんでした', true); btn.disabled = false; return; } DRAFTS = r.drafts || DRAFTS; DRAFTER = r.drafter || DRAFTER; }
    toast(op === 'draft_request' ? `依頼しました（次の実行で作成：${RUNS}）` : '自動で作らないようにしました');
    const el = document.getElementById('draftsec'), p = CUR && CUR.p; if(el && p) el.innerHTML = draftSec(p);
  } catch(e){ btn.disabled = false; toast('できませんでした（' + e.message + '）', true); }
}

/* ---------- 設定：下書きの自動作成のオン／オフ ---------- */
function settingsView(){
  const d = DRAFTER;
  const cnt = {}; for(const x of Object.values(DRAFTS)) cnt[x.state] = (cnt[x.state] || 0) + 1;
  const sum = Object.entries(cnt).map(([k, n]) => `<span class="chip dr ${(DSTATE[k] || DSTATE.none).c}">${(DSTATE[k] || {l:k}).l} ${n}</span>`).join('');
  const on = !!(d && d.enabled);
  const t = v => v ? esc(mdt(v)) : '—';
  $app.innerHTML = `<h1 class="pt">${IC.gear}設定</h1>
    <section class="panel"><div class="ptrow sh2 ph"><span>noteの下書きの自動作成</span>${d ? `<button type="button" class="pswitch${on ? ' on' : ''}" id="dswitch" role="switch" aria-checked="${on}"><span class="knob"></span><span class="pl">${on ? 'オン' : 'オフ'}</span></button>` : ''}</div>
      <div class="pbody">${d ? `<dl class="kv">
        <dt>状態</dt><dd>${on ? '<b class="okc">オン（作成待ちの記事を下書きにします）</b>' : '<b class="ngc">オフ（止まっています）</b>'}</dd>
        <dt>${on ? '止まった理由' : '止まっている理由'}</dt><dd>${esc(STOPS[d.stop_reason] || d.stop_reason || '—')}${d.stop_detail && d.stop_reason !== 'none' ? `<br><small>${esc(d.stop_detail)}</small>` : ''}</dd>
        <dt>続けて失敗した回数</dt><dd>${esc(d.consecutive_failures)}回</dd>
        ${d.paused_until ? `<dt>一時停止</dt><dd>${t(d.paused_until)}まで</dd>` : ''}
        <dt>最後に変わった日時</dt><dd>${t(d.updated_at)}</dd>
        <dt>記事ごとの状態</dt><dd>${sum || '—'}</dd></dl>
      <p class="hint">オンのとき、PCのプログラムが ${RUNS} に、作成待ちの記事をnoteの下書きとして保存します（公開はしません）。オンに戻すと、止まっていた理由と失敗の回数を消してから再開します。</p>`
      : '<p class="hint">設定が見つかりません。</p>'}</div>
    </section>`;
}
function offSheet(){
  openSheet(`${sheetHead('下書きの自動作成をオフにしますか？')}
    <p class="hint">オフにした理由（任意）。設定画面に表示されます。</p>
    <textarea class="memo" id="offwhy" rows="2" maxlength="200" placeholder="例：しばらく手で下書きを作る"></textarea>
    <div class="sacts two"><button type="button" data-dset="0">オフにする</button><button type="button" class="ghost" data-sclose="1">やめる</button></div>`);
}
async function drafterSet(on, btn){
  if(btn) btn.disabled = true;
  try {
    const reason = on ? '' : ((document.getElementById('offwhy') || {}).value || '').trim();
    if(PV){ DRAFTER = {...DRAFTER, enabled: on, stop_reason: on ? 'none' : 'owner', stop_detail: on ? DRAFTER.stop_detail : (reason || '編集デスクで本人がオフにした'), consecutive_failures: on ? 0 : DRAFTER.consecutive_failures, updated_at: new Date().toISOString()}; }
    else { const r = await call({op:'drafter_set', enabled: on, reason}); if(r.ok === false){ toast(r.error || '変えられませんでした', true); if(btn) btn.disabled = false; return; } DRAFTER = r.drafter || DRAFTER; DRAFTS = r.drafts || DRAFTS; }
    toast(on ? '下書きの自動作成をオンにしました' : 'オフにしました'); closeSheet(); settingsView();
  } catch(e){ if(btn) btn.disabled = false; toast('変えられませんでした（' + e.message + '）', true); }
}

/* ---------- 共通の部品 ---------- */
const chip = p => `<span class="chip ${esc(p.status)}">${esc(STATUS[p.status] || '')}</span>`;
const empty = msg => `<p class="empty">${esc(msg)}</p>`;
/* 1行：日付｜タイトル（下に状態）＞。公開済みは公開日、それ以外は公開予定日 */
function row(p, opt = {}){
  const d = when(p);
  const dl = d ? md(d) : '日時未定';
  const sub = opt.series ? `<span class="ser">${esc(p.series || magName(p.magazine_id))}</span>` : '';
  const late = !isPub(p) && p.scheduled_at && ts(p.scheduled_at) < todayStart() ? '<span class="chip late">予定日超過</span>' : '';
  const lbl = opt.label ? `<span class="dk">${isPub(p) ? '公開' : '予定'}</span>` : '';
  const ext = opt.ext && p.published_url ? `<a class="ext" href="${esc(p.published_url)}" target="_blank" rel="noopener" aria-label="noteで開く">${IC.ext}</a>` : '';
  return `<li class="r"><a class="rl" href="#post-${esc(p.id)}"><span class="d">${lbl}${esc(dl)}</span><span class="tt"><b>${esc(p.title)}</b><span class="meta">${opt.noChip ? '' : chip(p)}${late}${draftChip(p)}${sub}</span></span>${ext ? '' : IC.chev}</a>${ext}</li>`;
}
const rows = (ps, opt) => `<ul class="rows">${ps.map(p => row(p, opt)).join('')}</ul>`;
const panel = (title, body, extra = '') => `<section class="panel"><h2 class="ph">${title}</h2>${body}${extra}</section>`;
const unpub = () => LIST.filter(p => !isPub(p) && p.scheduled_at).sort((a, b) => ts(a.scheduled_at) - ts(b.scheduled_at));
const pubs = () => LIST.filter(isPub).sort((a, b) => ts(b.published_at || b.scheduled_at) - ts(a.published_at || a.scheduled_at));

/* ---------- ホーム：朝の記事・次の投稿・今後の予定・最近の公開 ---------- */
function morningCard(){
  const m = MORNING;
  if(m && m.url && m.day === dayKey(new Date()))
    return `<a class="morning" href="${esc(m.url)}" target="_blank" rel="noopener">${IC.sun}<span class="mt"><b>朝の記事</b><small>${esc(m.count)}本</small></span><span class="mo">Notionで開く${IC.ext}</span></a>`;
  return `<div class="morning wait">${IC.sun}<span class="mt"><b>朝の記事</b><small>準備中</small></span></div>`;
}
function homeView(){
  const open = unpub();
  const nx = open[0], later = open.slice(1, 6), recent = pubs().slice(0, 3);
  const late = nx && ts(nx.scheduled_at) < todayStart();
  const isToday = nx && dayKey(new Date(nx.scheduled_at)) === dayKey(new Date());
  const nextCard = nx ? `<a class="next" href="#post-${esc(nx.id)}">
      <span class="thumb">${nx.thumb ? `<img src="${esc(nx.thumb)}" alt="" loading="lazy">` : `<span>${esc(SHORT[nx.magazine_id] || '')}</span>`}</span>
      <span class="nb"><span class="nd">${IC.cal}${isToday ? '<em>今日</em>' : ''}<b>${esc(mdt(nx.scheduled_at))}</b></span>
        <b class="nt">${esc(nx.title)}</b>
        <span class="meta">${chip(nx)}${late ? '<span class="chip late">予定日超過</span>' : ''}</span></span>${IC.chev}</a>`
    : empty('公開予定の記事はありません');
  $app.innerHTML = `${morningCard()}<p class="hello">${esc(fmtLong.format(new Date()))}</p>
    <section class="panel hero"><h2 class="ph">${IC.cal}次の投稿</h2>${nextCard}</section>
    ${panel('今後の投稿 <small>予定・準備状況</small>', later.length ? rows(later) : empty('ほかの予定はありません'), open.length > 6 ? '<a class="more" href="#list-open">すべて見る' + IC.chev + '</a>' : '')}
    ${panel('最近の公開記事', recent.length ? rows(recent, {label:true, ext:true, noChip:true}) : empty('公開済みの記事はありません'), '<a class="more" href="#list-published">すべて見る' + IC.chev + '</a>')}`;
}

/* 「管理チャットで相談する」：Claudeアプリの note運用プロジェクトのチャットを開く（行き先は config.js の consultUrl） */
const consultBtn = (cls = '') => `<a class="consult ${cls}" ${C.consultUrl ? `href="${esc(C.consultUrl)}" target="_blank" rel="noopener"` : 'href="#" data-noconsult="1"'}>${IC.chat}管理チャットで相談する</a>`;

/* ---------- 通知ページ：判断／応募・締切／依頼／お知らせ ---------- */
const CATS = [['decision','判断'],['deadline','応募・締切'],['request','依頼'],['notice','お知らせ']];
const catOf = t => t.kind === 'screenshot' ? 'request' : t.kind;
const catName = t => (CATS.find(c => c[0] === catOf(t)) || ['', 'お知らせ'])[1];
const limitOf = t => t.due_at || t.deadline_at || null;
function daysLeft(v){ return Math.round((new Date(dayKey(new Date(v)) + 'T00:00:00+09:00').getTime() - todayStart()) / 86400000); }
function leftLabel(v){
  if(!v) return '';
  const n = daysLeft(v);
  return n < 0 ? '期限切れ' : n === 0 ? '今日まで' : n === 1 ? '明日まで' : 'あと' + n + '日';
}
const leftCls = v => !v ? '' : daysLeft(v) <= 0 ? ' late' : daysLeft(v) <= 3 ? ' soon' : '';
/* 一覧：まず「未読」「返事待ち（開いたが未回答）」に分け、その中をカテゴリごとに並べる（横スクロールなし） */
function notifyView(){
  const ts2 = t => limitOf(t) ? ts(limitOf(t)) : 9e15;
  const byLimit = (a, b) => ts2(a) - ts2(b) || ts(a.created_at) - ts(b.created_at);
  const item = t => `<li class="r${t.seen_at ? ' seen' : ' new'}"><a class="rl" href="#notify-${esc(t.id)}"><span class="tt">${limitOf(t) ? `<span class="meta"><span class="left${leftCls(limitOf(t))}">${esc(leftLabel(limitOf(t)))}</span></span>` : ''}<b>${esc(t.title)}</b></span>${IC.chev}</a></li>`;
  const group = (title, ts_, note) => {
    if(!ts_.length) return '';
    const parts = CATS.map(([k, l]) => {
      const xs = ts_.filter(t => catOf(t) === k).sort(byLimit);
      return xs.length ? `<h3 class="ncat"><span class="kc ${k}">${l}</span></h3><ul class="rows nrows">${xs.map(item).join('')}</ul>` : '';
    }).join('');
    return `<section class="panel ngroup"><h2 class="ph">${title} <small>${ts_.length}件${note ? '・' + note : ''}</small></h2>${parts}</section>`;
  };
  const un = TASKS.filter(t => !t.seen_at), wait = TASKS.filter(t => t.seen_at);
  $app.innerHTML = `<div class="ptrow"><h1 class="pt">${IC.bell}通知 <small>${un.length ? '未読' + un.length + '件／' : ''}返事待ち${TASKS.length}件</small></h1>${pushSwitch()}</div>
    ${consultBtn('top')}
    ${TASKS.length ? group('未読', un, '') + group('返事待ち', wait, '') : empty('いまはありません')}
    ${pushArea()}`;
}
function notifyDetail(id){
  const t = TASKS.find(x => x.id === id);
  if(!t){ $app.innerHTML = empty('終わっているか、見つかりません'); return; }
  const opts = Array.isArray(t.options) && t.options.length ? t.options.map(String) : null;
  const k = catOf(t);
  const dl = v => `${md(v)}${dayKey(new Date(v)) === dayKey(new Date()) ? ' ' + fmtTime.format(new Date(v)) : ''}`;
  let dates = '';
  if(k === 'deadline' && t.deadline_at) dates += `<p class="when">${IC.cal}締切日：${esc(dl(t.deadline_at))}</p>`;
  if(t.due_at) dates += `<p class="when${k === 'deadline' ? '' : ''}">${IC.check}${k === 'deadline' ? '決める期限' : '期限'}：${esc(dl(t.due_at))}<span class="left${leftCls(t.due_at)}">${esc(leftLabel(t.due_at))}</span></p>`;
  else if(k === 'deadline' && t.deadline_at) dates += `<p class="when">${IC.check}締切まで<span class="left${leftCls(t.deadline_at)}">${esc(leftLabel(t.deadline_at))}</span></p>`;
  const text = [t.detail, t.body].filter(Boolean).join('\n\n');
  const links = Array.isArray(t.links) ? t.links.filter(l => l && /^https?:\/\//.test(l.url)) : [];
  // 返事：①選ぶ（任意）→②コメント（任意）→③送る。選ばずにコメントだけ送ることもできる
  const choose = opts || (k === 'decision' || k === 'deadline' ? ['OK', '見送り'] : null);
  const one = choose ? null : (k === 'notice' ? '確認しました' : '完了しました');
  const act = choose
    ? `<p class="step">① 選ぶ</p><div class="opts pick" role="radiogroup">${choose.map(x => `<button type="button" class="ghost" role="radio" aria-checked="false" data-pick="${esc(x)}">${esc(x)}${x === t.recommended ? '<small>おすすめ</small>' : ''}</button>`).join('')}</div>`
    : `<p class="step">① 確認</p><div class="opts pick" role="radiogroup"><button type="button" class="ghost" role="radio" aria-checked="false" data-pick="done">${IC.check}${one}</button></div>`;
  $abr.innerHTML = `<span class="kc ${esc(k)}">${esc(catName(t))}</span>`;
  $app.innerHTML = `<section class="dhead"><h1>${esc(t.title)}</h1>${dates}</section>
    <div data-task="${esc(t.id)}">
    ${text ? `<section class="sec"><p class="ntext">${esc(text)}</p></section>` : ''}
    ${t.copy_text ? `<section class="sec"><div class="sh"><h2>コピーして使う</h2><button type="button" class="mini" data-copytask="${esc(t.id)}">${IC.copy}コピー</button></div><p class="box ntext">${esc(t.copy_text)}</p></section>` : ''}
    ${links.length ? `<section class="sec"><div class="sh"><h2>関連リンク</h2></div><ul class="links">${links.map(l => `<li><a href="${esc(l.url)}" target="_blank" rel="noopener">${IC.ext}<span>${esc(l.title || l.url)}</span></a></li>`).join('')}</ul></section>` : ''}
    ${t.recommended ? `<section class="sec rec2"><div class="sh"><h2>おすすめ：${esc(t.recommended)}</h2></div>${t.reason ? `<p class="ntext">${esc(t.reason)}</p>` : ''}</section>` : ''}
    ${k === 'decision' || k === 'notice' ? `<section class="sec">${consultBtn()}<p class="hint">返事の前に相談したいときに。Claudeアプリの note運用プロジェクトが開きます。</p></section>` : ''}
    <section class="sec reply"><div class="sh"><h2>返事</h2></div>
      ${act}
      <p class="step">② コメント（任意）</p>
      <textarea class="memo" rows="2" maxlength="500" placeholder="理由・条件・質問など" aria-label="コメント"></textarea>
      <p class="step">③ 送る</p>
      <button type="button" class="send" data-send disabled>選ぶか、コメントを書いてください</button>
      <p class="hint">コメントだけ送ると「まだ決めない」扱いになり、AI編集部が読んで対応します（必要ならもう一度確認が届きます）。</p></section></div>`;
  markSeen(t);
}
/* 開いたら「見た」にする（バッジから外す。一覧には返事をするまで残る） */
async function markSeen(t){
  if(t.seen_at) return;
  t.seen_at = new Date().toISOString(); syncBadge();
  if(PV) return;
  try { const r = await call({op:'seen', id:t.id}); if(r.tasks) TASKS = r.tasks; syncBadge(); } catch(e){}
}
/* 送るボタンの表示を、選んだものとコメントに合わせて変える */
function sendState(box){
  const sel = box.querySelector('[data-pick][aria-checked="true"]'), memo = box.querySelector('.memo').value.trim(), b = box.querySelector('[data-send]');
  const lbl = sel ? (sel.dataset.pick === 'done' ? sel.textContent.trim() : sel.dataset.pick) : '';
  b.disabled = !sel && !memo;
  b.dataset.ans = sel ? sel.dataset.pick : (memo ? 'コメントのみ' : '');
  b.textContent = sel ? (memo ? `「${lbl}」とコメントを送る` : `「${lbl}」で送る`) : (memo ? 'コメントだけ送る（まだ決めない）' : '選ぶか、コメントを書いてください');
  b.classList.toggle('ghost', !sel && !!memo);
}
function pick(btn){
  const box = btn.closest('[data-task]'), on = btn.getAttribute('aria-checked') !== 'true';
  box.querySelectorAll('[data-pick]').forEach(x => { x.setAttribute('aria-checked', 'false'); x.classList.add('ghost'); });
  if(on){ btn.setAttribute('aria-checked', 'true'); btn.classList.remove('ghost'); }
  sendState(box);
}
async function answerTask(btn){
  const box = btn.closest('[data-task]'); if(!box) return;
  const id = box.dataset.task, ans = btn.dataset.ans, memo = box.querySelector('.memo'), note = memo ? memo.value.trim() : '';
  if(!ans) return;
  box.querySelectorAll('button,textarea').forEach(x => x.disabled = true);
  try {
    if(PV){ TASKS = TASKS.filter(t => t.id !== id); }
    else { const r = await call({op:'answer', id, answer:ans, note}); TASKS = r.tasks || TASKS.filter(t => t.id !== id); if(r.ok === false) toast(r.error || '返事できませんでした', true); }
    toast(ans === 'コメントのみ' ? 'コメントを送りました' : ans === 'done' ? '返事を送りました' : '「' + ans + '」と返事しました' + (note ? '（コメント付き）' : ''));
    syncBadge();
    location.replace('#notify' + keyTail());
  } catch(e){ box.querySelectorAll('button,textarea').forEach(x => x.disabled = false); sendState(box); toast('送れませんでした（' + e.message + '）', true); }
}

/* ---------- 通知（Web Push） ---------- */
const PUSH_OK = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const STANDALONE = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let SUBSCRIBED = false;
/* 通知が使えないときだけ、ページの下に理由を出す（使えるときは右上のスイッチだけ） */
function pushArea(){
  let msg = '';
  if(IOS && !STANDALONE) msg = '通知とアイコンの件数を使うには、Safariの共有ボタン →「ホーム画面に追加」で追加し、そこから開いてください。';
  else if(!PUSH_OK) msg = 'このブラウザでは通知を使えません。';
  else if(Notification.permission === 'denied') msg = '通知が止められています。設定アプリ →「通知」→「編集デスク」でオンにしてください。';
  return msg ? `<section class="sec pusharea"><p class="hint">${msg}</p></section>` : '';
}
/* 通知ページ右上のオン／オフのスイッチ（使えない環境では押せない。理由は下の「スマホへの通知」に出る） */
function pushSwitch(){
  const usable = PUSH_OK && !(IOS && !STANDALONE) && Notification.permission !== 'denied';
  const on = usable && Notification.permission === 'granted' && SUBSCRIBED;
  return `<button type="button" class="pswitch${on ? ' on' : ''}" id="pswitch" role="switch" aria-checked="${on}" ${usable ? '' : 'disabled'}><span class="knob"></span><span class="pl">通知${on ? 'オン' : 'オフ'}</span></button>`;
}
async function disablePush(){
  try {
    const reg = await swReady(), sub = await reg.pushManager.getSubscription();
    if(sub){ if(!PV) await call({op:'unsubscribe', endpoint: sub.endpoint}); await sub.unsubscribe(); }
    SUBSCRIBED = false; toast('通知をオフにしました');
  } catch(e){ toast('通知をオフにできませんでした（' + (e.name || e.message) + '）', true); }
  refreshHome();
}
async function testPush(){
  try { if(!PV) await call({op:'testpush'}); toast('テスト通知を送りました。数秒で届きます'); } catch(e){ toast('送れませんでした（' + e.message + '）', true); }
}
const b64u = s => { const p = '='.repeat((4 - s.length % 4) % 4); const r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, c => c.charCodeAt(0)); };
let SWREG = null;
async function swReady(){
  if(SWREG) return SWREG;
  await navigator.serviceWorker.register('sw.js', {scope: './'});
  SWREG = await navigator.serviceWorker.ready; return SWREG;
}
/* 「通知をオンにする」：許可はボタンを押したときにだけ求める（iOSの決まり） */
async function enablePush(){
  try {
    const perm = await Notification.requestPermission();
    if(perm !== 'granted'){ toast('通知が許可されませんでした', true); return refreshHome(); }
    const reg = await swReady();
    const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({userVisibleOnly:true, applicationServerKey: b64u(C.vapidPublicKey)});
    if(!PV) await call({op:'subscribe', sub: sub.toJSON()});
    SUBSCRIBED = true; toast('通知をオンにしました'); syncBadge();
  } catch(e){ toast('通知をオンにできませんでした（' + (e.name || e.message) + '）', true); }
  refreshHome();
}
/* 起動時：許可済みなら購読を確かめて登録し直す（購読は端末側で変わることがある） */
async function checkPush(){
  if(!PUSH_OK) return;
  try {
    const reg = await swReady();
    if(Notification.permission !== 'granted') return;
    const sub = await reg.pushManager.getSubscription();
    if(sub){ if(!PV) await call({op:'subscribe', sub: sub.toJSON()}); SUBSCRIBED = true; refreshHome(); }
  } catch(e){}
}
function refreshHome(){ const v = location.hash.replace(/^#/, '').split('&')[0]; if(v === 'notify') notifyView(); }

/* ---------- スケジュール：月間カレンダー ---------- */
/* スケジュールの操作（本人の方針 2026/12/1）：記事をタップ→下から操作の画面（記事を見る／日付を変える／時刻を変える）。
   日付は今後の日を1日1行で並べた一覧から選び、確認してから動かす（先に記事がある日なら入れ替え）。日付のマスをタップ→その日の記事と「休み」 */
let SCHED_YM = '';
const allPlan = () => [...LIST, ...PLANNED.map(p => ({...p, planned:true}))];
const findPlan = id => allPlan().find(p => p.id === id);
const shortT = t => String(t || '').replace(/^【候補】/, '');
const dayOf = p => p && when(p) ? dayKey(new Date(when(p))) : '';
function scheduleView(arg){
  const now = dayKey(new Date());
  const ym = /^\d{4}-\d{2}$/.test(arg) ? arg : now.slice(0, 7);
  SCHED_YM = ym;
  const [y, m] = ym.split('-').map(Number);
  const shift = n => { const d = new Date(Date.UTC(y, m - 1 + n, 1)); return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0'); };
  const inMonth = allPlan().filter(p => when(p) && dayOf(p).slice(0, 7) === ym).sort((a, b) => ts(when(a)) - ts(when(b)));
  const byDay = {};
  for(const p of inMonth){ const k = dayOf(p); (byDay[k] = byDay[k] || []).push(p); }
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;   // 月曜はじまり
  const chipOf = p => `<button type="button" class="ev ${isPub(p) ? 'pub' : p.planned ? 'cand' : p.status}${p.locked_by_owner ? ' lock' : ''}" data-sp="${esc(p.id)}" title="${esc(shortT(p.title))}">${p.locked_by_owner ? IC.pin : ''}${esc(SHORT[p.magazine_id] || '記事')}</button>`;
  let cells = '';
  for(let i = 0; i < lead; i++) cells += '<div class="c out"></div>';
  for(let d = 1; d <= days; d++){
    const k = ym + '-' + String(d).padStart(2, '0'), w = (lead + d - 1) % 7;
    const ps = byDay[k] || [], off = DAYS_OFF.includes(k);
    cells += `<div class="c ${w === 5 ? 'sat' : w === 6 ? 'sun' : ''} ${k === now ? 'today' : ''} ${off ? 'off' : ''}" data-sd="${k}"><span class="n">${d}</span>${off ? '<span class="offl">休み</span>' : ''}${ps.map(chipOf).join('')}</div>`;
  }
  const tail = (7 - (lead + days) % 7) % 7;
  for(let i = 0; i < tail; i++) cells += '<div class="c out"></div>';
  const listRows = inMonth.map(p => `<li class="r"><button type="button" class="rl" data-sp="${esc(p.id)}"><span class="d"><span class="dk">${isPub(p) ? '公開' : '予定'}</span>${esc(md(when(p)))}</span><span class="tt"><b>${esc(shortT(p.title))}</b><span class="meta">${p.planned ? '<span class="chip cand">作成前の候補</span>' : chip(p)}${p.locked_by_owner ? '<span class="chip lock">本人が決めた日</span>' : ''}</span></span>${IC.chev}</button></li>`).join('');
  $app.innerHTML = `<h1 class="pt">${IC.cal}投稿スケジュール</h1>
    <section class="panel cal">
      <div class="mnav"><button type="button" class="ib" data-ym="${shift(-1)}" aria-label="前の月">${IC.prev}</button><b>${y}年${m}月</b><button type="button" class="ib" data-ym="${shift(1)}" aria-label="次の月">${IC.next}</button></div>
      <div class="grid wk">${['月','火','水','木','金','土','日'].map((s, i) => `<span class="${i === 5 ? 'sat' : i === 6 ? 'sun' : ''}">${s}</span>`).join('')}</div>
      <div class="grid days">${cells}</div>
      <p class="legend"><span><i class="ready"></i>準備完了</span><span><i class="draft"></i>作成中</span><span><i class="cand"></i>作成前の候補</span><span><i class="pub"></i>公開済み</span><span>${IC.pin}本人が決めた日</span></p>
      <p class="hint">記事をタップすると、日付・時刻を変えられます。日付をタップすると、その日を「休み」にできます。</p>
    </section>
    ${panel(`${m}月の投稿 <small>${inMonth.length}件</small>`, inMonth.length ? `<ul class="rows">${listRows}</ul>` : empty('この月の投稿はありません'))}
    ${ym !== now.slice(0, 7) ? `<button type="button" class="ghost wide" data-ym="${now.slice(0, 7)}">今月に戻る</button>` : ''}`;
}

/* ---------- 下から出る操作の画面 ---------- */
function openSheet(html){
  closeSheet();
  const el = document.createElement('div'); el.id = 'sheet'; el.className = 'sheet';
  el.innerHTML = `<div class="sbg" data-sclose="1"></div><div class="spane" role="dialog" aria-modal="true"><div class="sgrip"></div>${html}</div>`;
  document.body.appendChild(el); document.body.classList.add('noscroll');
  requestAnimationFrame(() => el.classList.add('on'));
}
function closeSheet(){ const el = document.getElementById('sheet'); if(el) el.remove(); document.body.classList.remove('noscroll'); }
const sheetHead = (title, sub = '') => `<div class="shd"><div class="sht"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</div><button type="button" class="ib" data-sclose="1" aria-label="閉じる">${IC.x}</button></div>`;
/* 記事の操作 */
function postSheet(id){
  const p = findPlan(id); if(!p) return;
  const open = !isPub(p);
  const st = isPub(p) ? '<span class="chip published">公開済み</span>' : p.planned ? '<span class="chip cand">作成前の候補</span>' : chip(p);
  openSheet(`${sheetHead(esc(shortT(p.title)))}
    <p class="when">${IC.cal}${isPub(p) ? '公開日' : '公開予定'}：${esc(when(p) ? mdt(when(p)) : '未定')}</p>
    <p class="smeta">${st}${p.locked_by_owner ? '<span class="chip lock">本人が決めた日</span>' : ''}${magName(p.magazine_id) && p.magazine_id !== 'none' ? `<span class="ser">${esc(magName(p.magazine_id))}</span>` : ''}</p>
    <div class="sacts">
      ${p.planned ? '<p class="hint">まだ書かれていない候補です（中身は作成予定日に執筆担当が書きます）。</p>' : `<a class="btn" href="#post-${esc(p.id)}" data-sclose="1">${IC.note}記事を見る</a>`}
      ${open ? `<button type="button" class="ghost" data-sdate="${esc(p.id)}">${IC.cal}日付を変える</button>` : ''}
      ${open && p.scheduled_at ? `<div class="tpick"><label>時刻<input type="time" id="stime" value="${esc(fmtTime.format(new Date(p.scheduled_at)))}" step="300"></label><button type="button" class="mini" data-stime="${esc(p.id)}">時刻を変える</button></div>` : ''}
    </div>`);
}
/* 日付を選ぶ：今後の日を1日1行（その日の記事・空き・休み） */
function dateSheet(id){
  const p = findPlan(id); if(!p) return;
  const today = dayKey(new Date()), cur = dayOf(p);
  const start = new Date(today + 'T12:00:00+09:00'), n = 45;
  const plan = allPlan();
  let rowsH = '';
  for(let i = 0; i < n; i++){
    const d = new Date(start.getTime() + i * 86400000), k = dayKey(d);
    const ps = plan.filter(x => dayOf(x) === k);
    const off = DAYS_OFF.includes(k), pub = ps.some(isPub), same = k === cur;
    const others = ps.filter(x => x.id !== p.id && !isPub(x));
    const label = same ? `<em>いまの日</em>${esc(shortT(p.title))}` : off ? '<span class="mute">休み</span>' : pub ? `<span class="mute">公開済み：${esc(shortT(ps.find(isPub).title))}</span>` : others.length ? `<span class="swp">入れ替え</span>${esc(shortT(others[0].title))}` : '<span class="mute">空き</span>';
    const dis = same || off || pub;
    rowsH += `<li><button type="button" class="drow${dis ? ' dis' : ''}${k.slice(8) === '01' ? ' m1' : ''}" ${dis ? 'disabled' : `data-sto="${k}" data-sid="${esc(p.id)}"`}><span class="dd ${['sun','','','','','','sat'][new Date(k + 'T12:00:00+09:00').getUTCDay()]}">${esc(md(k + 'T12:00:00+09:00'))}</span><span class="dt">${label}</span></button></li>`;
  }
  openSheet(`${sheetHead('日付を変える', esc(shortT(p.title)))}<p class="hint">動かす先の日をタップしてください。記事が入っている日なら、2本の日付を入れ替えます（時刻はそれぞれそのまま）。</p><ul class="dlist">${rowsH}</ul>`);
}
function confirmSheet(id, day){
  const p = findPlan(id); const other = allPlan().find(x => x.id !== id && !isPub(x) && dayOf(x) === day);
  const dl = md(day + 'T12:00:00+09:00');
  openSheet(`${sheetHead(other ? '入れ替えますか？' : '動かしますか？')}
    <div class="cfbox">
      <p><b>${esc(shortT(p.title))}</b><br>${esc(dayOf(p) ? md(when(p)) : '未定')} → <b>${esc(dl)}</b></p>
      ${other ? `<p><b>${esc(shortT(other.title))}</b><br>${esc(dl)} → <b>${esc(dayOf(p) ? md(when(p)) : '未定')}</b></p>` : ''}
      <p class="hint">時刻はそれぞれ元のままです。動かした記事には「本人が決めた日」の印が付き、AIはその日付を変えません。</p>
    </div>
    <div class="sacts two"><button type="button" data-sok="${esc(id)}" data-sday="${day}">${other ? '入れ替える' : '動かす'}</button><button type="button" class="ghost" data-sdate="${esc(id)}">日付を選び直す</button></div>`);
}
/* 日付のマス：その日の記事と「休み」 */
function daySheet(day){
  const ps = allPlan().filter(p => dayOf(p) === day), off = DAYS_OFF.includes(day);
  const busy = ps.some(p => !isPub(p));
  openSheet(`${sheetHead(esc(md(day + 'T12:00:00+09:00')), off ? '休み' : '')}
    ${ps.length ? `<ul class="rows">${ps.map(p => `<li class="r"><button type="button" class="rl" data-sp="${esc(p.id)}"><span class="tt"><b>${esc(shortT(p.title))}</b><span class="meta">${isPub(p) ? '<span class="chip published">公開済み</span>' : p.planned ? '<span class="chip cand">作成前の候補</span>' : chip(p)}</span></span>${IC.chev}</button></li>`).join('')}</ul>` : '<p class="hint">この日の予定はありません。</p>'}
    <div class="sacts">${off ? `<button type="button" class="ghost" data-soff="${day}" data-on="0">休みを外す</button>`
      : busy ? '<p class="hint">予定が入っている日は休みにできません。先に記事の日付を変えてください。</p>'
      : `<button type="button" class="ghost" data-soff="${day}" data-on="1">この日を休みにする</button><p class="hint">休みの日には、AIが予定を入れません。</p>`}</div>`);
}
async function moveTo(id, day){
  try {
    if(PV){
      const all = [...LIST, ...PLANNED]; const src = all.find(p => p.id === id);
      const hm = v => v ? v.slice(10) : 'T12:00:00.000Z';
      const old = src.scheduled_at; const others = all.filter(p => p !== src && !isPub(p) && p.scheduled_at && dayKey(new Date(p.scheduled_at)) === day);
      src.scheduled_at = day + hm(old); src.locked_by_owner = true;
      for(const o of others){ o.scheduled_at = old ? old.slice(0, 10) + hm(o.scheduled_at) : null; o.locked_by_owner = true; }
      toast(others.length ? '入れ替えました' : '動かしました');
    } else {
      const r = await call({op:'move', id, day});
      if(r.ok === false){ toast(r.error || '動かせませんでした', true); }
      else { toast(r.swapped ? '入れ替えました' : r.moved ? '動かしました' : '同じ日です'); LIST = null; await load(); }
    }
  } catch(e){ toast('動かせませんでした（' + e.message + '）', true); }
  closeSheet(); scheduleView(SCHED_YM);
}
async function sheetTime(btn){
  const v = (document.getElementById('stime') || {}).value || '';
  if(!/^\d{2}:\d{2}$/.test(v)){ toast('時刻を選んでください', true); return; }
  btn.disabled = true;
  try {
    const id = btn.dataset.stime;
    if(PV){ const p = [...LIST, ...PLANNED].find(x => x.id === id); p.scheduled_at = new Date(dayOf(p) + 'T' + v + ':00+09:00').toISOString(); p.locked_by_owner = true; }
    else { const r = await call({op:'settime', id, time: v}); if(r.ok === false){ toast(r.error || '変えられませんでした', true); btn.disabled = false; return; } LIST = null; await load(); }
    toast('公開予定を ' + v + ' にしました'); closeSheet(); scheduleView(SCHED_YM);
  } catch(e){ btn.disabled = false; toast('変えられませんでした（' + e.message + '）', true); }
}

/* 記事画面で時刻だけ変える（日付はそのまま。本人が決めた日の印が付く） */
async function setTime(btn){
  const v = (document.getElementById('tval') || {}).value || '';
  if(!/^\d{2}:\d{2}$/.test(v)){ toast('時刻を選んでください', true); return; }
  btn.disabled = true;
  try {
    if(!PV){ const r = await call({op:'settime', id: btn.dataset.settime, time: v}); if(r.ok === false){ toast(r.error || '変えられませんでした', true); btn.disabled = false; return; } }
    toast('公開予定を ' + v + ' にしました'); LIST = null; route();
  } catch(e){ btn.disabled = false; toast('変えられませんでした（' + e.message + '）', true); }
}
async function toggleOff(day, on){
  try {
    if(PV){ DAYS_OFF = on ? [...DAYS_OFF, day] : DAYS_OFF.filter(d => d !== day); }
    else { const r = await call({op:'dayoff', day, off:on}); if(r.ok === false){ toast(r.error || '変えられませんでした', true); return; } DAYS_OFF = r.days_off || DAYS_OFF; }
    toast(on ? '休みにしました' : '休みを外しました');
  } catch(e){ toast('変えられませんでした（' + e.message + '）', true); }
  closeSheet(); scheduleView(SCHED_YM);
}

/* ---------- 記事一覧：全記事・絞り込み ---------- */
function listView(arg){
  const f = store.get('kit.filter', {st:'all', ser:''});
  if(arg === 'open' || arg === 'published'){ f.st = arg; store.set('kit.filter', f); }
  const series = [];
  for(const m of MAGS){ const s = [...new Set(LIST.filter(p => p.magazine_id === m.id).map(p => p.series).filter(Boolean))]; if(s.length) series.push({m, s}); }
  let ps = LIST.slice();
  if(f.st === 'open') ps = ps.filter(p => !isPub(p)); else if(f.st === 'published') ps = ps.filter(isPub);
  if(f.ser.startsWith('m:')) ps = ps.filter(p => p.magazine_id === f.ser.slice(2)); else if(f.ser) ps = ps.filter(p => p.series === f.ser);
  const open = ps.filter(p => !isPub(p)).sort((a, b) => (ts(a.scheduled_at) || 9e15) - (ts(b.scheduled_at) || 9e15));
  const done = ps.filter(isPub).sort((a, b) => ts(b.published_at || b.scheduled_at) - ts(a.published_at || a.scheduled_at));
  const seg = [['all','すべて'],['open','未公開'],['published','公開済み']].map(([k, l]) => `<button type="button" role="tab" aria-selected="${f.st === k}" class="${f.st === k ? 'on' : ''}" data-st="${k}">${l}</button>`).join('');
  const opts = `<option value="">すべてのシリーズ</option>` + series.map(({m, s}) => `<optgroup label="${esc(m.name)}"><option value="m:${esc(m.id)}" ${f.ser === 'm:' + m.id ? 'selected' : ''}>${esc(m.name)}（すべて）</option>${s.map(x => `<option value="${esc(x)}" ${f.ser === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</optgroup>`).join('');
  $app.innerHTML = `<h1 class="pt">${IC.note}記事一覧 <small>${ps.length}件</small></h1>
    <div class="filters"><div class="seg" role="tablist" aria-label="状態">${seg}</div>
      <label class="sel"><span class="sr">シリーズ</span><select id="ser">${opts}</select></label></div>
    ${open.length ? panel(`未公開 <small>${open.length}件・公開予定順</small>`, rows(open, {series:true, label:true})) : ''}
    ${done.length ? panel(`公開済み <small>${done.length}件・新しい順</small>`, rows(done, {series:true, label:true, ext:true, noChip:true})) : ''}
    ${ps.length ? '' : empty('条件に合う記事はありません')}`;
  $app.querySelectorAll('[data-st]').forEach(b => b.onclick = () => { f.st = b.dataset.st; store.set('kit.filter', f); history.replaceState(null, '', '#list' + keyTail()); listView(); });
  document.getElementById('ser').onchange = e => { f.ser = e.target.value; store.set('kit.filter', f); listView(); };
}
const keyTail = () => (location.hash.match(/&k=[A-Za-z0-9_-]+/) || [''])[0];

/* ---------- 記事詳細：note／X のタブ ---------- */
let CUR = null, DTAB = 'note';
/* 本文の最後の行がハッシュタグだけなら、本文から切り離して別枠に出す */
function splitTags(mdText, extra){
  const lines = (mdText || '').replace(/\s+$/, '').split('\n');
  const last = (lines[lines.length - 1] || '').trim();
  let tags = [];
  if(/^(#[^\s#]+\s*)+$/.test(last)){ tags = last.split(/\s+/).filter(Boolean); lines.pop(); }
  if(!tags.length && Array.isArray(extra)) tags = extra.map(t => String(t).startsWith('#') ? String(t) : '#' + t);
  return {body: lines.join('\n').replace(/\s+$/, '') + '\n', tags};
}
/* X投稿文（本人の方針 2026/12/1）：noteのURLは入れない。本文は「。」ごとに改行し、空行を1行あけて最後にハッシュタグ */
function xText(p){
  let t = String(p.x_text || '').split(URL_MARK).join('').replace(/\r/g, '');
  const lines = t.split('\n').map(l => l.trim());
  const tags = [];
  while(lines.length && (lines[lines.length - 1] === '' || /^(#[^\s#]+\s*)+$/.test(lines[lines.length - 1]))){ const l = lines.pop(); if(l) tags.unshift(...l.split(/\s+/)); }
  const body = lines.join('\n').replace(/。(?!\n)/g, '。\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return tags.length ? body + '\n\n' + tags.join(' ') : body;
}
async function postView(id){
  const got = await getPost(id); if(!got){ $app.innerHTML = empty('記事が見つかりません'); return; }
  const p = {...(LIST.find(x => x.id === id) || {}), ...got};
  if(!PV){ if(got.draft) DRAFTS[id] = got.draft; else delete DRAFTS[id]; }
  const imgs = (p.post_images || []).sort((a, b) => a.sort - b.sort);
  const header = imgs.find(i => i.kind === 'header');
  const sp = splitTags(p.body_md, p.hashtags);
  CUR = {p, header, body: sp.body, tags: sp.tags};
  let mdText = sp.body;
  for(const im of imgs.filter(i => i.kind === 'inline')) mdText = mdText.split('(image:' + im.file_name + ')').join('(' + im.url + ')');
  const html = DOMPurify.sanitize(marked.parse(mdText, {gfm:true, breaks:true}));
  const isData = header && String(header.url).startsWith('data:');
  const m = magName(p.magazine_id);
  const dates = isPub(p)
    ? `<p class="when">${IC.check}公開日：${esc(p.published_at ? mdt(p.published_at) : '不明')}</p>${p.scheduled_at && p.published_at && dayKey(new Date(p.scheduled_at)) !== dayKey(new Date(p.published_at)) ? `<p class="when sub">${IC.cal}公開予定だった日：${esc(mdt(p.scheduled_at))}</p>` : ''}`
    : `<p class="when">${IC.cal}公開予定：${esc(p.scheduled_at ? mdt(p.scheduled_at) : '未定')}${p.locked_by_owner ? '<span class="chip lock">本人が決めた日</span>' : ''}</p>${p.scheduled_at ? `<div class="tpick"><label>時刻を変える<input type="time" id="tval" value="${esc(fmtTime.format(new Date(p.scheduled_at)))}" step="300"></label><button type="button" class="mini" data-settime="${esc(p.id)}">変える</button></div>` : ''}`;
  const sec = (title, btn, body) => `<section class="sec"><div class="sh"><h2>${title}</h2>${btn || ''}</div>${body}</section>`;
  const cbtn = (act, label = 'コピー') => `<button type="button" class="mini" data-act="${act}">${IC.copy}${label}</button>`;
  const xt = xText(p);
  $abr.innerHTML = chip(p);
  $app.innerHTML = `<section class="dhead"><h1>${esc(p.title)}</h1>${dates}${m && p.magazine_id !== 'none' ? `<p class="when sub">マガジン：${esc(m)}</p>` : ''}</section>
    <div class="seg dt" role="tablist" aria-label="投稿先"><button type="button" role="tab" data-tab="note">${IC.note}note（記事）</button><button type="button" role="tab" data-tab="x">${IC.x}X（投稿文）</button></div>
    <div id="pane-note" role="tabpanel">
      ${!isPub(p) && ['draft','ready'].includes(p.status) ? `<section class="sec dsec" id="draftsec">${draftSec(p)}</section>` : ''}
      ${sec('タイトル', cbtn('title'), `<p class="box ttl">${esc(p.title)}</p>`)}
      ${sec('本文', cbtn('body'), `<div class="clip" id="clip"><article class="art">${html}</article></div>
        <button type="button" class="ghost wide" id="more" data-act="more" aria-expanded="false">全文を表示</button>
        <details class="tools"><summary>コピーがうまくいかないとき</summary>
          <div class="row"><button type="button" class="ghost" data-act="raw">原文を表示</button><button type="button" class="ghost" data-act="rich">書式付きでコピー</button><button type="button" class="ghost" data-act="verify">コピー内容を確認</button></div>
          <p class="vres" id="vres" aria-live="polite"></p>
          <textarea class="raw" id="raw" readonly hidden></textarea></details>`)}
      ${sec('見出し画像', header ? `<button type="button" class="mini" data-act="image">${IC.dl}画像を保存</button>` : '', header
        ? `<a class="imgw" href="${isData ? '#' : esc(header.url)}" ${isData ? '' : 'target="_blank" rel="noopener"'} aria-label="見出し画像を開く"><img class="img" src="${esc(header.url)}" alt="見出し画像" width="1280" height="670"></a><p class="hint">保存できないときは、画像を長押し（PCは右クリック）して保存してください。</p>`
        : empty('見出し画像はまだありません'))}
      ${sec('ハッシュタグ', sp.tags.length ? cbtn('tags', 'まとめてコピー') : '', sp.tags.length
        ? `<div class="tags">${sp.tags.map((t, i) => `<button type="button" class="tag" data-act="tag" data-i="${i}">${esc(t)}</button>`).join('')}</div><p class="hint">noteの公開設定で入れてください。タグを押すと1つずつコピーできます。</p>`
        : empty('ハッシュタグはありません'))}
    </div>
    <div id="pane-x" role="tabpanel" hidden>
      ${sec('X投稿文', p.x_text ? cbtn('x') : '', p.x_text ? `<p class="box xt" id="xt"></p>` : empty('X投稿文はまだありません'))}
      ${p.published_url ? sec('公開した記事', '', `<a class="lnk" href="${esc(p.published_url)}" target="_blank" rel="noopener">${IC.ext}noteで記事を開く</a>`) : ''}
    </div>`;
  document.getElementById('raw').value = sp.body;
  const xe = document.getElementById('xt');
  if(xe) xe.textContent = xt;
  // 本文が短ければ「全文を表示」は出さない
  const clip = document.getElementById('clip'), more = document.getElementById('more');
  requestAnimationFrame(() => { if(clip.scrollHeight <= clip.clientHeight + 8){ clip.classList.add('open'); more.hidden = true; } });
  setTab(DTAB);
}
function setTab(tab){
  DTAB = tab; if(!CUR) return;
  const p = CUR.p;
  document.querySelectorAll('[data-tab]').forEach(b => { const on = b.dataset.tab === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
  document.getElementById('pane-note').hidden = tab !== 'note';
  document.getElementById('pane-x').hidden = tab !== 'x';
  // 画面下に固定する操作（スクロール位置に関係なく押せる）
  if(tab === 'note'){
    // 投稿に使う4つを並べる（スクロールしなくても押せる）
    $bar.innerHTML = `<p class="barnote">本文を貼ったら、最初の見出しの上で［＋］→［目次］</p><div class="acts4">
      <button type="button" data-act="image" ${CUR.header ? '' : 'disabled'}>${IC.dl}<span>画像を保存</span></button>
      <button type="button" data-act="title">${IC.copy}<span>タイトル</span></button>
      <button type="button" data-act="body">${IC.copy}<span>本文</span></button>
      <button type="button" data-act="tags" ${CUR.tags.length ? '' : 'disabled'}>${IC.copy}<span>タグ</span></button></div>`;
  } else {
    const intent = 'https://x.com/intent/post?text=' + encodeURIComponent(xText(p));
    $bar.innerHTML = `<button type="button" data-act="x" ${p.x_text ? '' : 'disabled'}>${IC.copy}投稿文をコピー</button>
      <a class="btn ${p.x_text ? '' : 'off'}" href="${p.x_text ? esc(intent) : '#'}" target="_blank" rel="noopener">${IC.x}Xで投稿する</a>`;
  }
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
/* 本文の書き込み：Markdown原文を text/plain だけで書く。rich=true のときは text/html（書式付き）も一緒に書く */
async function writeClipboard(text, html){
  const cb = navigator.clipboard;
  let reason;
  if(cb && window.isSecureContext){
    try {
      if(html && window.ClipboardItem && cb.write){
        // iPhoneのSafariは、タップの処理の中で ClipboardItem を同期的に作る必要がある
        await cb.write([new ClipboardItem({'text/plain': new Blob([text], {type:'text/plain'}), 'text/html': new Blob([html], {type:'text/html'})})]);
      } else {
        await cb.writeText(text);
      }
      return {ok:true, how:'api'};
    } catch(e){ if(html) return {ok:false, reason:e && e.name}; reason = e && e.name; }
  }
  if(html) return {ok:false, reason:'unsupported'};
  return copyFallback(text) ? {ok:true, how:'legacy'} : {ok:false, reason};
}
let LAST = null;   // 直前に本文としてコピーした内容（確認用）
async function copyText(text, label, html){
  if(!text){ toast(label + 'がありません', true); return; }
  const r = await writeClipboard(text, html);
  if(r.ok){
    if(label === '本文') LAST = text;
    return toast(label === '本文' ? '本文をコピーしました（' + text.length + '文字）' : label + 'をコピーしました');
  }
  toast('コピーできませんでした' + (r.reason ? '（' + r.reason + '）' : '') + (label === '本文' ? '。「原文を表示」を長押しして全選択し、コピーしてください' : ''), true);
  if(label === '本文'){ const t = document.querySelector('details.tools'); if(t) t.open = true; const raw = document.getElementById('raw'); raw.hidden = false; raw.focus(); raw.select(); }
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
  const line = (k, n) => `${n}：原文 ${a[k]} ／ クリップボード ${b[k]}${a[k] === b[k] ? '' : ' ← 違います'}`;
  if(got === want){ out.className = 'vres ok'; out.textContent = '一致しました。Markdown原文がそのまま入っています。\n' + [line('chars','文字数'), line('h','見出し'), line('code','コード'), line('bold','太字')].join('\n'); return; }
  let i = 0; while(i < got.length && got[i] === want[i]) i++;
  out.className = 'vres ng';
  out.textContent = '一致しません。もう一度、本文の「コピー」を押してください。\n' + [line('chars','文字数'), line('lines','行数'), line('h','見出し'), line('code','コード'), line('bold','太字')].join('\n') + '\n最初に違う位置：' + (i + 1) + '文字目「' + want.slice(i, i + 12) + '」';
}
/* 書式付き（HTML）：noteが見出し・太字・コードとして受け取れる素直なHTMLにする */
function noteHtml(mdText){
  return DOMPurify.sanitize(marked.parse(mdText, {gfm:true, breaks:false}), {ALLOWED_TAGS:['h2','h3','p','strong','em','b','i','ul','ol','li','pre','code','blockquote','a','br','hr','del'], ALLOWED_ATTR:['href']});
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
    // スマホは共有シート（「画像を保存」）、PCはダウンロード
    const mobile = /iPhone|iPad|Android/i.test(navigator.userAgent);
    if(mobile && navigator.canShare && navigator.canShare({files:[file]})){ try { await navigator.share({files:[file]}); return; } catch(e){ if(e && e.name === 'AbortError') return; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = h.file_name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast('保存しました');
  } catch(e){ toast('保存できませんでした。画像を長押しして保存してください', true); }
}
document.addEventListener('click', e => {
  const pk = e.target.closest('[data-pick]'); if(pk){ pick(pk); return; }
  const drq = e.target.closest('[data-dreq]'); if(drq){ draftAct(drq, 'draft_request'); return; }
  const dex = e.target.closest('[data-dex]'); if(dex){ draftAct(dex, 'draft_exclude'); return; }
  const dsw = e.target.closest('#dswitch'); if(dsw){ if(dsw.getAttribute('aria-checked') === 'true') offSheet(); else drafterSet(true, dsw); return; }
  const dst = e.target.closest('[data-dset]'); if(dst){ drafterSet(dst.dataset.dset === '1', dst); return; }
  const st = e.target.closest('[data-settime]'); if(st){ setTime(st); return; }
  if(e.target.closest('[data-noconsult]')){ e.preventDefault(); toast('相談先のリンクがまだ設定されていません'); return; }
  if(e.target.closest('[data-sclose]')){ const a = e.target.closest('a[data-sclose]'); closeSheet(); if(!a) e.preventDefault(); return; }
  const sp = e.target.closest('[data-sp]'); if(sp){ e.preventDefault(); postSheet(sp.dataset.sp); return; }
  const sdt = e.target.closest('[data-sdate]'); if(sdt){ dateSheet(sdt.dataset.sdate); return; }
  const sto = e.target.closest('[data-sto]'); if(sto){ confirmSheet(sto.dataset.sid, sto.dataset.sto); return; }
  const sok = e.target.closest('[data-sok]'); if(sok){ sok.disabled = true; moveTo(sok.dataset.sok, sok.dataset.sday); return; }
  const stm = e.target.closest('[data-stime]'); if(stm){ sheetTime(stm); return; }
  const sof = e.target.closest('[data-soff]'); if(sof){ sof.disabled = true; toggleOff(sof.dataset.soff, sof.dataset.on === '1'); return; }
  const sd = e.target.closest('[data-sd]'); if(sd && document.body.contains(sd)){ daySheet(sd.dataset.sd); return; }
  const an = e.target.closest('[data-send]'); if(an){ answerTask(an); return; }
  const ct = e.target.closest('[data-copytask]'); if(ct){ const t = TASKS.find(x => x.id === ct.dataset.copytask); if(t) copyText(t.copy_text, '文章'); return; }
  if(e.target.closest('#pon')){ enablePush(); return; }
  const sw = e.target.closest('#pswitch'); if(sw){ sw.disabled = true; (sw.getAttribute('aria-checked') === 'true' ? disablePush : enablePush)(); return; }
  if(e.target.closest('#ptest')){ testPush(); return; }
  const ym = e.target.closest('[data-ym]');
  if(ym){ location.replace('#schedule-' + ym.dataset.ym + keyTail()); return; }
  const tb = e.target.closest('[data-tab]');
  if(tb){ setTab(tb.dataset.tab); return; }
  const b = e.target.closest('[data-act]'); if(!b || !CUR) return;
  const a = b.dataset.act;
  if(a === 'title') copyText(CUR.p.title, 'タイトル');
  else if(a === 'x') copyText(xText(CUR.p), 'X投稿文');
  else if(a === 'body') copyText(CUR.body, '本文');
  else if(a === 'rich') copyText(CUR.body, '本文', noteHtml(CUR.body));
  else if(a === 'verify') verifyClipboard();
  else if(a === 'tags') copyText(CUR.tags.join(' '), 'ハッシュタグ');
  else if(a === 'tag') copyText(CUR.tags[+b.dataset.i], 'ハッシュタグ');
  else if(a === 'image') saveImage();
  else if(a === 'raw'){ const r = document.getElementById('raw'); r.hidden = !r.hidden; }
  else if(a === 'more'){ const c = document.getElementById('clip'); const open = c.classList.toggle('open'); b.textContent = open ? '折りたたむ' : '全文を表示'; b.setAttribute('aria-expanded', open); if(!open) c.scrollIntoView({block:'start', behavior:'smooth'}); }
});

/* ---------- 画面の切り替え ---------- */
let lastList = '#home', inApp = false;
$back.addEventListener('click', () => { if(inApp) history.back(); else location.hash = document.body.classList.contains('ndetail') ? '#notify' : lastList; });
/* アドレスに合言葉がなければ付け直す（どの画面からホーム画面に追加・ブックマークしても開けるように） */
function keepKeyInUrl(){
  const k = store.get('kit.key', null);
  if(k && !/[&#]k=/.test(location.hash)) history.replaceState(null, '', '#' + (location.hash.replace(/^#/, '') || 'home') + '&k=' + k);
}
async function route(){
  takeKey(); keepKeyInUrl();
  const h = location.hash.replace(/^#/, '').split('&')[0];
  const i = h.indexOf('-'); let view = i < 0 ? (h || 'home') : h.slice(0, i); const arg = i < 0 ? '' : h.slice(i + 1);
  if(view === 'category') view = 'list'; else if(view === 'dates') view = 'schedule';   // 旧画面のブックマーク
  const isPost = view === 'post' && arg;
  const isNote = view === 'notify' && arg;   // 通知の詳細
  document.body.classList.toggle('detail', !!isPost);
  document.body.classList.toggle('ndetail', !!isNote);
  $tabs.hidden = !!(isPost || isNote); $bar.hidden = !isPost; $back.hidden = !(isPost || isNote); $brand.hidden = !!(isPost || isNote);
  $bell.hidden = !!isPost; $bell.classList.toggle('on', view === 'notify');
  $gear.hidden = !!(isPost || isNote); $gear.classList.toggle('on', view === 'settings');
  $abr.innerHTML = ''; $bar.innerHTML = '';
  $tabs.querySelectorAll('a').forEach(a => a.classList.toggle('on', a.dataset.nav === (isPost || view === 'notify' || view === 'settings' ? '' : (['schedule','list'].includes(view) ? view : 'home'))));
  if(!isPost) DTAB = 'note';
  CUR = null; $toast.classList.remove('on'); closeSheet();
  try {
    await load(); syncBadge();
    if(isPost) await postView(arg);
    else if(isNote) notifyDetail(arg);
    else { if(view === 'schedule') scheduleView(arg); else if(view === 'list') listView(arg); else if(view === 'notify') notifyView(); else if(view === 'settings') settingsView(); else homeView(); lastList = location.hash || '#home'; }
    window.scrollTo(0, 0);
  } catch(e){
    $app.innerHTML = e.nokey
      ? `<section class="sec"><p class="err">${esc(e.message)}</p><p class="hint">ブックマークしたURL（またはカレンダーの予定のリンク）から開き直すか、そのURLを下に貼り付けてください。</p>
        <form class="keyform" id="keyform"><input type="url" id="keyurl" placeholder="https://ayame4506.github.io/note-post-kit/#…&k=…" aria-label="編集デスクのURL" autocomplete="off"><button type="submit">開く</button></form></section>`
      : `<section class="sec"><p class="err">読み込めませんでした</p><p class="hint">${esc(e.message)}。通信状態を確かめて、もう一度開いてください。</p><div class="row"><button type="button" onclick="location.reload()">再読み込み</button></div></section>`;
  }
}
document.addEventListener('input', e => { if(e.target.classList.contains('memo')){ const box = e.target.closest('[data-task]'); if(box) sendState(box); } });
document.addEventListener('submit', e => {
  if(e.target.id !== 'keyform') return; e.preventDefault();
  const m = document.getElementById('keyurl').value.match(/k=([A-Za-z0-9_-]{20,})/);
  if(!m){ toast('URLに合言葉（k=…）が見つかりません', true); return; }
  store.set('kit.key', m[1]); LIST = null; location.hash = '#home&k=' + m[1];
});
window.addEventListener('hashchange', () => { inApp = true; route(); });
/* 通知を押して開いたとき（Service Worker から）は、通知の行き先（ホーム・記事・通知ページ）へ */
if('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', ev => {
  if(ev.data && ev.data.type === 'open'){ LIST = null; if(location.hash.split('&')[0] === (ev.data.hash || '#home')) route(); else location.hash = (ev.data.hash || '#home') + keyTail(); }
});
/* アプリに戻ってきたら、やること・朝の記事・件数を読み直す（日付が変わっていれば朝の記事も入れ替わる） */
document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'visible' && !PV && LIST && !document.body.classList.contains('detail') && !document.body.classList.contains('ndetail')){ LIST = null; route(); } });
route();
checkPush();
}
