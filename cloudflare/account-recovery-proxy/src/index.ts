interface Env { SUPABASE_URL:string; SUPABASE_ANON_KEY:string; RECOVERY_PROXY_HMAC_SECRET:string; ALLOWED_ORIGIN?:string }
const enc=new TextEncoder(), ORIGIN="https://aniable77.github.io", MAX=4096;
const routes:Record<string,string>={"/recovery/enroll":"/functions/v1/account-recovery-enroll","/recovery/reset":"/functions/v1/account-recovery-reset"};
const json=(body:unknown,status:number,origin=ORIGIN)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store","Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"authorization, content-type","Vary":"Origin"}});
async function readLimited(req:Request):Promise<Uint8Array|null>{
 const declared=Number(req.headers.get("Content-Length")||0);if(declared>MAX)return null;
 if(!req.body)return new Uint8Array();
 const reader=req.body.getReader(),chunks:Uint8Array[]=[];let total=0;
 while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>MAX){await reader.cancel();return null;}chunks.push(value);}
 const all=new Uint8Array(total);let offset=0;for(const chunk of chunks){all.set(chunk,offset);offset+=chunk.byteLength;}return all;
}
const hex=(b:Uint8Array)=>Array.from(b,x=>x.toString(16).padStart(2,"0")).join("");
async function sha(b:Uint8Array){return hex(new Uint8Array(await crypto.subtle.digest("SHA-256",b)))}
async function hmac(secret:string,value:string){const k=await crypto.subtle.importKey("raw",enc.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);return hex(new Uint8Array(await crypto.subtle.sign("HMAC",k,enc.encode(value))))}
function safeSupabaseOrigin(value:string):string|null{try{const url=new URL(value);if(url.protocol!=="https:"||url.username||url.password||url.pathname!=="/"||url.search||url.hash)return null;return url.origin}catch{return null}}
export default {async fetch(req:Request,env:Env):Promise<Response>{
 const origin=env.ALLOWED_ORIGIN||ORIGIN;
 if(req.headers.get("Origin")!==origin)return json({error:"Origin not allowed"},403,origin);
 const path=routes[new URL(req.url).pathname];if(!path)return json({error:"Not found"},404,origin);
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:{"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"authorization, content-type","Vary":"Origin"}});
 if(req.method!=="POST")return json({error:"Method not allowed"},405,origin);
 if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get("Content-Type")||""))return json({error:"Content-Type must be application/json."},415,origin);
 const body=await readLimited(req);if(body===null)return json({error:"Request too large."},413,origin);
 const ip=req.headers.get("CF-Connecting-IP");if(!ip||ip.length>64||/[ ,\t\r\n\u0000]/.test(ip))return json({error:"Recovery is temporarily unavailable."},503,origin);
 if(!env.SUPABASE_URL||!env.SUPABASE_ANON_KEY||!env.RECOVERY_PROXY_HMAC_SECRET||enc.encode(env.RECOVERY_PROXY_HMAC_SECRET).length<32)return json({error:"Recovery proxy is not configured."},503,origin);
 const supabaseOrigin=safeSupabaseOrigin(env.SUPABASE_URL);if(!supabaseOrigin)return json({error:"Recovery proxy is not configured."},503,origin);
 const auth=req.headers.get("Authorization");
 if(path.endsWith("account-recovery-enroll")&&(!auth||!/^Bearer\s+\S+$/i.test(auth)))return json({error:"Sign in again and enter your current password."},401,origin);
 const timestamp=String(Math.floor(Date.now()/1000)),nonce=hex(crypto.getRandomValues(new Uint8Array(24))),bodyHash=await sha(body),authorizationHash=await sha(enc.encode(auth||""));
 const signaturePath=path.startsWith("/functions/v1/")?path.slice("/functions/v1".length):path;
 const signature=await hmac(env.RECOVERY_PROXY_HMAC_SECRET,["POST",signaturePath,timestamp,nonce,bodyHash,authorizationHash,ip].join("\n"));
 const headers=new Headers({"Content-Type":"application/json","Origin":origin,"apikey":env.SUPABASE_ANON_KEY,"X-Recovery-Proxy-Timestamp":timestamp,"X-Recovery-Proxy-Nonce":nonce,"X-Recovery-Proxy-IP":ip,"X-Recovery-Proxy-Signature":signature});
 if(auth)headers.set("Authorization",auth);
 try{const upstream=await fetch(supabaseOrigin+path,{method:"POST",headers,body,redirect:"manual",signal:AbortSignal.timeout(10_000)});return new Response(upstream.body,{status:upstream.status,headers:{"Content-Type":upstream.headers.get("Content-Type")||"application/json","Cache-Control":"no-store","Access-Control-Allow-Origin":origin,"Vary":"Origin"}})}
 catch{return json({error:"Recovery is temporarily unavailable."},503,origin)}
}};
