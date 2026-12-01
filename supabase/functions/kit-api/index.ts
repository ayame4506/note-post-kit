// 編集デスク（旧称：投稿キット）のAPI。合言葉（鍵）が合ったときだけ、一覧・記事1件・やること（一覧と返事）・通知の登録を扱う。
// 管理情報（作成経緯・品質メモなど）は返さない。画像は1時間限りの署名付きURLで渡す。
// 一覧を開いたときに note のRSSを読み、公開された記事を「公開済」にして実際の公開日時（published_at）を記録する
// （判定方法は執筆担当と同じ：RSSの記事URL、またはタイトルの一致。公開予定 scheduled_at は変えない）。
import postgres from "npm:postgres@3.4.5";
import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import { encodeHex } from "jsr:@std/encoding@1.0.5/hex";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 1 });
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const ORIGINS = ["https://ayame4506.github.io"];
const RSS = "https://note.com/now404ing/rss";
const cors = (req: Request) => {
  const o = req.headers.get("origin") ?? "";
  return { "Access-Control-Allow-Origin": ORIGINS.includes(o) ? o : ORIGINS[0], "Access-Control-Allow-Headers": "content-type, apikey, authorization", "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin", "Cache-Control": "no-store" };
};
const json = (req: Request, o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors(req), "Content-Type": "application/json" } });
const SHOWN = ["draft", "ready", "published"];

