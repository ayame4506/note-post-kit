// 投稿キットへの通知（Web Push）。呼び出せるのはDBの kit_notify だけ（vaultの push_secret で照合）。
// VAPIDの鍵は Supabase Vault にだけ置く。通知には未完了の「やること」の件数を入れ、アイコンの件数バッジに使う。
import postgres from "npm:postgres@3.4.5";
import webpush from "npm:web-push@3.6.7";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 1 });
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });
let ready = false;

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const sec = await sql`select name, decrypted_secret from vault.decrypted_secrets where name in ('push_secret','vapid_private_key','vapid_public_key')`;
  const v = Object.fromEntries(sec.map((r) => [r.name, r.decrypted_secret]));
  if (!v.push_secret || req.headers.get("x-push-secret") !== v.push_secret) return json({ error: "forbidden" }, 403);
  if (!ready) { webpush.setVapidDetails("https://ayame4506.github.io/note-post-kit/", v.vapid_public_key, v.vapid_private_key); ready = true; }

  const b = await req.json().catch(() => ({}));
  const [{ n }] = await sql`select count(*)::int as n from public.owner_tasks where status = 'open' and kind <> 'post' and seen_at is null`;
  const payload = JSON.stringify({ title: String(b.title || "投稿キット").slice(0, 80), body: String(b.body || "").slice(0, 160), url: String(b.url || "./#home"), badge: n });
  const subs = await sql`select endpoint, p256dh, auth from public.push_subscriptions`;
  let sent = 0, removed = 0; const errors: string[] = [];
  for (const s of subs) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86400, urgency: "high" });
      await sql`update public.push_subscriptions set last_ok_at = now() where endpoint = ${s.endpoint}`;
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) { await sql`delete from public.push_subscriptions where endpoint = ${s.endpoint}`; removed++; }
      else errors.push(String(code ?? (e as Error).message).slice(0, 120));
    }
  }
  return json({ subscriptions: subs.length, sent, removed, errors, badge: n });
});
