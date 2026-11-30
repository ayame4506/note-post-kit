/* 編集デスクの Service Worker：通知を表示し、アイコンの件数バッジを更新する。
   画面のキャッシュはしない（いつも最新を読む） */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch(_) { d = {title: '編集デスク', body: e.data ? e.data.text() : ''}; }
  const n = Number.isFinite(d.badge) ? d.badge : null;
  const jobs = [self.registration.showNotification(d.title || '編集デスク', {
    body: d.body || '', icon: 'desk-192.png', badge: 'desk-192.png', tag: 'kit', renotify: true,
    data: {url: d.url || './#home'}
  })];
  if(n !== null && self.navigator && self.navigator.setAppBadge){
    jobs.push(n > 0 ? self.navigator.setAppBadge(n).catch(() => {}) : self.navigator.clearAppBadge().catch(() => {}));
  }
  e.waitUntil(Promise.all(jobs));
});

/* 通知を押したら「やること」（ホームのいちばん上）を開く。開いている画面があればそれを使う */
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const target = new URL((e.notification.data && e.notification.data.url) || './#home', self.registration.scope).href;
  e.waitUntil((async () => {
    const list = await self.clients.matchAll({type: 'window', includeUncontrolled: true});
    for(const c of list){
      if(c.url.startsWith(self.registration.scope)){
        await c.focus();
        c.postMessage({type: 'open', hash: new URL(target).hash});
        return;
      }
    }
    await self.clients.openWindow(target);
  })());
});
