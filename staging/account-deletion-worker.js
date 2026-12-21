// Isolated Combinze account-deletion staging Worker.
// Exposes only /health and /account/delete; it has no chat, admin, or production routes.
const ALLOWED_ORIGIN="https://aniable77.github.io";
const STAGING_SUPABASE_URL="https://dkpxnlfzmpbszodjfljl.supabase.co";
const cors=origin=>origin===ALLOWED_ORIGIN?{"Access-Control-Allow-Origin":origin,"Vary":"Origin"}:{};
const json=(data,status=200,origin=null)=>new Response(JSON.stringify(data),{
  status,
  headers:{"Content-Type":"application/json","Cache-Control":"no-store",...cors(origin)}
});

function accountDeletionAuthTime(token){
  try{
    const payloadPart=token.split(".")[1];
    if(!payloadPart)return null;
    const normalized=payloadPart.replace(/-/g,"+").replace(/_/g,"/");
    const padded=normalized+"=".repeat((4-normalized.length%4)%4);
    const binary=atob(padded);
    const bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));
    const claims=JSON.parse(new TextDecoder().decode(bytes));
    const value=Number(claims.auth_time);
    return Number.isFinite(value)?value:null;
  }catch{return null;}
}
async function accountDeletionUserKey(userId){
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode("combinze-account-deletion:"+userId));
  return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
}
async function handleAccountDeletion(request,env,origin){
  if(origin!=="https://aniable77.github.io")return json({error:"Origin not allowed"},403,origin);
  if(!env.USAGE_DB||typeof env.USAGE_DB.batch!=="function")return json({error:"Account deletion is temporarily unavailable."},503,origin);
  let supabaseUrl="";
  try{
    const configuredUrl=new URL(typeof env.SUPABASE_URL==="string"?env.SUPABASE_URL:"");
    if(configuredUrl.protocol==="https:"&&configuredUrl.hostname.toLowerCase().endsWith(".supabase.co")&&!configuredUrl.username&&!configuredUrl.password&&configuredUrl.pathname==="/"&&!configuredUrl.search&&!configuredUrl.hash)supabaseUrl=configuredUrl.origin;
  }catch{}
  const publishableKey=typeof env.SUPABASE_PUBLISHABLE_KEY==="string"?env.SUPABASE_PUBLISHABLE_KEY:"";
  if(!supabaseUrl||supabaseUrl.toLowerCase()==="https://xijmhboevhtjqlirdsoc.supabase.co"||!publishableKey)return json({error:"Account deletion is not configured for an isolated non-production Supabase project."},503,origin);
  const serviceKey=env.SUPABASE_SERVICE_ROLE_KEY;
  if(typeof serviceKey!=="string"||serviceKey.length<20)return json({error:"Account deletion is not configured yet."},503,origin);
  let body;
  try{body=await request.json();}catch{return json({error:"Request body must be valid JSON."},400,origin);}
  if(!body||typeof body!=="object"||Array.isArray(body)||body.confirmation!=="DELETE MY ACCOUNT")return json({error:"Type the exact confirmation phrase to continue."},400,origin);
  const authorization=request.headers.get("Authorization")||"";
  const bearer=authorization.match(/^Bearer\s+([^\s]+)$/);
  if(!bearer)return json({error:"Sign in to delete your account."},401,origin);
  const token=bearer[1];
  let user;
  try{
    const verified=await fetch(supabaseUrl+"/auth/v1/user",{headers:{apikey:publishableKey,Authorization:"Bearer "+token}});
    if(!verified.ok)return json({error:"Your sign-in session could not be verified."},401,origin);
    user=await verified.json();
    if(!user||typeof user.id!=="string"||!user.id)return json({error:"Your sign-in session could not be verified."},401,origin);
  }catch(e){console.error("Account deletion auth verification failed",e);return json({error:"Account deletion is temporarily unavailable."},503,origin);}
  const authTime=accountDeletionAuthTime(token);
  const now=Math.floor(Date.now()/1000);
  if(authTime===null||authTime>now+30||now-authTime>300)return json({error:"For security, sign out and sign in again before deleting your account."},428,origin);
  // Staging-only strict per-user limiter. The key is a purpose-prefixed SHA-256
  // digest; D1 serializes the UPSERT so concurrent attempts share one counter.
  try{
    const rateKey=await accountDeletionUserKey(user.id);
    const rateNow=Math.floor(Date.now()/1000);
    await env.USAGE_DB.prepare("DELETE FROM account_deletion_rate_limits WHERE window_started_at < ?")
      .bind(rateNow-86400).run();
    const rateRow=await env.USAGE_DB.prepare(
      "INSERT INTO account_deletion_rate_limits (user_key,window_started_at,attempts) VALUES (?,?,1) " +
      "ON CONFLICT(user_key) DO UPDATE SET " +
      "window_started_at=CASE WHEN excluded.window_started_at-account_deletion_rate_limits.window_started_at>=60 THEN excluded.window_started_at ELSE account_deletion_rate_limits.window_started_at END, " +
      "attempts=CASE WHEN excluded.window_started_at-account_deletion_rate_limits.window_started_at>=60 THEN 1 ELSE account_deletion_rate_limits.attempts+1 END " +
      "RETURNING attempts"
    ).bind(rateKey,rateNow).first();
    if(!rateRow||Number(rateRow.attempts)>5)return json({error:"Please wait before trying account deletion again."},429,origin);
  }catch(e){
    console.error("Account deletion D1 rate limit unavailable",e);
    return json({error:"Account deletion protection is temporarily unavailable."},503,origin);
  }
  try{
    const membership=await fetch(supabaseUrl+"/rest/v1/admin_members?user_id=eq."+encodeURIComponent(user.id)+"&select=user_id",{headers:{apikey:publishableKey,Authorization:"Bearer "+token}});
    if(!membership.ok)return json({error:"Administrator status could not be verified. No account data was deleted."},503,origin);
    const adminRows=await membership.json();
    if(!Array.isArray(adminRows))return json({error:"Administrator status could not be verified. No account data was deleted."},503,origin);
    if(adminRows.length)return json({error:"Transfer administrator access before deleting this account."},409,origin);
  }catch(e){console.error("Account deletion administrator check failed",e);return json({error:"Administrator status could not be verified. No account data was deleted."},503,origin);}
  let userKey,operationId;
  try{
    userKey=await accountDeletionUserKey(user.id);
    operationId=crypto.randomUUID();
    const claimed=await env.USAGE_DB.prepare("INSERT INTO account_deletion_operations (user_key,operation_id,status,created_at,updated_at) VALUES (?,?,'started',?,?) ON CONFLICT(user_key) DO NOTHING RETURNING operation_id")
      .bind(userKey,operationId,now,now).first();
    if(!claimed){
      const existing=await env.USAGE_DB.prepare("SELECT operation_id FROM account_deletion_operations WHERE user_key=?").bind(userKey).first();
      return json({error:"An account deletion attempt is already recorded or requires support. Contact Combinze support before retrying.",reference:existing?.operation_id||null},409,origin);
    }
  }catch(e){
    console.error("Account deletion operation lock unavailable",e);
    return json({error:"Account deletion is not ready. Its operation record could not be created."},503,origin);
  }
  let cleanupResults;
  try{
    cleanupResults=await env.USAGE_DB.batch([
      env.USAGE_DB.prepare("DELETE FROM account_daily_messages WHERE account_key = ?").bind("user:"+user.id),
      env.USAGE_DB.prepare("DELETE FROM feedback_submissions WHERE user_id = ?").bind(user.id),
      env.USAGE_DB.prepare("UPDATE account_deletion_operations SET status='auth_delete_pending',updated_at=? WHERE user_key=? AND operation_id=? AND status='started' RETURNING operation_id").bind(Math.floor(Date.now()/1000),userKey,operationId)
    ]);
    if(!Array.isArray(cleanupResults)||cleanupResults.length!==3||
       cleanupResults.some(result=>result?.success!==true)||
       cleanupResults[2]?.meta?.changes!==1){
      console.error("Account deletion D1 cleanup or operation transition could not be confirmed");
      try{
        await env.USAGE_DB.prepare("UPDATE account_deletion_operations SET status='needs_reconciliation',updated_at=? WHERE user_key=? AND operation_id=? AND status IN ('started','auth_delete_pending')")
          .bind(Math.floor(Date.now()/1000),userKey,operationId).run();
      }catch(reconcileError){console.error("Account deletion operation state could not be reconciled",reconcileError);}
      return json({error:"Account deletion could not confirm its cleanup state. Contact Combinze support before retrying.",reference:operationId},503,origin);
    }
  }catch(e){
    console.error("Account deletion D1 cleanup failed",e);
    let lockReleased=false;
    try{
      const released=await env.USAGE_DB.prepare("DELETE FROM account_deletion_operations WHERE user_key=? AND operation_id=? AND status='started'")
        .bind(userKey,operationId).run();
      lockReleased=released?.success===true&&released?.meta?.changes===1;
      if(!lockReleased)console.error("Account deletion pre-Auth lock release could not be confirmed; operator reconciliation is required");
    }catch(releaseError){console.error("Account deletion pre-Auth lock release failed; operator reconciliation is required",releaseError);}
    return json({
      error:lockReleased
        ?"Account deletion could not continue. Your sign-in account was not deleted; please try again later."
        :"Account deletion could not continue. Your sign-in account was not deleted. Contact Combinze support before retrying.",
      ...(!lockReleased?{reference:operationId}:{})
    },503,origin);
  }
  let deleted;
  try{
    deleted=await fetch(supabaseUrl+"/auth/v1/admin/users/"+encodeURIComponent(user.id),{method:"DELETE",headers:{apikey:serviceKey,Authorization:"Bearer "+serviceKey}});
  }catch(e){
    console.error("Account deletion Auth request outcome is uncertain",e);
    try{
      await env.USAGE_DB.prepare("UPDATE account_deletion_operations SET status='needs_reconciliation',updated_at=? WHERE user_key=? AND operation_id=? AND status='auth_delete_pending'")
        .bind(Math.floor(Date.now()/1000),userKey,operationId).run();
    }catch(reconcileError){console.error("Account deletion uncertain outcome could not be recorded",reconcileError);}
    return json({error:"Account deletion outcome could not be confirmed. Contact Combinze support before retrying.",reference:operationId},503,origin);
  }
  // Supabase documents HTTP 200 for a completed deletion. A 202 Accepted or any other
  // unrecognized status is not proof that the Auth user has been deleted.
  if(deleted.status!==200&&deleted.status!==404){
    try{
      await env.USAGE_DB.prepare("UPDATE account_deletion_operations SET status='needs_reconciliation',updated_at=? WHERE user_key=? AND operation_id=? AND status='auth_delete_pending'")
        .bind(Math.floor(Date.now()/1000),userKey,operationId).run();
    }catch(reconcileError){console.error("Account deletion failed outcome could not be recorded",reconcileError);}
    return json({error:"Account deletion did not complete. Contact Combinze support before retrying.",reference:operationId},503,origin);
  }
  let completionRecorded=false;
  try{
    const completed=await env.USAGE_DB.prepare("UPDATE account_deletion_operations SET status='complete',updated_at=? WHERE user_key=? AND operation_id=? AND status='auth_delete_pending'")
      .bind(Math.floor(Date.now()/1000),userKey,operationId).run();
    completionRecorded=completed?.meta?.changes===1;
    if(!completionRecorded)console.error("Account deletion completed but its operation record still needs reconciliation");
  }catch(e){console.error("Account deletion succeeded but operation completion could not be recorded",e);}
  return json(completionRecorded
    ?{success:true,deleted:true}
    :{success:true,deleted:true,reconciliationRequired:true,reference:operationId},200,origin);
}

