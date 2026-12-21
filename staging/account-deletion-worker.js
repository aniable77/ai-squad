// Isolated Combinze account-deletion staging Worker.
// Exposes a staging-only acceptance page, /health, and /account/delete; no chat or admin routes.
const ALLOWED_ORIGIN="https://aniable77.github.io";
const STAGING_SUPABASE_URL="https://dkpxnlfzmpbszodjfljl.supabase.co";
const STAGING_WORKER_ORIGIN="https://combinze-account-deletion-staging.reedyjhaddon.workers.dev";
const STAGING_ACCEPTANCE_HTML = "<!doctype html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<meta name=\"color-scheme\" content=\"light dark\">\n<title>Combinze staging acceptance</title>\n<style>\n:root{font-family:ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,\"Segoe UI\",sans-serif;color-scheme:dark}\n*{box-sizing:border-box}\nbody{margin:0;min-height:100vh;background:#0b1020;color:#edf1ff;display:grid;place-items:center;padding:24px}\nmain{width:min(100%,560px);background:#141b2e;border:1px solid #33415f;border-radius:18px;padding:28px;box-shadow:0 18px 60px #0005}\n.pill{display:inline-block;padding:6px 10px;border:1px solid #3a8f78;border-radius:999px;color:#8ce3c2;font-size:12px;font-weight:800;letter-spacing:.08em}\nh1{font-size:26px;line-height:1.2;margin:16px 0 8px}\np{color:#b8c3dc;line-height:1.55}\n.warning{margin:18px 0;padding:14px;border:1px solid #a75d4d;border-radius:12px;background:#3a211f;color:#ffe0d5}\nlabel{display:block;font-weight:650;margin:14px 0 6px}\ninput{width:100%;padding:12px 13px;border-radius:10px;border:1px solid #465577;background:#0c1325;color:#fff;font:inherit}\nbutton{margin-top:16px;padding:12px 16px;border:0;border-radius:10px;font:inherit;font-weight:750;cursor:pointer;background:#9de5cc;color:#10231e}\nbutton:disabled{opacity:.45;cursor:not-allowed}\n.secondary{background:#303d58;color:#e8edff;margin-left:8px}\n.oauth-button{margin-left:0;width:100%}\n.panel{margin-top:22px;padding-top:18px;border-top:1px solid #33415f}\n.status{margin-top:18px;min-height:24px;color:#c4d2ed;overflow-wrap:anywhere}\n.small{font-size:13px;color:#9eacc9}\n[hidden]{display:none!important}\n@media(max-width:480px){main{padding:20px}h1{font-size:23px}.secondary{margin-left:0}}\n</style>\n</head>\n<body>\n<main>\n  <span class=\"pill\">STAGING ONLY</span>\n  <h1>Disposable account acceptance</h1>\n  <p>This page signs in directly to the isolated Combinze staging Supabase project, then calls this staging Worker. Your access token stays in this page's memory and is never saved to local storage.</p>\n  <div class=\"warning\"><strong>Important:</strong> Use only a disposable, non-admin account created in <strong>combinze-staging</strong>. Never enter your production Combinze login or a personal account. Deletion permanently removes the staging test account.</div>\n  <form id=\"sign-in-form\">\n    <label for=\"email\">Disposable staging account email</label>\n    <input id=\"email\" type=\"email\" autocomplete=\"username\" required>\n    <label for=\"password\">Disposable staging account password</label>\n    <input id=\"password\" type=\"password\" autocomplete=\"current-password\" required>\n    <button id=\"sign-in\" type=\"submit\">Sign in to staging</button>\n  </form>\n  <button id=\"google-sign-in\" class=\"secondary oauth-button\" type=\"button\">Sign in with Google (staging)</button>\n  <p class=\"small\">Use only a dedicated disposable Google identity for staging. The staging Supabase Google provider and this page's callback URL must be enabled by the project owner.</p>\n  <section id=\"delete-panel\" class=\"panel\" hidden>\n    <p id=\"signed-in-as\"></p>\n    <label for=\"confirmation\">Type exactly: DELETE MY ACCOUNT</label>\n    <input id=\"confirmation\" type=\"text\" autocomplete=\"off\" spellcheck=\"false\">\n    <button id=\"delete-account\" type=\"button\" disabled>Delete disposable staging account</button>\n    <button id=\"clear-session\" class=\"secondary\" type=\"button\">Clear local sign-in</button>\n  </section>\n  <p id=\"status\" class=\"status\" role=\"status\" aria-live=\"polite\"></p>\n  <p class=\"small\">This tool does not use the production Supabase project. It does not expose the server-side service-role secret.</p>\n</main>\n<script>\nconst STAGING_SUPABASE_URL=__STAGING_SUPABASE_URL__;\nconst STAGING_PUBLISHABLE_KEY=__STAGING_PUBLISHABLE_KEY__;\nlet accessToken=null;\nconst form=document.getElementById(\"sign-in-form\");\nconst emailInput=document.getElementById(\"email\");\nconst passwordInput=document.getElementById(\"password\");\nconst deletePanel=document.getElementById(\"delete-panel\");\nconst signedInAs=document.getElementById(\"signed-in-as\");\nconst confirmationInput=document.getElementById(\"confirmation\");\nconst deleteButton=document.getElementById(\"delete-account\");\nconst statusText=document.getElementById(\"status\");\nconst signInButton=document.getElementById(\"sign-in\");\nconst googleSignInButton=document.getElementById(\"google-sign-in\");\nconst STAGING_OAUTH_PKCE_KEY=\"combinze_staging_google_pkce_verifier\";\nconst STAGING_OAUTH_STATE_KEY=\"combinze_staging_google_oauth_state\";\nfunction setStatus(message){statusText.textContent=message;}\nfunction activateSession(token,email){\n  accessToken=token;\n  signedInAs.textContent=\"Signed into staging as \"+String(email||\"Google staging account\");\n  deletePanel.hidden=false;\n  deleteButton.disabled=false;\n  confirmationInput.value=\"\";\n}\nfunction clearLocalSession(){\n  accessToken=null;\n  try{sessionStorage.removeItem(STAGING_OAUTH_PKCE_KEY);sessionStorage.removeItem(STAGING_OAUTH_STATE_KEY);}catch{}\n  deleteButton.disabled=true;\n  confirmationInput.value=\"\";\n  deletePanel.hidden=true;\n  form.reset();\n}\nform.addEventListener(\"submit\",async event=>{\n  event.preventDefault();\n  const email=emailInput.value.trim();\n  const password=passwordInput.value;\n  accessToken=null;\n  deleteButton.disabled=true;\n  confirmationInput.value=\"\";\n  deletePanel.hidden=true;\n  signInButton.disabled=true;\n  setStatus(\"Checking the disposable staging sign-in…\");\n  try{\n    const response=await fetch(STAGING_SUPABASE_URL+\"/auth/v1/token?grant_type=password\",{\n      method:\"POST\",\n      headers:{\"apikey\":STAGING_PUBLISHABLE_KEY,\"Content-Type\":\"application/json\"},\n      body:JSON.stringify({email,password})\n    });\n    const result=await response.json().catch(()=>({}));\n    if(!response.ok||typeof result.access_token!==\"string\"){\n      setStatus(\"Staging sign-in failed. Check the disposable account and try again.\");\n      return;\n    }\n    activateSession(result.access_token,result.user?.email||email);\n    setStatus(\"Staging password sign-in verified. Enter the exact phrase to run the deletion test.\");\n  }catch{\n    setStatus(\"Could not reach staging Supabase. No deletion request was sent.\");\n  }finally{\n    passwordInput.value=\"\";\n    signInButton.disabled=false;\n  }\n});\nfunction bytesToBase64Url(bytes){\n  let binary=\"\";\n  for(const byte of bytes)binary+=String.fromCharCode(byte);\n  return btoa(binary).replace(/\\+/g,\"-\").replace(/\\//g,\"_\").replace(/=+$/g,\"\");\n}\ngoogleSignInButton.addEventListener(\"click\",async()=>{\n  googleSignInButton.disabled=true;\n  setStatus(\"Preparing a secure Google staging sign-in…\");\n  try{\n    const random=crypto.getRandomValues(new Uint8Array(32));\n    const verifier=Array.from(random,byte=>byte.toString(16).padStart(2,\"0\")).join(\"\");\n    const state=bytesToBase64Url(crypto.getRandomValues(new Uint8Array(24)));\n    const digest=await crypto.subtle.digest(\"SHA-256\",new TextEncoder().encode(verifier));\n    const challenge=bytesToBase64Url(new Uint8Array(digest));\n    sessionStorage.setItem(STAGING_OAUTH_PKCE_KEY,verifier);\n    sessionStorage.setItem(STAGING_OAUTH_STATE_KEY,state);\n    const authorize=new URL(STAGING_SUPABASE_URL+\"/auth/v1/authorize\");\n    authorize.searchParams.set(\"provider\",\"google\");\n    authorize.searchParams.set(\"redirect_to\",location.origin+location.pathname);\n    authorize.searchParams.set(\"code_challenge\",challenge);\n    authorize.searchParams.set(\"code_challenge_method\",\"s256\");\n    authorize.searchParams.set(\"state\",state);\n    location.assign(authorize.toString());\n  }catch{\n    try{sessionStorage.removeItem(STAGING_OAUTH_PKCE_KEY);sessionStorage.removeItem(STAGING_OAUTH_STATE_KEY);}catch{}\n    googleSignInButton.disabled=false;\n    setStatus(\"Could not start Google staging sign-in. Check browser privacy settings and try again.\");\n  }\n});\nasync function completeGoogleOAuthCallback(){\n  const callback=new URL(location.href);\n  const code=callback.searchParams.get(\"code\");\n  const oauthError=callback.searchParams.get(\"error_description\")||callback.searchParams.get(\"error\");\n  const returnedState=callback.searchParams.get(\"state\");\n  if(!code&&!oauthError&&!returnedState)return;\n  history.replaceState(null,\"\",location.pathname);\n  let verifier=null,expectedState=null;\n  try{\n    verifier=sessionStorage.getItem(STAGING_OAUTH_PKCE_KEY);\n    expectedState=sessionStorage.getItem(STAGING_OAUTH_STATE_KEY);\n    sessionStorage.removeItem(STAGING_OAUTH_PKCE_KEY);\n    sessionStorage.removeItem(STAGING_OAUTH_STATE_KEY);\n  }catch{}\n  if(!expectedState||!returnedState||returnedState!==expectedState){\n    setStatus(\"Google sign-in could not be verified. Start staging sign-in again.\");\n    return;\n  }\n  if(oauthError){\n    setStatus(\"Google staging sign-in was not completed. Check the staging provider configuration and try again.\");\n    return;\n  }\n  if(!verifier){setStatus(\"Google sign-in callback is missing its temporary PKCE verifier. Start sign-in again.\");return;}\n  googleSignInButton.disabled=true;\n  setStatus(\"Completing Google staging sign-in…\");\n  try{\n    const response=await fetch(STAGING_SUPABASE_URL+\"/auth/v1/token?grant_type=pkce\",{\n      method:\"POST\",\n      headers:{\"apikey\":STAGING_PUBLISHABLE_KEY,\"Content-Type\":\"application/json\"},\n      body:JSON.stringify({auth_code:code,code_verifier:verifier})\n    });\n    const result=await response.json().catch(()=>({}));\n    if(!response.ok||typeof result.access_token!==\"string\"){\n      setStatus(\"Google staging sign-in could not be exchanged. Check the staging redirect allowlist and provider settings.\");\n      return;\n    }\n    activateSession(result.access_token,result.user?.email||\"Google staging account\");\n    setStatus(\"Google OAuth staging session verified. Enter the exact phrase to run the deletion test.\");\n  }catch{\n    setStatus(\"Could not complete the Google staging sign-in exchange. No deletion request was sent.\");\n  }finally{googleSignInButton.disabled=false;}\n}\nvoid completeGoogleOAuthCallback();\ndeleteButton.addEventListener(\"click\",async()=>{\n  if(!accessToken){setStatus(\"Sign in to the disposable staging account first.\");return;}\n  if(confirmationInput.value!==\"DELETE MY ACCOUNT\"){setStatus(\"The confirmation phrase does not match.\");return;}\n  deleteButton.disabled=true;\n  setStatus(\"Submitting the staging-only deletion request…\");\n  try{\n    const response=await fetch(\"/account/delete\",{\n      method:\"POST\",\n      headers:{\"Content-Type\":\"application/json\",\"Authorization\":\"Bearer \"+accessToken},\n      body:JSON.stringify({confirmation:confirmationInput.value})\n    });\n    const result=await response.json().catch(()=>({}));\n    if(response.ok&&result.success===true&&result.deleted===true){\n      accessToken=null;\n      confirmationInput.value=\"\";\n      deleteButton.disabled=true;\n      setStatus(result.reconciliationRequired===true\n        ?\"Staging Auth deletion was confirmed. Operator reconciliation is still required. Reference: \"+String(result.reference||\"unavailable\")\n        :\"Staging disposable account deletion was confirmed.\");\n      return;\n    }\n    if(result.reference){\n      accessToken=null;\n      setStatus(String(result.error||\"Deletion needs operator reconciliation.\")+\" Reference: \"+String(result.reference));\n      return;\n    }\n    if(response.status===401||response.status===428)accessToken=null;\n    deleteButton.disabled=!accessToken;\n    setStatus(String(result.error||\"Staging deletion did not complete. Do not retry if a support reference was shown.\"));\n  }catch{\n    accessToken=null;\n    setStatus(\"The deletion request outcome is unknown. Do not retry automatically; contact the staging operator.\");\n  }\n});\ndocument.getElementById(\"clear-session\").addEventListener(\"click\",()=>{\n  clearLocalSession();\n  setStatus(\"The in-memory staging sign-in was cleared.\");\n});\nwindow.addEventListener(\"pagehide\",()=>{accessToken=null;});\n</script>\n</body>\n</html>";

