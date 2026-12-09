import { NextResponse } from "next/server";
import { z } from "zod";
import { guardApiRequest, handleApiError } from "@/lib/api-helpers";
import { computeFsrsReview } from "@/lib/fsrs";
import { getSupabaseAdmin } from "@/lib/supabase";
import type { FsrsCardRow, FsrsRatingValue } from "@/types/study";

const submitReviewSchema = z.object({
  cardId: z.string().uuid(),
  rating: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  durationMs: z.number().min(0).optional().default(0),
});

export async function POST(req: Request) {
  const guard = await guardApiRequest();
  if (guard) return guard;

  try {
    const body = await req.json();
    const parsed = submitReviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dữ liệu đánh giá FSRS không hợp lệ." },
        { status: 400 }
      );
    }

    const { cardId, rating, durationMs } = parsed.data;
    const sb = getSupabaseAdmin();

    const [cardRes, settingsRes] = await Promise.all([
      sb.from("fsrs_cards").select("*").eq("id", cardId).maybeSingle(),
      sb.from("user_settings").select("*").eq("id", 1).maybeSingle(),
    ]);

    if (cardRes.error) throw cardRes.error;
    if (!cardRes.data) {
      return NextResponse.json(
        { error: "Không tìm thấy thẻ ôn tập." },
        { status: 404 }
      );
    }

    const card = cardRes.data as FsrsCardRow;
    const settings = settingsRes.data || {
      desired_retention: 0.9,
      max_answer_seconds: 180,
    };

    const cappedDurationMs = Math.min(
      Math.max(0, Math.round(durationMs)),
      (settings.max_answer_seconds || 180) * 1000
    );

    const now = new Date();
    const { nextCard, log } = computeFsrsReview(
      card,
      rating as FsrsRatingValue,
      settings.desired_retention,
      now
    );

    const { data: updatedCard, error: upErr } = await sb
      .from("fsrs_cards")
      .update(nextCard)
      .eq("id", cardId)
      .select("*")
      .single();

    if (upErr) throw upErr;

    const { error: logErr } = await sb.from("review_logs").insert({
      card_id: card.id,
      item_id: card.item_id,
      subject_id: card.subject_id,
      rating: log.rating,
      state: card.state, // state before this review (0=New, 1=Learning, 2=Review, 3=Relearning)
      due: log.due,
      stability: log.stability,
      difficulty: log.difficulty,
      elapsed_days: log.elapsed_days,
      last_elapsed_days: log.last_elapsed_days,
      scheduled_days: log.scheduled_days,
      duration_ms: cappedDurationMs,
      source: "fsrs",
      reviewed_at: now.toISOString(),
    });
    if (logErr) throw logErr;

    return NextResponse.json({
      card: updatedCard,
      nextDue: updatedCard.due,
      scheduledDays: updatedCard.scheduled_days,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
