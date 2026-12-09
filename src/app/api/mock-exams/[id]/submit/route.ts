import { NextResponse } from "next/server";
import { z } from "zod";
import { guardApiRequest, handleApiError } from "@/lib/api-helpers";
import { computeFsrsReview } from "@/lib/fsrs";
import { getSupabaseAdmin } from "@/lib/supabase";
import type { FsrsCardRow } from "@/types/study";

const submitMockExamSchema = z.object({
  answers: z.record(z.string(), z.string()), // item_id -> "A" | "B" | "C" | "D"
  durationSeconds: z.number().min(0).default(0),
  customTitle: z.string().optional(),
  subjectId: z.string().uuid().optional(),
  questionIds: z.array(z.string().uuid()).optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await guardApiRequest();
  if (guard) return guard;

  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = submitMockExamSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dữ liệu nộp bài thi thử không hợp lệ." },
        { status: 400 }
      );
    }

    const { answers, durationSeconds, customTitle, subjectId, questionIds } =
      parsed.data;
    const sb = getSupabaseAdmin();

    const { data: settingsRow } = await sb
      .from("user_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle();
    const desiredRetention = settingsRow?.desired_retention ?? 0.9;

    let examId: string | null = id === "custom" ? null : id;
    let examTitle = customTitle || "Đề thi thử tự tạo";
    let resolvedSubjectId = subjectId || "";
    let items: Array<{
      id: string;
      external_id: string;
      subject_id: string;
      chapter_id: string | null;
      question: string;
      options: Record<string, string> | null;
      correct_answer: string | null;
      explanation: string;
      mcq_attempts: number;
      mcq_correct: number;
      mcq_wrong: number;
      chapter?: { id: string; name: string } | null;
    }> = [];

    if (examId) {
      const { data: exam, error: exErr } = await sb
        .from("mock_exams")
        .select("*")
        .eq("id", examId)
        .maybeSingle();
      if (exErr) throw exErr;
      if (!exam) {
        return NextResponse.json(
          { error: "Không tìm thấy đề thi thử." },
          { status: 404 }
        );
      }
      examTitle = exam.title;
      resolvedSubjectId = exam.subject_id;

      const { data: links, error: lErr } = await sb
        .from("mock_exam_questions")
        .select("sort_order, item:study_items(*, chapter:chapters(id, name))")
        .eq("exam_id", examId)
        .order("sort_order", { ascending: true });
      if (lErr) throw lErr;

      items = (links || [])
        .map((r) => r.item as unknown as (typeof items)[number])
        .filter(Boolean);
    } else if (questionIds && questionIds.length > 0) {
      const { data: qData, error: qErr } = await sb
        .from("study_items")
        .select("*, chapter:chapters(id, name)")
        .in("id", questionIds);
      if (qErr) throw qErr;
      items = (qData || []) as unknown as typeof items;
      if (!resolvedSubjectId && items[0]) {
        resolvedSubjectId = items[0].subject_id;
      }
    }

    if (items.length === 0) {
      return NextResponse.json(
        { error: "Đề thi không có câu hỏi nào." },
        { status: 400 }
      );
    }

    const now = new Date();
    let correctCount = 0;
    let wrongCount = 0;
    let unansweredCount = 0;
    const wrongItemIds: string[] = [];
    const perChapterMap = new Map<
      string,
      { chapterName: string; total: number; correct: number; wrong: number }
    >();

    const perItemResults = items.map((item) => {
      const selected = (answers[item.id] || "").toUpperCase();
      const correct = (item.correct_answer || "").toUpperCase();
      const isUnanswered = !selected;
      const isCorrect = !isUnanswered && selected === correct;

      if (isUnanswered) {
        unansweredCount += 1;
        wrongItemIds.push(item.id);
      } else if (isCorrect) {
        correctCount += 1;
      } else {
        wrongCount += 1;
        wrongItemIds.push(item.id);
      }

      const chName = item.chapter?.name || "Chưa phân chương";
      const chStat = perChapterMap.get(chName) || {
        chapterName: chName,
        total: 0,
        correct: 0,
        wrong: 0,
      };
      chStat.total += 1;
      if (isCorrect) chStat.correct += 1;
      else chStat.wrong += 1;
      perChapterMap.set(chName, chStat);

      return {
        itemId: item.id,
        externalId: item.external_id,
        question: item.question,
        options: item.options,
        selected,
        correct,
        isCorrect,
        isUnanswered,
        explanation: item.explanation,
        chapterName: chName,
      };
    });

    const totalQuestions = items.length;
    const scorePercent = Math.round((correctCount / totalQuestions) * 1000) / 10;

    // Save attempt
    const { data: attempt, error: attErr } = await sb
      .from("mock_exam_attempts")
      .insert({
        exam_id: examId,
        subject_id: resolvedSubjectId,
        title: examTitle,
        total_questions: totalQuestions,
        correct_count: correctCount,
        wrong_count: wrongCount,
        unanswered_count: unansweredCount,
        score_percent: scorePercent,
        duration_seconds: Math.round(durationSeconds),
        answers_json: answers,
        completed_at: now.toISOString(),
      })
      .select("*")
      .single();
    if (attErr) throw attErr;

    // Save study session
    await sb.from("study_sessions").insert({
      subject_id: resolvedSubjectId,
      session_type: "mock_exam",
      total_items: totalQuestions,
      correct_items: correctCount,
      duration_seconds: Math.round(durationSeconds),
      started_at: new Date(
        now.getTime() - Math.round(durationSeconds) * 1000
      ).toISOString(),
      ended_at: now.toISOString(),
    });

    // Update MCQ counters & automatically enroll WRONG/UNANSWERED questions into FSRS (Rating = Again)
    const itemIds = items.map((i) => i.id);
    const { data: existingCards } = await sb
      .from("fsrs_cards")
      .select("*")
      .in("item_id", itemIds)
      .eq("cloze_index", 0);
    const cardByItem = new Map<string, FsrsCardRow>();
    for (const c of existingCards || []) {
      cardByItem.set(c.item_id, c as FsrsCardRow);
    }

    const avgMsPerItem = Math.min(
      180000,
      Math.round((durationSeconds * 1000) / Math.max(1, totalQuestions))
    );

    const reviewLogsToInsert: Array<Record<string, unknown>> = [];
    let enrolledToFsrsCount = 0;

    for (const res of perItemResults) {
      const item = items.find((i) => i.id === res.itemId)!;
      await sb
        .from("study_items")
        .update({
          mcq_attempts: (item.mcq_attempts || 0) + 1,
          mcq_correct: (item.mcq_correct || 0) + (res.isCorrect ? 1 : 0),
          mcq_wrong: (item.mcq_wrong || 0) + (res.isCorrect ? 0 : 1),
          last_mcq_correct: res.isCorrect,
          updated_at: now.toISOString(),
        })
        .eq("id", item.id);

      let card = cardByItem.get(item.id);
      if (!res.isCorrect) {
        enrolledToFsrsCount += 1;
        if (!card) {
          const { data: created } = await sb
            .from("fsrs_cards")
            .insert({
              item_id: item.id,
              subject_id: item.subject_id,
              cloze_index: 0,
              enrolled: true,
            })
            .select("*")
            .single();
          card = created as FsrsCardRow;
        }
        if (card) {
          const { nextCard, log } = computeFsrsReview(
            card,
            1, // Again
            desiredRetention,
            now
          );
          await sb
            .from("fsrs_cards")
            .update({ ...nextCard, enrolled: true })
            .eq("id", card.id);

          reviewLogsToInsert.push({
            card_id: card.id,
            item_id: item.id,
            subject_id: item.subject_id,
            rating: 1,
            state: card.state,
            due: log.due,
            stability: log.stability,
            difficulty: log.difficulty,
            elapsed_days: log.elapsed_days,
            last_elapsed_days: log.last_elapsed_days,
            scheduled_days: log.scheduled_days,
            duration_ms: avgMsPerItem,
            source: "mock_exam",
            reviewed_at: now.toISOString(),
          });
        }
      } else {
        reviewLogsToInsert.push({
          card_id: card?.id ?? null,
          item_id: item.id,
          subject_id: item.subject_id,
          rating: 3,
          state: card?.state ?? 0,
          due: card?.due ?? now.toISOString(),
          stability: card?.stability ?? 0,
          difficulty: card?.difficulty ?? 0,
          elapsed_days: 0,
          last_elapsed_days: 0,
          scheduled_days: 0,
          duration_ms: avgMsPerItem,
          source: "mock_exam",
          reviewed_at: now.toISOString(),
        });
      }
    }

    if (reviewLogsToInsert.length > 0) {
      await sb.from("review_logs").insert(reviewLogsToInsert);
    }

    return NextResponse.json({
      attempt,
      results: perItemResults,
      chapterBreakdown: Array.from(perChapterMap.values()),
      enrolledToFsrsCount,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
