// 編集デスク（kit-api）用：Notionの読み取り専用操作（追加のみ。既存の操作には関与しない）
// - notion_list：対象ごとにタイトル・要約・日付だけを返す
// - notion_page：ページIDを指定し、本文（ブロック）を返す
// 読める範囲は下の6か所だけ（それ以外のページIDは、連携が接続されていても拒否する）
// トークンは Supabase の Secrets「NOTION_TOKEN」からだけ読む（ソースには書かない）

const NOTION_VERSION = "2022-06-28";
const API = "https://api.notion.com/v1";

// データベース（親が一致する行だけ読める）
const DBS: Record<string, { id: string; label: string }> = {
  reactions: { id: "4252706e-f5ab-81d1-b550-c4e04875c9ec", label: "note反応記録" },
  ideas: { id: "4252706e-f5ab-819b-af3b-cfc15923a4a1", label: "note提案ボード" },
  kyogi: { id: "4252706e-f5ab-81e7-97f0-f2de7b84d03f", label: "AI間協議ボード" },
  neta: { id: "4252706e-f5ab-8144-9aaa-fe9addd497eb", label: "ネタ帳" },
};
// ページ（そのページ自身と、depth 階層下までの子ページだけ読める）
const PAGES: Record<string, { id: string; label: string; depth: number }> = {
  morning: { id: "4262706e-f5ab-818c-ba12-e46eab3e0f55", label: "朝の記事", depth: 2 }, // 日付ページ＞記事ページ
  thoughts: { id: "4242706e-f5ab-816f-a2b9-f1dd377e3f1a", label: "記事・考察", depth: 3 },
};

const dash = (s: string) => {
  const h = String(s ?? "").toLowerCase().replace(/[^0-9a-f]/g, "");
  return h.length === 32 ? `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}` : "";
};

class NErr extends Error {}

// 同時に動かす数を絞って並列に処理する（Notion API の上限 平均3回/秒に合わせて3本まで）
async function pool<T, R>(items: T[], n: number, f: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await f(items[k]); }
  }));
  return out;
}

// 短時間キャッシュ（同じ実行環境の中だけ。一覧3分・本文5分）
const CACHE = new Map<string, { at: number; v: any }>();
function cached<T>(key: string, ttlMs: number, f: () => Promise<T>): Promise<T> {
  const c = CACHE.get(key);
  if (c && Date.now() - c.at < ttlMs) return Promise.resolve({ ...c.v, cached: true });
  return f().then((v: any) => { if (v?.ok) { if (CACHE.size > 200) CACHE.clear(); CACHE.set(key, { at: Date.now(), v }); } return v; });
}

async function nf(path: string, init: RequestInit = {}): Promise<any> {
  const token = Deno.env.get("NOTION_TOKEN");
  if (!token) throw new NErr("Notion連携が未設定です");
  const ac = new AbortController();
  const tm = setTimeout(() => ac.abort(), 8000);
  try {
    const r = await fetch(API + path, {
      ...init,
      signal: ac.signal,
      headers: { "Authorization": `Bearer ${token}`, "Notion-Version": NOTION_VERSION, "Content-Type": "application/json" },
    });
    if (r.status === 404) throw new NErr("見つからないか、連携が接続されていません");
    if (r.status === 429) throw new NErr("Notionが混み合っています。少し待ってください");
    if (!r.ok) throw new NErr(`Notionの読み取りに失敗しました（${r.status}）`);
    return await r.json();
  } catch (e) {
    if (e instanceof NErr) throw e;
    throw new NErr("Notionに接続できませんでした");
  } finally {
    clearTimeout(tm);
  }
}

const rt = (a: any[] | undefined) => (a ?? []).map((t) => t?.plain_text ?? "").join("");

// プロパティを文字列にする
function propText(p: any): string {
  if (!p) return "";
  switch (p.type) {
    case "title": return rt(p.title);
    case "rich_text": return rt(p.rich_text);
    case "select": return p.select?.name ?? "";
    case "status": return p.status?.name ?? "";
    case "multi_select": return (p.multi_select ?? []).map((x: any) => x.name).join("、");
    case "date": return p.date ? [p.date.start, p.date.end].filter(Boolean).join(" → ") : "";
    case "number": return p.number == null ? "" : String(p.number);
    case "checkbox": return p.checkbox ? "✓" : "";
    case "url": return p.url ?? "";
    case "email": return p.email ?? "";
    case "phone_number": return p.phone_number ?? "";
    case "created_time": return p.created_time ?? "";
    case "last_edited_time": return p.last_edited_time ?? "";
    case "people": return (p.people ?? []).map((x: any) => x.name ?? "").join("、");
    case "relation": return (p.relation ?? []).length ? `${p.relation.length}件` : "";
    case "formula": { const f = p.formula ?? {}; const v = f[f.type]; return v == null ? "" : typeof v === "object" ? (v.start ?? "") : String(v); }
    case "rollup": { const r = p.rollup ?? {}; return r.type === "number" ? String(r.number ?? "") : ""; }
    default: return "";
  }
}

