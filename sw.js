const CACHE='dawai-sathi-v3'
const SHELL=['./','index.html','css/styles.css','js/config.js','js/i18n.js','js/store.js','js/app.js','manifest.webmanifest','assets/icon-192.png','assets/icon-512.png','assets/logo-light.png','assets/logo-dark.png']
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).catch(()=>{}));self.skipWaiting()})
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==CACHE).map(x=>caches.delete(x)))).then(()=>clients.claim())))
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return
  e.respondWith(fetch(r).then(res=>{const cp=res.clone();caches.open(CACHE).then(c=>c.put(r,cp));return res}).catch(()=>caches.match(r).then(m=>m||caches.match('index.html'))))
})
self.addEventListener('push',e=>{
  let d={title:'Time for your medicine',body:''};try{d=e.data.json()}catch{}
  e.waitUntil(self.registration.showNotification(d.title,{body:d.body,icon:'assets/icon-192.png',badge:'assets/icon-192.png',tag:(d.med||'')+d.time,renotify:true,requireInteraction:true,vibrate:[300,150,300],data:d,
    actions:[{action:'taken',title:'Taken'},{action:'skipped',title:'Skip'}]}))
})
self.addEventListener('notificationclick',e=>{
  const d=e.notification.data||{};e.notification.close()
  const q=e.action?`?act=${e.action}&med=${d.med}&time=${d.time}&date=${d.date}`:'./'
  e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>{
    for(const c of cs){if('focus' in c){c.postMessage({type:'dose-action',action:e.action,med:d.med,time:d.time,date:d.date});return c.focus()}}
    return clients.openWindow(q)}))
})