/* ---------- RSSで公開判定 ---------- */
const unent = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").trim();
const norm = (s: string) => (s ?? "").normalize("NFKC").replace(/\s+/g, "");
async function syncPublished(): Promise<number> {
  const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), 3500);
  let xml = "";
  try { const r = await fetch(RSS, { signal: ac.signal, headers: { "User-Agent": "note-post-kit" } }); if (!r.ok) return 0; xml = await r.text(); }
  catch { return 0; } finally { clearTimeout(tm); }
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => {
    const g = (tag: string) => unent((m[1].match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`)) ?? [])[1] ?? "");
    return { title: g("title"), link: g("link"), at: new Date(g("pubDate")) };
  }).filter((i) => i.link && !isNaN(i.at.getTime()));
  if (!items.length) return 0;
  const rows = await sql`select id, title, status, published_url, published_at from public.posts where status = any(${SHOWN})`;
  let n = 0;
  for (const it of items) {
    const row = rows.find((r) => r.published_url === it.link) ?? rows.find((r) => r.status !== "published" && norm(r.title) === norm(it.title));
    if (!row) continue;
    const same = row.status === "published" && row.published_url === it.link && row.published_at && Math.abs(new Date(row.published_at).getTime() - it.at.getTime()) < 1000;
    if (same) continue;
    await sql`update public.posts set status = 'published', published_url = ${it.link}, published_at = ${it.at.toISOString()} where id = ${row.id}`;
    row.status = "published"; row.published_url = it.link; n++;
    // 投稿のやることは、公開されたら自動で完了
    await sql`update public.owner_tasks set status = 'done', answer = 'published', answered_at = now() where post_id = ${row.id} and kind = 'post' and status = 'open'`;
  }
  return n;
}

/* スケジュール用：作成前の候補（タイトルと日時だけ）と休みの日 */
async function planExtras() {
  const planned = await sql`select id, title, magazine_id, series, status, scheduled_at, locked_by_owner from public.posts where status = 'candidate' and scheduled_at is not null order by scheduled_at`;
  const days_off = (await sql`select to_char(day, 'YYYY-MM-DD') as day from public.day_off where day >= (now() at time zone 'Asia/Tokyo')::date - 62 order by day`).map((r) => r.day);
  return { planned, days_off };
}
/* noteの下書きの自動作成：記事ごとの状態と、全体のオン／オフ（認証情報・PCの鍵は扱わない） */
async function draftInfo() {
  const rows = await sql`select post_id, state, mode, note_edit_url, saved_at, requested_at, attempts, next_try_at, last_error_kind, left(last_error_message, 160) as last_error_message, last_error_at, updated_at from public.note_drafts`;
  const drafts: Record<string, unknown> = {};
  for (const r of rows) drafts[r.post_id] = r;
  const [drafter] = await sql`select enabled, paused_until, stop_reason, stop_detail, consecutive_failures, updated_at from public.automation_settings where name = 'note_drafter'`;
  return { drafts, drafter: drafter ?? null };
}
const DAY = /^\d{4}-\d{2}-\d{2}$/, UUID = /^[0-9a-f-]{36}$/, HM = /^([01]\d|2[0-3]):[0-5]\d$/;

async function openTasks() {
  return await sql`select id, kind, title, detail, body, copy_text, links, options, recommended, reason, due_at, deadline_at, source_ref, post_id, created_at, seen_at from public.owner_tasks where status = 'open' and kind <> 'post' order by coalesce(due_at, deadline_at) nulls last, created_at`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors(req) });
  if (req.method !== "POST") return json(req, { error: "POST only" }, 405);
  const body = await req.json().catch(() => ({}));
  const key = typeof body.key === "string" ? body.key : "";
  if (key.length < 20) return json(req, { error: "forbidden" }, 403);
  const h = encodeHex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key))));
  const ok = await sql`select 1 from private.site_keys where key_sha256 = ${h} and active`;
  if (!ok.length) return json(req, { error: "forbidden" }, 403);

  if (body.op === "list") {
    let synced = 0;
    try { synced = await syncPublished(); } catch (_) { /* RSSが読めなくても一覧は返す */ }
    const magazines = await sql`select id, name, description, color, sort from public.magazines order by sort`;
    const posts = await sql`select id, title, magazine_id, series, status, scheduled_at, published_at, published_url, locked_by_owner from public.posts where status = any(${SHOWN}) order by scheduled_at nulls last`;
    // 一覧用の小さな見出し画像（署名付きURL・1時間）
    const ids = posts.map((p) => p.id);
    const heads = ids.length ? await sql`select distinct on (post_id) post_id, storage_path from public.post_images where kind = 'header' and post_id = any(${ids}) order by post_id, sort, created_at desc` : [];
    if (heads.length) {
      const { data } = await sb.storage.from("post-images").createSignedUrls(heads.map((x) => x.storage_path), 3600);
      const byPath = new Map((data ?? []).map((d) => [d.path, d.signedUrl]));
      const thumb = new Map(heads.map((x) => [x.post_id, byPath.get(x.storage_path) ?? null]));
      for (const p of posts) p.thumb = thumb.get(p.id) ?? null;
    }
    // 公開済み・見送りになった記事の「投稿」のやることを片付けてから、未完了のやることを返す
    await sql`update public.owner_tasks t set status = case when p.status = 'published' then 'done' else 'dismissed' end, answered_at = now() from public.posts p where t.post_id = p.id and t.kind = 'post' and t.status = 'open' and p.status in ('published','skipped')`;
    const tasks = await openTasks();
    // 朝の記事：今日（日本時間）のページ。まだなら null（画面は「準備中」）
    // day は文字列（YYYY-MM-DD）で返す（postgres.js は date 型を Date にしてしまい、画面の日付比較が外れるため）
    const [morning] = await sql`select day::text as day, url, count from public.daily_links where day = (now() at time zone 'Asia/Tokyo')::date`;
    return json(req, { magazines, posts, synced, tasks, morning: morning ?? null, ...(await planExtras()), ...(await draftInfo()) });
  }
  if (body.op === "post" && typeof body.id === "string" && /^[0-9a-f-]{36}$/.test(body.id)) {
    const rows = await sql`select id, title, magazine_id, series, status, scheduled_at, published_at, published_url, body_md, x_text, hashtags, locked_by_owner from public.posts where id = ${body.id} and status = any(${SHOWN})`;
    if (!rows.length) return json(req, { post: null });
    const imgs = await sql`select storage_path, file_name, kind, alt, sort from public.post_images where post_id = ${body.id} order by sort`;
    const post_images = [];
    for (const i of imgs) {
      const { data } = await sb.storage.from("post-images").createSignedUrl(i.storage_path, 3600);
      post_images.push({ ...i, url: data?.signedUrl ?? null });
    }
    const [draft] = await sql`select post_id, state, mode, note_edit_url, saved_at, requested_at, attempts, next_try_at, last_error_kind, left(last_error_message, 160) as last_error_message, last_error_at, updated_at from public.note_drafts where post_id = ${body.id}`;
    return json(req, { post: { ...rows[0], post_images, draft: draft ?? null } });
  }
  if (body.op === "tasks") return json(req, { tasks: await openTasks() });
  // やることへの返事：選んだ答え（判断）か「done」（やった・読んだ）と一言メモ
  if (body.op === "answer" && typeof body.id === "string" && /^[0-9a-f-]{36}$/.test(body.id)) {
    const rows = await sql`select id, kind, options from public.owner_tasks where id = ${body.id} and status = 'open'`;
    if (!rows.length) return json(req, { ok: false, error: "終わっているか、見つかりません", tasks: await openTasks() });
    let opts: string[] = Array.isArray(rows[0].options) ? rows[0].options.map(String) : [];
    if (!opts.length && (rows[0].kind === "decision" || rows[0].kind === "deadline")) opts = ["OK", "見送り"];
    const ans = typeof body.answer === "string" ? body.answer.slice(0, 40) : "";
    const note = typeof body.note === "string" ? body.note.trim().slice(0, 500) : "";
    // 「コメントのみ」＝選ばずにコメントだけ返す（定期実行が読んで対応し、必要なら判断を出し直す）
    if (!(ans === "done" || opts.includes(ans) || (ans === "コメントのみ" && note))) return json(req, { error: "bad answer" }, 400);
    await sql`update public.owner_tasks set status = 'done', answer = ${ans}, answer_note = ${note || null}, answered_at = now() where id = ${body.id} and status = 'open'`;
    return json(req, { ok: true, tasks: await openTasks() });
  }
  // 開いた＝見た（件数バッジから外す。返事をするまでは一覧に残る）
  if (body.op === "seen" && typeof body.id === "string" && /^[0-9a-f-]{36}$/.test(body.id)) {
    await sql`update public.owner_tasks set seen_at = now() where id = ${body.id} and status = 'open' and seen_at is null`;
    return json(req, { ok: true, tasks: await openTasks() });
  }
  // スケジュールの入れ替え：記事を別の日へ。移動先に未公開の記事があれば2本の日付を入れ替える。時刻はそれぞれ元のまま。動かした記事には「本人が決めた日」の印
  if (body.op === "move" && typeof body.id === "string" && UUID.test(body.id) && DAY.test(String(body.day))) {
    try {
      const res = await sql.begin(async (tx) => {
        await tx`select set_config('kit.owner_move', 'on', true)`;
        const [src] = await tx`select id, title, status, scheduled_at, (scheduled_at at time zone 'Asia/Tokyo')::date::text as day, coalesce(to_char(scheduled_at at time zone 'Asia/Tokyo', 'HH24:MI'), '21:00') as hm from public.posts where id = ${body.id} for update`;
        if (!src) throw new Error("記事が見つかりません");
        if (!["candidate", "draft", "ready"].includes(src.status)) throw new Error("公開済みの記事は動かせません");
        if (src.day === body.day) return { moved: 0 };
        const off = await tx`select 1 from public.day_off where day = ${body.day}::date`;
        if (off.length) throw new Error("その日は「休み」です");
        const pub = await tx`select 1 from public.posts where status = 'published' and (coalesce(published_at, scheduled_at) at time zone 'Asia/Tokyo')::date = ${body.day}::date`;
        if (pub.length) throw new Error("その日はすでに公開済みの記事があります");
        const others = await tx`select id, coalesce(to_char(scheduled_at at time zone 'Asia/Tokyo', 'HH24:MI'), '21:00') as hm from public.posts where id <> ${body.id} and status in ('candidate','draft','ready') and (scheduled_at at time zone 'Asia/Tokyo')::date = ${body.day}::date for update`;
        await tx`update public.posts set scheduled_at = ((${body.day}::text || ' ' || ${src.hm}::text)::timestamp at time zone 'Asia/Tokyo'), locked_by_owner = true, notified_at = null where id = ${body.id}`;
        for (const o of others) {
          if (src.day) await tx`update public.posts set scheduled_at = ((${src.day}::text || ' ' || ${o.hm}::text)::timestamp at time zone 'Asia/Tokyo'), locked_by_owner = true, notified_at = null where id = ${o.id}`;
          else await tx`update public.posts set scheduled_at = null, locked_by_owner = true, notified_at = null where id = ${o.id}`;
        }
        return { moved: 1, swapped: others.length };
      });
      return json(req, { ok: true, ...res });
    } catch (e) { return json(req, { ok: false, error: String((e as Error).message).slice(0, 120) }); }
  }
  // 時刻だけ変える（日付はそのまま）。本人が決めた日の印を付ける
  if (body.op === "settime" && typeof body.id === "string" && UUID.test(body.id) && HM.test(String(body.time))) {
    try {
      await sql.begin(async (tx) => {
        await tx`select set_config('kit.owner_move', 'on', true)`;
        const r = await tx`update public.posts set scheduled_at = (((scheduled_at at time zone 'Asia/Tokyo')::date::text || ' ' || ${body.time}::text)::timestamp at time zone 'Asia/Tokyo'), locked_by_owner = true, notified_at = null where id = ${body.id} and status in ('candidate','draft','ready') and scheduled_at is not null returning id`;
        if (!r.length) throw new Error("公開済み、または日付が決まっていない記事です");
      });
      return json(req, { ok: true });
    } catch (e) { return json(req, { ok: false, error: String((e as Error).message).slice(0, 120) }); }
  }
  // 「休み」の印を付ける・外す。予定が入っている日には付けない
  if (body.op === "dayoff" && DAY.test(String(body.day))) {
    if (body.off) {
      const busy = await sql`select title from public.posts where status in ('candidate','draft','ready') and (scheduled_at at time zone 'Asia/Tokyo')::date = ${body.day}::date limit 1`;
      if (busy.length) return json(req, { ok: false, error: "予定が入っています。先に記事を別の日へ動かしてください" });
      await sql`insert into public.day_off (day) values (${body.day}::date) on conflict (day) do nothing`;
    } else await sql`delete from public.day_off where day = ${body.day}::date`;
    return json(req, { ok: true, ...(await planExtras()) });
  }
  // 下書き作成を依頼する：state='queued'・requested_at=now()（行がなければ作る）。作成中・公開済み・作成前の候補には出さない
  if (body.op === "draft_request" && typeof body.id === "string" && UUID.test(body.id)) {
    const [p] = await sql`select status from public.posts where id = ${body.id}`;
    if (!p || !["draft", "ready"].includes(p.status)) return json(req, { ok: false, error: "作成中・準備完了の記事だけ依頼できます" });
    const [d] = await sql`select state from public.note_drafts where post_id = ${body.id}`;
    if (d && d.state === "claimed") return json(req, { ok: false, error: "いま作成中です" });
    await sql`insert into public.note_drafts (post_id, state, requested_at) values (${body.id}, 'queued', now())
              on conflict (post_id) do update set state = 'queued', requested_at = now(), updated_at = now()`;
    return json(req, { ok: true, ...(await draftInfo()) });
  }
  // 自動で作らない：state='excluded'
  if (body.op === "draft_exclude" && typeof body.id === "string" && UUID.test(body.id)) {
    const [p] = await sql`select 1 from public.posts where id = ${body.id}`;
    if (!p) return json(req, { ok: false, error: "記事が見つかりません" });
    const [d] = await sql`select state from public.note_drafts where post_id = ${body.id}`;
    if (d && d.state === "claimed") return json(req, { ok: false, error: "いま作成中です。終わってから変えてください" });
    await sql`insert into public.note_drafts (post_id, state) values (${body.id}, 'excluded')
              on conflict (post_id) do update set state = 'excluded', updated_at = now()`;
    return json(req, { ok: true, ...(await draftInfo()) });
  }
  // 下書きの自動作成のオン／オフ（automation_settings の note_drafter）。オンに戻すときは stop_reason='none'・consecutive_failures=0
  if (body.op === "drafter_set" && typeof body.enabled === "boolean") {
    if (body.enabled) {
      await sql`update public.automation_settings set enabled = true, stop_reason = 'none', consecutive_failures = 0, updated_at = now() where name = 'note_drafter'`;
    } else {
      const why = typeof body.reason === "string" && body.reason.trim() ? body.reason.trim().slice(0, 200) : "編集デスクで本人がオフにした";
      await sql`update public.automation_settings set enabled = false, stop_reason = 'owner', stop_detail = ${why}, updated_at = now() where name = 'note_drafter'`;
    }
    return json(req, { ok: true, ...(await draftInfo()) });
  }
  // 通知の登録・解除（ブラウザの PushSubscription をそのまま受け取る）
  if (body.op === "subscribe" && body.sub && typeof body.sub.endpoint === "string" && /^https:\/\//.test(body.sub.endpoint)) {
    const k = body.sub.keys ?? {};
    if (typeof k.p256dh !== "string" || typeof k.auth !== "string") return json(req, { error: "bad subscription" }, 400);
    const ua = String(req.headers.get("user-agent") ?? "").slice(0, 200);
    await sql`insert into public.push_subscriptions (endpoint, p256dh, auth, user_agent) values (${body.sub.endpoint}, ${k.p256dh}, ${k.auth}, ${ua})
              on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, user_agent = excluded.user_agent`;
    return json(req, { ok: true });
  }
  if (body.op === "unsubscribe" && typeof body.endpoint === "string") {
    await sql`delete from public.push_subscriptions where endpoint = ${body.endpoint}`;
    return json(req, { ok: true });
  }
  // 「テスト通知」ボタン（夜間でもすぐ送る）
  if (body.op === "testpush") {
    await sql`select private.push_send('テスト通知', 'アイコンの件数バッジが出ているか確認してください', './#notify')`;
    return json(req, { ok: true });
  }
  return json(req, { error: "bad request" }, 400);
});