// 一覧用：数値は数値のまま、チェックは true/false、それ以外は文字列（長い文字列は300字まで）
function propVal(p: any): string | number | boolean | null {
  if (!p) return null;
  if (p.type === "number") return p.number ?? null;
  if (p.type === "checkbox") return !!p.checkbox;
  if (p.type === "formula" && (p.formula?.type === "number" || p.formula?.type === "boolean")) return p.formula[p.formula.type] ?? null;
  if (p.type === "rollup" && p.rollup?.type === "number") return p.rollup.number ?? null;
  const t = propText(p);
  return t ? t.slice(0, 300) : null;
}
function propsOf(page: any) {
  const o: Record<string, string | number | boolean> = {};
  for (const [k, p] of Object.entries(page.properties ?? {})) { const v = propVal(p); if (v !== null && v !== "") o[k] = v; }
  return o;
}

const SUMMARY_KEYS = ["要約", "要点", "概要", "内容", "提案内容", "メモ", "本文", "集計範囲"];
const DATE_KEYS = ["日付", "取得日", "起票日", "作成日", "期限"];

function summarize(page: any) {
  const props = page.properties ?? {};
  const entries = Object.entries(props) as [string, any][];
  const title = rt((entries.find(([, p]) => p.type === "title")?.[1] ?? {}).title) || "（無題）";
  let summary = "";
  for (const k of SUMMARY_KEYS) if (props[k] && propText(props[k])) { summary = propText(props[k]); break; }
  if (!summary) summary = propText(entries.find(([, p]) => p.type === "rich_text" && rt(p.rich_text))?.[1]);
  let date = "";
  for (const k of DATE_KEYS) if (props[k]?.type === "date" && props[k].date) { date = props[k].date.start; break; }
  if (!date) date = entries.find(([, p]) => p.type === "date" && p.date)?.[1]?.date?.start ?? page.created_time ?? "";
  return { id: page.id, title, summary: summary.slice(0, 200), date, url: page.url ?? "" };
}

// ページIDが6か所のどこに属するかを、親をたどって確かめる（属さなければ null）
async function targetOf(id: string): Promise<{ key: string; page: any } | null> {
  const page = await nf(`/pages/${id}`);
  if (page.archived || page.in_trash) return null;
  let parent = page.parent;
  let pageHops = 0;
  for (let i = 0; i < 8 && parent; i++) {
    if (parent.type === "database_id") {
      const k = Object.keys(DBS).find((x) => DBS[x].id === dash(parent.database_id));
      return k && pageHops === 0 ? { key: k, page } : null; // DBの行そのものだけ（行の子ページは対象外）
    }
    if (parent.type === "workspace") break;
    const pid = dash(parent.page_id ?? parent.block_id ?? "");
    if (!pid) break;
    if (parent.type === "page_id") {
      pageHops++;
      const k = Object.keys(PAGES).find((x) => PAGES[x].id === pid);
      if (k) return pageHops <= PAGES[k].depth ? { key: k, page } : null;
      parent = (await nf(`/pages/${pid}`)).parent;
    } else if (parent.type === "block_id") {
      parent = (await nf(`/blocks/${pid}`)).parent;
    } else break;
  }
  // 対象ページそのもの
  const k = Object.keys(PAGES).find((x) => PAGES[x].id === dash(id));
  return k ? { key: k, page } : null;
}

// 子ページ（child_page ブロック）の一覧
async function childPages(id: string, limit: number, cursor?: string) {
  const q = new URLSearchParams({ page_size: "100" });
  if (cursor) q.set("start_cursor", cursor);
  const r = await nf(`/blocks/${id}/children?${q}`);
  const all = (r.results ?? []).filter((b: any) => b.type === "child_page")
    .map((b: any) => ({ id: b.id, title: b.child_page?.title ?? "（無題）", summary: "", date: b.created_time ?? "", has_children: !!b.has_children }));
  // limit を超えた分は返さず、続きは次の子ページのIDから（Notionの start_cursor はブロックID）
  const items = all.slice(0, limit);
  const next_cursor = all.length > limit ? all[limit].id : (r.has_more ? r.next_cursor : null);
  return { items, next_cursor };
}

// ブロックを読みやすい形に
function simplify(b: any) {
  const v = b[b.type] ?? {};
  const o: any = { type: b.type, text: rt(v.rich_text) };
  if (b.type === "to_do") o.checked = !!v.checked;
  if (b.type === "code") o.language = v.language ?? "";
  if (b.type === "child_page") { o.text = v.title ?? ""; o.id = b.id; }
  if (b.type === "child_database") { o.text = v.title ?? ""; }
  if (b.type === "bookmark" || b.type === "embed" || b.type === "link_preview") o.url = v.url ?? "";
  if (["image", "file", "pdf", "video"].includes(b.type)) { o.url = v.type === "external" ? v.external?.url : v.file?.url; o.text = rt(v.caption); }
  if (b.type === "table_row") o.cells = (v.cells ?? []).map((c: any[]) => rt(c));
  if (b.type === "equation") o.text = v.expression ?? "";
  return o;
}

