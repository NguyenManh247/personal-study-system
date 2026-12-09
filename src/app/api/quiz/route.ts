import { NextResponse } from "next/server";
import { z } from "zod";
import { guardApiRequest, handleApiError } from "@/lib/api-helpers";
import { computeFsrsReview } from "@/lib/fsrs";
import { getSupabaseAdmin } from "@/lib/supabase";
import type { FsrsCardRow } from "@/types/study";

export async function GET(req: Request) {
  const guard = await guardApiRequest();
  if (guard) return guard;

  try {
    const { searchParams } = new URL(req.url);
    const subjectId = searchParams.get("subjectId");
    const chapterId = searchParams.get("chapterId");
    const mode = searchParams.get("mode") || "all"; // all | chapter | unseen | wrong | random | custom_exam
    const limit = Math.min(200, Math.max(1, Number(searchParams.get("limit") || 100)));

    if (!subjectId) {
      return NextResponse.json(
        { error: "Thiếu mã môn học (subjectId)." },
        { status: 400 }
      );
    }

    const sb = getSupabaseAdmin();
    let query = sb
      .from("study_items")
      .select("*, chapter:chapters(id, name)")
      .eq("subject_id", subjectId)
      .eq("item_type", "multiple_choice");

    if (mode === "chapter" && chapterId && chapterId !== "all") {
      query = query.eq("chapter_id", chapterId);
    } else if (mode === "unseen") {
      query = query.eq("mcq_attempts", 0);
    } else if (mode === "wrong") {
      query = query.gt("mcq_wrong", 0);
    }

    const { data, error } = await query;
    if (error) throw error;

    let questions = data || [];
    if (mode === "random" || mode === "custom_exam") {
      // Fisher-Yates shuffle
      for (let i = questions.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [questions[i], questions[j]] = [questions[j], questions[i]];
      }
      questions = questions.slice(0, limit);
    } else if (mode === "wrong") {
      questions.sort((a, b) => b.mcq_wrong - a.mcq_wrong);
    }

    return NextResponse.json({ questions });
  } catch (err) {
    return handleApiError(err);
  }
}

const quizAnswerSchema = z.object({
  itemId: z.string().uuid(),
  selectedOption: z.string().trim().min(1),
  durationMs: z.number().min(0).optional().default(0),
});

export async function POST(req: Request) {
  const guard = await guardApiRequest();
  if (guard) return guard;

  try {
    const body = await req.json();
    const parsed = quizAnswerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dữ liệu trả lời trắc nghiệm không hợp lệ." },
        { status: 400 }
      );
    }

    const { itemId, selectedOption, durationMs } = parsed.data;
    const sb = getSupabaseAdmin();

    const [itemRes, settingsRes] = await Promise.all([
      sb.from("study_items").select("*").eq("id", itemId).maybeSingle(),
      sb.from("user_settings").select("*").eq("id", 1).maybeSingle(),
    ]);

    if (itemRes.error) throw itemRes.error;
    if (!itemRes.data) {
      return NextResponse.json(
        { error: "Không tìm thấy câu hỏi." },
        { status: 404 }
      );
    }

    const item = itemRes.data;
    const settings = settingsRes.data || {
      desired_retention: 0.9,
      max_answer_seconds: 180,
    };
    const isCorrect =
      selectedOption.toUpperCase() ===
      String(item.correct_answer || "").toUpperCase();

    const cappedDurationMs = Math.min(
      Math.max(0, Math.round(durationMs)),
      (settings.max_answer_seconds || 180) * 1000
    );

    // Update MCQ item counters
    await sb
      .from("study_items")
      .update({
        mcq_attempts: (item.mcq_attempts || 0) + 1,
        mcq_correct: (item.mcq_correct || 0) + (isCorrect ? 1 : 0),
        mcq_wrong: (item.mcq_wrong || 0) + (isCorrect ? 0 : 1),
        last_mcq_correct: isCorrect,
        updated_at: new Date().toISOString(),
      })
      .eq("id", itemId);

    // Enroll wrong answers into FSRS Spaced Repetition automatically (Rating = Again)
    let enrolledToFsrs = false;
    const { data: existingCard } = await sb
      .from("fsrs_cards")
      .select("*")
      .eq("item_id", itemId)
      .eq("cloze_index", 0)
      .maybeSingle();

    const now = new Date();
    let cardId: string | null = existingCard?.id ?? null;

    if (!isCorrect) {
      enrolledToFsrs = true;
      let targetCard = existingCard as FsrsCardRow | null;
      if (!targetCard) {
        const { data: created } = await sb
          .from("fsrs_cards")
          .insert({
            item_id: itemId,
            subject_id: item.subject_id,
            cloze_index: 0,
            enrolled: true,
          })
          .select("*")
          .single();
        targetCard = created as FsrsCardRow;
        cardId = targetCard.id;
      }

      if (targetCard) {
        const { nextCard, log } = computeFsrsReview(
          targetCard,
          1, // Again
          settings.desired_retention,
          now
        );
        await sb
          .from("fsrs_cards")
          .update({ ...nextCard, enrolled: true })
          .eq("id", targetCard.id);

        await sb.from("review_logs").insert({
          card_id: targetCard.id,
          item_id: itemId,
          subject_id: item.subject_id,
          rating: 1,
          state: targetCard.state,
          due: log.due,
          stability: log.stability,
          difficulty: log.difficulty,
          elapsed_days: log.elapsed_days,
          last_elapsed_days: log.last_elapsed_days,
          scheduled_days: log.scheduled_days,
          duration_ms: cappedDurationMs,
          source: "quiz",
          reviewed_at: now.toISOString(),
        });
      }
    } else {
      // Log correct quiz answer for real daily stats & study time
      await sb.from("review_logs").insert({
        card_id: cardId,
        item_id: itemId,
        subject_id: item.subject_id,
        rating: 3, // Good
        state: existingCard?.state ?? 0,
        due: existingCard?.due ?? now.toISOString(),
        stability: existingCard?.stability ?? 0,
        difficulty: existingCard?.difficulty ?? 0,
        elapsed_days: 0,
        last_elapsed_days: 0,
        scheduled_days: 0,
        duration_ms: cappedDurationMs,
        source: "quiz",
        reviewed_at: now.toISOString(),
      });
    }

    return NextResponse.json({
      isCorrect,
      correctAnswer: item.correct_answer,
      explanation: item.explanation,
      enrolledToFsrs,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
