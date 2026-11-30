# note-post-kit（編集デスク）

note（ただいま処理中。）の投稿予定と投稿素材を確認するための静的サイト（スマホ優先）。

- 記事データ・画像は Supabase（非公開）にあり、このリポジトリには置かない
- サイトは鍵付きURLで開いたときだけ、Edge Function `kit-api` 経由で読み込む
- `kit-api` は一覧を返すときに note のRSSを読み、公開された記事を「公開済み」にして実際の公開日時（published_at）を記録する。公開予定（scheduled_at）とは別に持つ
- `config.js` の publishable key は公開前提の鍵（データはRLSと鍵で保護）
- 画面：ホーム（朝の記事・次の投稿・今後の予定・最近の公開）／スケジュール（月間カレンダー）／記事一覧（状態・シリーズで絞り込み）／記事詳細（note・Xのタブ、画面下にタグのコピーとnote・Xを開くボタン）
- 旧URL（#category・#dates）は記事一覧・スケジュールに切り替わる
- 通知ページ（右上の🔔）：Supabase の public.owner_tasks（判断／応募・締切／依頼／お知らせ）。一覧はタイトルと期限、押すと全文・関連リンク・おすすめ・返事（kit-api の list・answer）
- 通知：ホーム画面に追加したWebアプリ（manifest・sw.js）。Web Push は Edge Function `send-push`。pg_cron で朝8:00（kit_morning）と5分ごと（kit_tick：投稿の推奨時刻・締切3日前・夜間にためた通知）。異常は public.kit_notify。23:00〜7:00は送らずにためる。アイコンの件数バッジ＝未対応の通知の件数
- 朝の記事：public.daily_links（情報収集が記録後に今日のページURLと本数を保存）
- VAPIDの秘密鍵と send-push の合言葉は Supabase Vault にだけある（このリポジトリには公開鍵だけ）
- `supabase/functions/` は Edge Function のソースの控え