async function blocks(id: string, depth: number, budget: { n: number }): Promise<any[]> {
  const out: any[] = [];
  let cursor: string | undefined;
  do {
    const q = new URLSearchParams({ page_size: "100" });
    if (cursor) q.set("start_cursor", cursor);
    const r = await nf(`/blocks/${id}/children?${q}`);
    const page: any[] = [];
    for (const b of r.results ?? []) {
      if (budget.n-- <= 0) break;
      page.push(b);
    }
    // 子ページ・子DBの中身は開かない（必要なら id を指定して別に開く）。入れ子は3本ずつ並列に読む
    const kids = await pool(page, 3, (b: any) =>
      b.has_children && depth > 0 && !["child_page", "child_database"].includes(b.type) ? blocks(b.id, depth - 1, budget) : Promise.resolve(null));
    page.forEach((b, i) => { const s = simplify(b); if (kids[i]) s.children = kids[i]; out.push(s); });
    if (budget.n <= 0) return out;
    cursor = r.has_more ? r.next_cursor : undefined;
  } while (cursor && budget.n > 0);
  return out;
}

async function listOne(target: string, limit: number, cursor?: string, parent?: string) {
  if (DBS[target]) {
    const r = await nf(`/databases/${DBS[target].id}/query`, {
      method: "POST",
      body: JSON.stringify({ page_size: limit, ...(cursor ? { start_cursor: cursor } : {}), sorts: [{ timestamp: "created_time", direction: "descending" }] }),
    });
    // DBの行は本文を持たないことが多いので、一覧に項目の値（properties）も付ける
    return { ok: true, target, label: DBS[target].label, items: (r.results ?? []).map((p: any) => ({ ...summarize(p), properties: propsOf(p) })), next_cursor: r.has_more ? r.next_cursor : null };
  }
  if (PAGES[target]) {
    // parent を指定すると、その子ページ（例：朝の記事の日付ページの中の記事）を返す
    let id = PAGES[target].id;
    if (parent) {
      const pid = dash(parent);
      const t = pid ? await targetOf(pid) : null;
      if (!t || t.key !== target) return { ok: false, error: "対象外のページです" };
      id = pid;
    }
    const r = await childPages(id, limit, cursor);
    return { ok: true, target, label: PAGES[target].label, ...r };
  }
  return { ok: false, error: "対象が正しくありません" };
}

// 1回の呼び出し全体の上限（止まったままにしない）
function withBudget<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new NErr("時間内に読み取れませんでした。もう一度試してください")), ms))]);
}

async function run(body: any) {
  const limit = Math.min(Math.max(Number(body.limit) || 30, 1), 50);
  const cursor = typeof body.cursor === "string" && body.cursor.length < 200 ? body.cursor : undefined;
  const parent = typeof body.parent === "string" ? body.parent : undefined;
  if (body.op === "notion_list") {
    const target = String(body.target ?? "");
    return await cached(`l|${target}|${limit}|${cursor ?? ""}|${parent ?? ""}`, 180000, () => listOne(target, limit, cursor, parent));
  }
  if (body.op === "notion_lists") {
    // まとめ取得：複数の対象の一覧を1回で（初期表示用。cursor・parent は使わない）
    const targets = Array.isArray(body.targets) ? [...new Set(body.targets.map(String))].slice(0, 6) as string[] : [];
    if (!targets.length) return { ok: false, error: "targets を指定してください" };
    const lists = await pool(targets, 3, (t) => cached(`l|${t}|${limit}||`, 180000, () => listOne(t, limit)).catch((e) => ({ ok: false, error: e instanceof NErr ? e.message : "読み取りに失敗しました" })));
    const results: Record<string, any> = {};
    targets.forEach((t, i) => { results[t] = lists[i]; });
    return { ok: true, results };
  }
  if (body.op === "notion_page") {
    const id = dash(body.id);
    if (!id) return { ok: false, error: "ページIDが正しくありません" };
    return await cached(`p|${id}`, 300000, async () => {
      const t = await targetOf(id);
      if (!t) return { ok: false, error: "対象外のページです" };
      const props: Record<string, string> = {};
      for (const [k, p] of Object.entries(t.page.properties ?? {})) { const s = propText(p); if (s) props[k] = s; }
      const content = await blocks(id, 2, { n: 400 });
      return { ok: true, target: t.key, page: { ...summarize(t.page), properties: props, last_edited: t.page.last_edited_time, blocks: content } };
    });
  }
  return { ok: false, error: "bad request" };
}

export async function notionOp(body: any) {
  const t0 = Date.now();
  try {
    const r = await withBudget(run(body), 25000);
    console.log(`notion ${body.op} ${body.target ?? ""} ${Date.now() - t0}ms${(r as any)?.cached ? " cached" : ""}`);
    return r;
  } catch (e) {
    console.log(`notion ${body.op} failed ${Date.now() - t0}ms ${e instanceof NErr ? e.message : String(e)}`);
    return { ok: false, error: e instanceof NErr ? e.message : "読み取りに失敗しました" };
  }
}
