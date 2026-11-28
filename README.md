# note-post-kit

note（ただいま処理中。）の投稿予定と投稿素材をスマホで確認するための静的サイト。

- 記事データ・画像は Supabase（非公開）にあり、このリポジトリには置かない
- サイトは鍵付きURLで開いたときだけ、Edge Function `kit-api` 経由で読み込む
- `config.js` の publishable key は公開前提の鍵（データはRLSと鍵で保護）
- 画面：予定／カテゴリ別／日付別／投稿詳細
