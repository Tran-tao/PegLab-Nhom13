
const cache="peglab-web-7abfe7e28e6a10df";
const files=["assets/chain-D6Sldk6j.js","assets/charts-CLKy8gLD.js","assets/engine.worker-BeBBQ-dT.js","assets/index-Cx77dFp1.js","assets/index-XBMTaat_.css","data/full-collapse.json","data/receipt-35.json","data/stable-history.json","data/stablecoins.json","data/terra.json","data/usdc.json","index.html"];
self.addEventListener('install',event=>event.waitUntil(
  caches.open(cache).then(store=>store.addAll(files.map(file=>new URL(file,self.registration.scope).href))).then(()=>self.skipWaiting())
));
self.addEventListener('activate',event=>event.waitUntil(Promise.all([
  self.clients.claim(),
  caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('peglab-web-')&&key!==cache).map(key=>caches.delete(key))))
])));
self.addEventListener('fetch',event=>{
  const request=event.request;
  const path=new URL(request.url);
  if(request.method!=='GET'||path.origin!==self.location.origin||path.pathname.startsWith('/api/'))return;
  const root=self.registration.scope;
  const known=files.includes(request.url.slice(root.length));
  if(request.mode==='navigate'){
    event.respondWith(caches.open(cache).then(store=>store.match(new URL('index.html',root).href)).then(response=>response??fetch(request)));
  }else if(known){
    event.respondWith(caches.open(cache).then(store=>store.match(request.url,{ignoreVary:true})).then(response=>response??fetch(request)));
  }
});
