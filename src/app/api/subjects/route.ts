import { NextResponse } from "next/server";
import { z } from "zod";
import { guardApiRequest, handleApiError } from "@/lib/api-helpers";
import { getSupabaseAdmin } from "@/lib/supabase";
import { daysUntil } from "@/lib/utils";
import type { SubjectSummary } from "@/types/study";

const createSubjectSchema = z.object({
  code: z.string().trim().min(2, "Mã môn tối thiểu 2 ký tự").max(20),
  name: z.string().trim().min(2, "Tên môn tối thiểu 2 ký tự").max(120),
  exam_format: z.enum(["multiple_choice", "essay", "mixed"]),
  description: z.string().trim().max(500).optional().default(""),
  color: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).optional().default("#2563eb"),
  exam_date: z.string().nullable().optional(),
  exam_notes: z.string().trim().max(1000).optional().default(""),
});

export async function GET() {
  const guard = await guardApiRequest();
  if (guard) return guard;

  try {
    const sb = getSupabaseAdmin();
    const nowIso = new Date().toISOString();

    const [subjectsRes, chaptersRes, itemsRes, cardsRes, examsRes] =
      await Promise.all([
        sb.from("subjects").select("*").order("created_at", { ascending: true }),
        sb.from("chapters").select("id, subject_id"),
        sb.from("study_items").select("id, subject_id, item_type"),
        sb
          .from("fsrs_cards")
          .select("id, subject_id, enrolled, state, due, stability, reps"),
        sb.from("mock_exams").select("id, subject_id"),
      ]);

    if (subjectsRes.error) throw subjectsRes.error;
    if (chaptersRes.error) throw chaptersRes.error;
    if (itemsRes.error) throw itemsRes.error;
    if (cardsRes.error) throw cardsRes.error;
    if (examsRes.error) throw examsRes.error;

    const chapters = chaptersRes.data || [];
    const items = itemsRes.data || [];
    const cards = cardsRes.data || [];
    const exams = examsRes.data || [];

    const summaries: SubjectSummary[] = (subjectsRes.data || []).map((s) => {
      const sItems = items.filter((i) => i.subject_id === s.id);
      const sCards = cards.filter((c) => c.subject_id === s.id && c.enrolled);
      const newCards = sCards.filter((c) => c.state === 0).length;
      const dueCards = sCards.filter(
        (c) => c.state > 0 && c.due <= nowIso
      ).length;
      const reviewedCards = sCards.filter((c) => c.reps > 0).length;
      const stableCards = sCards.filter(
        (c) => c.state === 2 && c.stability >= 14
      ).length;
      const mastery =
        sCards.length > 0
          ? Math.round((reviewedCards / sCards.length) * 100)
          : 0;

      return {
        ...s,
        total_items: sItems.length,
        total_cards: sCards.length,
        new_cards: newCards,
        due_cards: dueCards,
        stable_cards: stableCards,
        reviewed_cards: reviewedCards,
        mcq_count: sItems.filter((i) => i.item_type === "multiple_choice").length,
        cloze_count: sItems.filter((i) => i.item_type === "cloze").length,
        short_answer_count: sItems.filter((i) => i.item_type === "short_answer")
          .length,
        mock_exam_count: exams.filter((e) => e.subject_id === s.id).length,
        mastery_percent: mastery,
        days_until_exam: daysUntil(s.exam_date),
        chapters_count: chapters.filter((ch) => ch.subject_id === s.id).length,
      };
    });

    return NextResponse.json({ subjects: summaries });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  const guard = await guardApiRequest();
  if (guard) return guard;

  try {
    const body = await req.json();
    const parsed = createSubjectSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Thông tin môn học không hợp lệ.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const sb = getSupabaseAdmin();
    const { data, error } = await sb
      .from("subjects")
      .insert({
        ...parsed.data,
        code: parsed.data.code.toUpperCase(),
        exam_date: parsed.data.exam_date || null,
      })
      .select("*")
      .single();

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json(
          { error: `Mã môn '${parsed.data.code.toUpperCase()}' đã tồn tại.` },
          { status: 409 }
        );
      }
      throw error;
    }

    return NextResponse.json({ subject: data }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
