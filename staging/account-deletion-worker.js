// Combinze account-deletion staging Worker.
// Deliberately fail-closed until the project owner configures the service-role
// secret through the Cloudflare dashboard and the final staging handler is reviewed.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/health" && request.method === "GET") {
      return Response.json({
        status: "staging-only",
        deletionEnabled: false,
        supabaseConfigured: Boolean(env.SUPABASE_URL && env.SUPABASE_PUBLISHABLE_KEY),
        databaseConfigured: Boolean(env.USAGE_DB)
      }, { headers: { "Cache-Control": "no-store" } });
    }
    if (url.pathname === "/account/delete") {
      return Response.json({
        error: "Staging account deletion is not configured yet. No account data was changed."
      }, { status: 503, headers: { "Cache-Control": "no-store" } });
    }
    return Response.json({ error: "Not found" }, { status: 404 });
  }
};
