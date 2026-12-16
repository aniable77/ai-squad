const CACHE="combinze-shell-v23";
const CORE=["./","./index.html","./studio.html","./manifest.webmanifest","./icon.svg"];
const isCacheableAsset=request=>{
 const url=new URL(request.url);
 return request.destination==="script"||
  request.destination==="style"||
  request.destination==="image"||
  request.destination==="font"||
  url.pathname.endsWith("/manifest.webmanifest");
};
const isSafePublicResponse=response=>{
 if(!response.ok||response.type!=="basic")return false;
 const cacheControl=response.headers.get("Cache-Control")||"";
 return !/\b(no-store|private)\b/i.test(cacheControl)&&!response.headers.has("Set-Cookie");
};
self.addEventListener("install",event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(CORE)).then(()=>self.skipWaiting()));});
self.addEventListener("activate",event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));});
self.addEventListener("fetch",event=>{
 const request=event.request;
 if(request.method!=="GET"||new URL(request.url).origin!==self.location.origin||request.headers.has("Authorization"))return;
 if(request.mode==="navigate"){
  event.respondWith(fetch(request).then(response=>{if(isSafePublicResponse(response)){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(request,copy));}return response;}).catch(()=>caches.match(request).then(cached=>cached||caches.match("./index.html")) ));
  return;
 }
 if(!isCacheableAsset(request))return;
 event.respondWith(caches.match(request).then(cached=>cached||fetch(request).then(response=>{
  if(isSafePublicResponse(response)){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(request,copy));}
  return response;
 })));
});
