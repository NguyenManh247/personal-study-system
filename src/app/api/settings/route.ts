import { NextResponse } from "next/server";
import { z } from "zod";
import { guardApiRequest, handleApiError } from "@/lib/api-helpers";
import { getAvailableAiProviders } from "@/lib/ai-grader";
import { getSupabaseAdmin } from "@/lib/supabase";

const updateSettingsSchema = z.object({
  display_name: z.string().trim().min(1).max(80).optional(),
  desired_retention: z.number().min(0.7).max(0.97).optional(),
  max_new_per_day: z.number().int().min(0).max(500).optional(),
  max_reviews_per_day: z.number().int().min(1).max(2000).optional(),
  max_answer_seconds: z.number().int().min(30).max(600).optional(),
  theme: z.enum(["light", "dark"]).optional(),
  ai_provider: z.enum(["gemini", "openai"]).optional(),
  ai_model: z.string().trim().min(1).max(80).optional(),
});

export async function GET() {
  const guard = await guardApiRequest();
  if (guard) return guard;

  try {
    const sb = getSupabaseAdmin();
    let { data, error } = await sb
      .from("user_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      const inserted = await sb
        .from("user_settings")
        .insert({ id: 1 })
        .select("*")
        .single();
      if (inserted.error) throw inserted.error;
      data = inserted.data;
    }

    // Build 14-day review forecast from real FSRS cards
    const now = new Date();
    const { data: cards, error: cardsErr } = await sb
      .from("fsrs_cards")
      .select("due, state, enrolled")
      .eq("enrolled", true)
      .gt("state", 0);
    if (cardsErr) throw cardsErr;

    const forecast: Array<{ date: string; label: string; count: number }> = [];
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    for (let i = 0; i < 14; i++) {
      const d = new Date(todayStart);
      d.setDate(d.getDate() + i);
      const next = new Date(d);
      next.setDate(next.getDate() + 1);
      const count = (cards || []).filter((c) => {
        const due = new Date(c.due);
        if (i === 0) return due < next;
        return due >= d && due < next;
      }).length;
      forecast.push({
        date: d.toISOString().slice(0, 10),
        label: i === 0 ? "Hôm nay" : `${d.getDate()}/${d.getMonth() + 1}`,
        count,
      });
    }

    return NextResponse.json({
      settings: data,
      aiProviders: getAvailableAiProviders(),
      forecast,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: Request) {
  const guard = await guardApiRequest();
  if (guard) return guard;

  try {
    const body = await req.json();
    const parsed = updateSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dữ liệu cài đặt không hợp lệ.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const sb = getSupabaseAdmin();
    // Updating settings NEVER modifies existing saved FSRS card schedules
    const { data, error } = await sb
      .from("user_settings")
      .upsert(
        {
          id: 1,
          ...parsed.data,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "id" }
      )
      .select("*")
      .single();

    if (error) throw error;
    return NextResponse.json({ settings: data });
  } catch (err) {
    return handleApiError(err);
  }
}
