const ALLOWED_ORIGINS=new Set(["https://aniable77.github.io"]);
const AGENTS=[
 {id:"thinker",name:"Thinker",url:"https://combinze-thinker.reedyjhaddon.workers.dev/chat"},
 {id:"creator",name:"Creator",url:"https://combinze-creator.reedyjhaddon.workers.dev/chat"},
 {id:"researcher",name:"Researcher",url:"https://combinze-researcher.reedyjhaddon.workers.dev/chat"},
 {id:"builder",name:"Builder",url:"https://combinze-builder.reedyjhaddon.workers.dev/chat"}
];

const headersFor=origin=>({"Content-Type":"application/json","Cache-Control":"no-store",...(origin&&ALLOWED_ORIGINS.has(origin)?{"Access-Control-Allow-Origin":origin,"Vary":"Origin"}:{})});
const json=(data,status=200,origin=null,extra={})=>new Response(JSON.stringify(data),{status,headers:{...headersFor(origin),...extra}});
async function rateLimit(request,env){
 const ip=request.headers.get("CF-Connecting-IP")||"unknown";
 if(!env.MAKER_LIMITER) throw new Error("Maker shared rate limiter binding is missing");
 const result=await env.MAKER_LIMITER.limit({key:ip});
 return result.success?null:60;
}
export default {async fetch(request,env){
 const url=new URL(request.url),origin=request.headers.get("Origin");
 if(origin&&!ALLOWED_ORIGINS.has(origin)) return json({error:"Origin not allowed"},403,null);
 if(request.method==="OPTIONS"){
  if(!origin||!ALLOWED_ORIGINS.has(origin)) return new Response(null,{status:403});
  return new Response(null,{headers:{"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"POST, GET, OPTIONS","Access-Control-Allow-Headers":"Content-Type","Access-Control-Max-Age":"86400","Vary":"Origin"}});
 }
 if(request.method==="GET"&&url.pathname==="/") return json({status:"online",name:"The Maker",agents:AGENTS.map(a=>a.id),version:"1.1.1"},200,origin);
 if(request.method!=="POST"||url.pathname!=="/chat") return json({error:"Route not found"},404,origin);
 if(!env.AI||!env.INTERNAL_TOKEN) return json({error:"Maker bindings are incomplete"},503,origin);
 if(request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase()!=="application/json") return json({error:"Content-Type must be application/json"},415,origin);
 let retry; try{retry=await rateLimit(request,env);}catch(error){console.error("Maker rate limiter unavailable");return json({error:"Request protection is temporarily unavailable"},503,origin);}
 if(retry) return json({error:"Rate limit reached. Please wait before trying again."},429,origin,{"Retry-After":String(retry)});
 const maxBodyBytes=24576; const declaredLength=Number(request.headers.get("Content-Length")||0); if(declaredLength>maxBodyBytes) return json({error:"Request too large"},413,origin);
 let raw; try{raw=await request.text();}catch{return json({error:"Could not read request body"},400,origin);}
 if(new TextEncoder().encode(raw).byteLength>maxBodyBytes) return json({error:"Request too large"},413,origin);
 let body; try{body=JSON.parse(raw);}catch{return json({error:"Request body must be valid JSON"},400,origin);}
 if(!body||typeof body!=="object"||Array.isArray(body)||typeof body.message!=="string") return json({error:"message must be a string"},400,origin);
 const message=body.message.trim();
 if(!message||message.length>6000) return json({error:"Message must contain 1–6000 characters"},400,origin);
 if(body.context!==undefined&&typeof body.context!=="string") return json({error:"context must be a string"},400,origin);
 const context=(body.context||"").slice(-3000);
 try{
  const results=await Promise.allSettled(AGENTS.map(async agent=>{
   const response=await fetch(agent.url,{method:"POST",headers:{"Content-Type":"application/json","X-Combinze-Internal":env.INTERNAL_TOKEN},body:JSON.stringify({message:"User request:\n"+message+(context?"\n\nRelevant context:\n"+context:"")}),signal:AbortSignal.timeout(30000)});
   const data=await response.json().catch(()=>({error:"Invalid JSON response"}));
   if(!response.ok) throw new Error(agent.id+" HTTP "+response.status+": "+(data.error||"request failed"));
   if(typeof data.reply!=="string"||!data.reply.trim()) throw new Error(agent.id+": empty reply");
   return {...data,agent:agent.id,name:agent.name};
  }));
  const contributions=results.map((r,i)=>r.status==="fulfilled"?r.value:{agent:AGENTS[i].id,name:AGENTS[i].name,error:String(r.reason?.message||r.reason||"Specialist temporarily unavailable").slice(0,240)});
  const usable=contributions.filter(x=>typeof x.reply==="string");
  if(!usable.length){const diagnostics=contributions.map(x=>x.name+": "+(x.error||"No reply")).join(" | ");return json({error:"All agents failed: "+diagnostics,contributions},502,origin);}
  const synthesis=await env.AI.run("@cf/google/gemma-4-26b-a4b-it",{messages:[
   {role:"system",content:"You are The Maker, chief coordinator of Combinze's four specialist agents. Synthesize their work into one clear, useful answer. Resolve contradictions explicitly, prioritize accuracy and practical usefulness, do not invent evidence, and mention meaningful uncertainty. Do not merely paste the agents' replies. If a specialist failed, explicitly note that not all four agents contributed. Keep the answer focused."},
   {role:"user",content:"User request:\n"+message+"\n\nSpecialist contributions:\n"+usable.map(x=>"["+x.name+"] "+x.reply).join("\n\n")}
  ]});
  const reply=synthesis?.response??synthesis?.choices?.[0]?.message?.content??synthesis?.result?.response??synthesis?.result?.choices?.[0]?.message?.content;
  if(typeof reply!=="string"||!reply.trim()) return json({error:"Maker synthesis returned an empty response",contributions},502,origin);
  return json({name:"The Maker",reply:reply.trim(),contributions,successfulAgents:usable.length,totalAgents:4},200,origin);
 }catch(error){console.error("The Maker failed");return json({error:"The Maker could not complete this request"},502,origin);}
}};
