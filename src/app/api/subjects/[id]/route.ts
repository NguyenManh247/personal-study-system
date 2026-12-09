import { NextResponse } from "next/server";
import { z } from "zod";
import { guardApiRequest, handleApiError } from "@/lib/api-helpers";
import { getSupabaseAdmin } from "@/lib/supabase";
import { daysUntil } from "@/lib/utils";

const updateSubjectSchema = z.object({
  code: z.string().trim().min(2).max(20).optional(),
  name: z.string().trim().min(2).max(120).optional(),
  exam_format: z.enum(["multiple_choice", "essay", "mixed"]).optional(),
  description: z.string().trim().max(500).optional(),
  color: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  exam_date: z.string().nullable().optional(),
  exam_notes: z.string().trim().max(1000).optional(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await guardApiRequest();
  if (guard) return guard;

  try {
    const { id } = await context.params;
    const sb = getSupabaseAdmin();
    const nowIso = new Date().toISOString();

    const [subjectRes, chaptersRes, itemsRes, cardsRes, examsRes, attemptsRes] =
      await Promise.all([
        sb.from("subjects").select("*").eq("id", id).maybeSingle(),
        sb
          .from("chapters")
          .select("*")
          .eq("subject_id", id)
          .order("sort_order", { ascending: true })
          .order("name", { ascending: true }),
        sb
          .from("study_items")
          .select("*")
          .eq("subject_id", id)
          .order("created_at", { ascending: false }),
        sb.from("fsrs_cards").select("*").eq("subject_id", id),
        sb
          .from("mock_exams")
          .select("*, mock_exam_questions(count)")
          .eq("subject_id", id)
          .order("created_at", { ascending: false }),
        sb
          .from("mock_exam_attempts")
          .select("*")
          .eq("subject_id", id)
          .order("completed_at", { ascending: false })
          .limit(20),
      ]);

    if (subjectRes.error) throw subjectRes.error;
    if (!subjectRes.data) {
      return NextResponse.json(
        { error: "Không tìm thấy môn học." },
        { status: 404 }
      );
    }

    const items = itemsRes.data || [];
    const cards = (cardsRes.data || []).filter((c) => c.enrolled);
    const chapters = (chaptersRes.data || []).map((ch) => {
      const chItems = items.filter((i) => i.chapter_id === ch.id);
      const chItemIds = new Set(chItems.map((i) => i.id));
      const chCards = cards.filter((c) => chItemIds.has(c.item_id));
      return {
        ...ch,
        item_count: chItems.length,
        new_count: chCards.filter((c) => c.state === 0).length,
        due_count: chCards.filter((c) => c.state > 0 && c.due <= nowIso).length,
        reviewed_count: chCards.filter((c) => c.reps > 0).length,
      };
    });

    const newCards = cards.filter((c) => c.state === 0);
    const dueCards = cards.filter((c) => c.state > 0 && c.due <= nowIso);
    const reviewedCards = cards.filter((c) => c.reps > 0);
    const stableCards = cards.filter((c) => c.state === 2 && c.stability >= 14);
    const weakCards = cards
      .filter((c) => c.lapses >= 1)
      .sort((a, b) => b.lapses - a.lapses)
      .slice(0, 10)
      .map((c) => {
        const item = items.find((i) => i.id === c.item_id);
        return {
          ...c,
          question: item?.question || "",
          external_id: item?.external_id || "",
          item_type: item?.item_type || "short_answer",
        };
      });

    // Forecast for next 7 days for this subject
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const forecast7d = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(todayStart);
      d.setDate(d.getDate() + i);
      const next = new Date(d);
      next.setDate(next.getDate() + 1);
      const count = cards.filter((c) => {
        if (c.state === 0) return false;
        const due = new Date(c.due);
        return i === 0 ? due < next : due >= d && due < next;
      }).length;
      return {
        date: d.toISOString().slice(0, 10),
        label: i === 0 ? "Hôm nay" : `${d.getDate()}/${d.getMonth() + 1}`,
        count,
      };
    });

    const mockExams = (examsRes.data || []).map((ex) => {
      const qCountArr = ex.mock_exam_questions as Array<{ count: number }> | undefined;
      const attempts = (attemptsRes.data || []).filter((a) => a.exam_id === ex.id);
      return {
        id: ex.id,
        external_id: ex.external_id,
        subject_id: ex.subject_id,
        title: ex.title,
        description: ex.description,
        duration_minutes: ex.duration_minutes,
        created_at: ex.created_at,
        updated_at: ex.updated_at,
        question_count: qCountArr?.[0]?.count ?? 0,
        last_attempt: attempts[0] || null,
      };
    });

    return NextResponse.json({
      subject: {
        ...subjectRes.data,
        days_until_exam: daysUntil(subjectRes.data.exam_date),
      },
      stats: {
        total_items: items.length,
        total_cards: cards.length,
        new_cards: newCards.length,
        due_cards: dueCards.length,
        reviewed_cards: reviewedCards.length,
        stable_cards: stableCards.length,
        mcq_count: items.filter((i) => i.item_type === "multiple_choice").length,
        mcq_wrong_count: items.filter(
          (i) => i.item_type === "multiple_choice" && i.mcq_wrong > 0
        ).length,
        mcq_unseen_count: items.filter(
          (i) => i.item_type === "multiple_choice" && i.mcq_attempts === 0
        ).length,
        cloze_count: items.filter((i) => i.item_type === "cloze").length,
        short_answer_count: items.filter((i) => i.item_type === "short_answer")
          .length,
        mastery_percent:
          cards.length > 0
            ? Math.round((reviewedCards.length / cards.length) * 100)
            : 0,
      },
      chapters,
      weakCards,
      forecast7d,
      mockExams,
      recentAttempts: attemptsRes.data || [],
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await guardApiRequest();
  if (guard) return guard;

  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateSubjectSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dữ liệu cập nhật môn học không hợp lệ.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const sb = getSupabaseAdmin();
    const payload: Record<string, unknown> = {
      ...parsed.data,
      updated_at: new Date().toISOString(),
    };
    if (parsed.data.code) {
      payload.code = parsed.data.code.toUpperCase();
    }

    const { data, error } = await sb
      .from("subjects")
      .update(payload)
      .eq("id", id)
      .select("*")
      .single();

    if (error) throw error;
    return NextResponse.json({ subject: data });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await guardApiRequest();
  if (guard) return guard;

  try {
    const { id } = await context.params;
    const sb = getSupabaseAdmin();
    const { error } = await sb.from("subjects").delete().eq("id", id);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
