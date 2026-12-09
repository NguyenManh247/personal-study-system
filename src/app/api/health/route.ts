import { NextResponse } from "next/server";
import { isAuthEnabled, isAuthenticatedRequest } from "@/lib/auth";
import { getAvailableAiProviders } from "@/lib/ai-grader";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";

export async function GET() {
  const configured = isSupabaseConfigured();
  const authEnabled = isAuthEnabled();
  const authenticated = await isAuthenticatedRequest();
  const aiProviders = getAvailableAiProviders();

  if (!configured) {
    return NextResponse.json({
      ok: false,
      configured: false,
      schemaReady: false,
      authEnabled,
      authenticated,
      aiProviders,
    });
  }

  try {
    const sb = getSupabaseAdmin();
    const { error } = await sb.from("user_settings").select("id").limit(1);
    if (error) {
      return NextResponse.json({
        ok: false,
        configured: true,
        schemaReady: false,
        schemaError: error.message,
        authEnabled,
        authenticated,
        aiProviders,
      });
    }

    return NextResponse.json({
      ok: true,
      configured: true,
      schemaReady: true,
      authEnabled,
      authenticated,
      aiProviders,
    });
  } catch (err) {
    return NextResponse.json({
      ok: false,
      configured: true,
      schemaReady: false,
      schemaError: err instanceof Error ? err.message : "Database error",
      authEnabled,
      authenticated,
      aiProviders,
    });
  }
}