const isAllowedOrigin=origin=>origin===ALLOWED_ORIGIN||origin===STAGING_WORKER_ORIGIN;
const cors=origin=>isAllowedOrigin(origin)?{"Access-Control-Allow-Origin":origin,"Vary":"Origin"}:{};
const json=(data,status=200,origin=null)=>new Response(JSON.stringify(data),{
  status,
  headers:{"Content-Type":"application/json","Cache-Control":"no-store",...cors(origin)}
});

const RECENT_AUTH_METHODS=new Set(["password","oauth","otp","totp","sso/saml","magiclink"]);
function accountDeletionAuthTime(token,verifiedUserId){
  try{
    const payloadPart=token.split(".")[1];
    if(!payloadPart)return null;
    const normalized=payloadPart.replace(/-/g,"+").replace(/_/g,"/");
    const padded=normalized+"=".repeat((4-normalized.length%4)%4);
    const binary=atob(padded);
    const bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));
    const claims=JSON.parse(new TextDecoder().decode(bytes));
    // Supabase sessions are uniquely identified by session_id. Bind the
    // freshness claim to the exact user already verified by /auth/v1/user.
    if(!claims||claims.sub!==verifiedUserId||typeof claims.session_id!=="string"||!claims.session_id)return null;
    const timestamps=[];
    const authTime=claims.auth_time;
    if(typeof authTime==="number"&&Number.isSafeInteger(authTime)&&authTime>0)timestamps.push(authTime);
    // Standard Supabase access tokens may omit auth_time. The signed AMR
    // timestamps are attached to this session, unlike users.last_sign_in_at,
    // which is account-wide and could be refreshed by a different device.
    if(Array.isArray(claims.amr)){
      for(const entry of claims.amr){
        if(!entry||typeof entry.method!=="string")continue;
        // Only documented interactive authentication methods count as fresh.
        // Exclude recovery, signup, invitation, and session-maintenance events.
        if(!RECENT_AUTH_METHODS.has(entry.method))continue;
        const timestamp=entry.timestamp;
        if(typeof timestamp==="number"&&Number.isSafeInteger(timestamp)&&timestamp>0)timestamps.push(timestamp);
      }
    }
    return timestamps.length?Math.max(...timestamps):null;
  }catch{return null;}
}
async function accountDeletionUserKey(userId){
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode("combinze-account-deletion:"+userId));
  return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
}
async function handleAccountDeletion(request,env,origin){
  if(!isAllowedOrigin(origin))return json({error:"Origin not allowed"},403,origin);
  if(!env.USAGE_DB||typeof env.USAGE_DB.batch!=="function")return json({error:"Account deletion is temporarily unavailable."},503,origin);
  let supabaseUrl="";
  try{
    const configuredUrl=new URL(typeof env.SUPABASE_URL==="string"?env.SUPABASE_URL:"");
    if(configuredUrl.protocol==="https:"&&configuredUrl.origin===STAGING_SUPABASE_URL&&!configuredUrl.username&&!configuredUrl.password&&configuredUrl.pathname==="/"&&!configuredUrl.search&&!configuredUrl.hash)supabaseUrl=configuredUrl.origin;
  }catch{}
  const publishableKey=typeof env.SUPABASE_PUBLISHABLE_KEY==="string"?env.SUPABASE_PUBLISHABLE_KEY:"";
  if(!supabaseUrl||supabaseUrl!==STAGING_SUPABASE_URL||!publishableKey)return json({error:"Account deletion is not configured for an isolated non-production Supabase project."},503,origin);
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
  // Use only signed, session-bound authentication timestamps. The user's
  // last_sign_in_at field is account-wide and is not evidence that this
  // particular session was recently reauthenticated.
  const authTime=accountDeletionAuthTime(token,user.id);
  const now=Math.floor(Date.now()/1000);
  if(authTime===null||!Number.isFinite(authTime)||authTime>now+30||now-authTime>300)return json({error:"For security, sign out and sign in again before deleting your account."},428,origin);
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
    if(origin&&!isAllowedOrigin(origin))return json({error:"Origin not allowed"},403,origin);
    if(request.method==="OPTIONS"){
      if(!isAllowedOrigin(origin))return new Response(null,{status:403});
      return new Response(null,{headers:{
        "Access-Control-Allow-Origin":origin,
        "Access-Control-Allow-Methods":"POST, GET, OPTIONS",
        "Access-Control-Allow-Headers":"Content-Type, Authorization",
        "Access-Control-Max-Age":"86400",
        "Vary":"Origin"
      }});
    }
    if(request.method==="GET"&&url.pathname==="/__acceptance"){
      if(env.SUPABASE_URL!==STAGING_SUPABASE_URL||typeof env.SUPABASE_PUBLISHABLE_KEY!=="string"||env.SUPABASE_PUBLISHABLE_KEY.length<10){
        return new Response("Staging acceptance page is not configured.",{status:503,headers:{"Cache-Control":"no-store"}});
      }
      const safeJson=value=>JSON.stringify(value).replace(/</g,"\\u003c");
      const html=STAGING_ACCEPTANCE_HTML
        .replace("__STAGING_SUPABASE_URL__",safeJson(STAGING_SUPABASE_URL))
        .replace("__STAGING_PUBLISHABLE_KEY__",safeJson(env.SUPABASE_PUBLISHABLE_KEY));
      return new Response(html,{headers:{
        "Content-Type":"text/html; charset=utf-8",
        "Cache-Control":"no-store",
        "X-Content-Type-Options":"nosniff",
        "Referrer-Policy":"no-referrer",
        "Content-Security-Policy":"default-src 'none'; connect-src 'self' "+STAGING_SUPABASE_URL+"; script-src 'unsafe-inline'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
        ...cors(origin)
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
    if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get("Content-Type")||"")){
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