export default {
  async fetch(request,env){
    const url=new URL(request.url);
    const origin=request.headers.get("Origin");
    if(origin&&origin!==ALLOWED_ORIGIN)return json({error:"Origin not allowed"},403,origin);
    if(request.method==="OPTIONS"){
      if(origin!==ALLOWED_ORIGIN)return new Response(null,{status:403});
      return new Response(null,{headers:{
        "Access-Control-Allow-Origin":origin,
        "Access-Control-Allow-Methods":"POST, GET, OPTIONS",
        "Access-Control-Allow-Headers":"Content-Type, Authorization",
        "Access-Control-Max-Age":"86400",
        "Vary":"Origin"
      }});
    }
    if(request.method==="GET"&&url.pathname==="/health"){
      let databaseConfigured=false;
      try{
        if(env.USAGE_DB&&typeof env.USAGE_DB.prepare==="function"){
          await env.USAGE_DB.prepare("SELECT 1 AS ok FROM account_deletion_operations LIMIT 1").first();
          await env.USAGE_DB.prepare("SELECT 1 AS ok FROM account_deletion_rate_limits LIMIT 1").first();
          databaseConfigured=true;
        }
      }catch{}
      const supabaseConfigured=env.SUPABASE_URL===STAGING_SUPABASE_URL&&
        typeof env.SUPABASE_PUBLISHABLE_KEY==="string"&&env.SUPABASE_PUBLISHABLE_KEY.length>10;
      const serviceRoleConfigured=typeof env.SUPABASE_SERVICE_ROLE_KEY==="string"&&env.SUPABASE_SERVICE_ROLE_KEY.length>=20;
      return json({
        status:"staging-only",
        deletionEnabled:supabaseConfigured&&serviceRoleConfigured&&databaseConfigured,
        supabaseConfigured,
        serviceRoleConfigured,
        databaseConfigured,
        rateLimitConfigured:databaseConfigured,
        productionSupabaseBlocked:true
      },200,origin);
    }
    if(url.pathname!=="/account/delete")return json({error:"Not found"},404,origin);
    if(request.method!=="POST")return json({error:"Method not allowed"},405,origin);
    if(!/^application\\/json(?:\\s*;|$)/i.test(request.headers.get("Content-Type")||"")){
      return json({error:"Content-Type must be application/json"},415,origin);
    }
    if(Number(request.headers.get("Content-Length")||0)>1024)return json({error:"Request body is too large"},413,origin);
    try{
      const reader=request.body?.getReader();
      if(!reader)return json({error:"Request body is required"},400,origin);
      const chunks=[];
      let total=0;
      while(true){
        const part=await reader.read();
        if(part.done)break;
        total+=part.value.byteLength;
        if(total>1024){await reader.cancel();return json({error:"Request body is too large"},413,origin);}
        chunks.push(part.value);
      }
      const bytes=new Uint8Array(total);
      let offset=0;
      for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
      request=new Request(request.url,{method:request.method,headers:request.headers,body:bytes});
    }catch(e){
      console.error("Staging account-deletion request body read failed",e);
      return json({error:"Could not read request body"},400,origin);
    }
    return await handleAccountDeletion(request,env,origin);
  }
};
