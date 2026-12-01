// 公開してよい設定だけを置く（Supabaseの publishable key は公開前提の鍵。データはRLSで本人だけに制限）
window.KIT_CONFIG = {
  supabaseUrl: "https://mnnlplytmakkvfjypkbl.supabase.co",
  publishableKey: "sb_publishable_CdOksQ8fteAzuqQUbR-a8g_B1BF1u4g",
  bucket: "post-images",
  timeZone: "Asia/Tokyo",
  // Web Push の公開鍵（公開してよい鍵。秘密鍵は Supabase Vault にだけある）
  // 「管理チャットで相談する」ボタンの行き先（Claudeアプリの note運用プロジェクト。本人が指定。空のあいだはボタンを押すと案内だけ出る）
  consultUrl: "",
  vapidPublicKey: "BIXdXj-uF1Y3r-6b9wctTlkeBE7L8VqdXwvg7UsJ0SM2v4JYkIQ8sU6K3eeLTE_3EZT6JRCZtgb-TK9jImruLjY"
};
