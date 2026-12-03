import {createHash} from 'node:crypto';
import {readdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
const root=new URL('../dist/',import.meta.url);
const list=async(dir='')=>{
  const entries=await readdir(new URL(dir,root),{withFileTypes:true});
  return (await Promise.all(entries.map(e=>{
    const item=join(dir,e.name).replaceAll('\\','/');
    return e.isDirectory()?list(item+'/'):item;
  }))).flat();
};
const files=(await list()).filter(p=>p!=='sw.js').sort();
const hash=createHash('sha256');
for(const file of files)hash.update(await readFile(new URL(file,root)));
const cache='peglab-web-'+hash.digest('hex').slice(0,16);
await writeFile(new URL('sw.js',root),`
const cache=${JSON.stringify(cache)};
const files=${JSON.stringify(files)};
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
`);
