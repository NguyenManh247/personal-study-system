import { NextResponse } from "next/server";
import { z } from "zod";
import { guardApiRequest, handleApiError } from "@/lib/api-helpers";
import { extractClozeBlanks } from "@/lib/cloze";
import { getSupabaseAdmin } from "@/lib/supabase";

const createItemSchema = z.object({
  external_id: z.string().trim().min(1, "Mã ID không được để trống").max(120),
  subject_id: z.string().uuid(),
  chapter_id: z.string().uuid().nullable().optional(),
  item_type: z.enum(["multiple_choice", "cloze", "short_answer"]),
  question: z.string().trim().min(1, "Nội dung câu hỏi không được để trống"),
  options: z.record(z.string(), z.string()).nullable().optional(),
  correct_answer: z.string().nullable().optional(),
  key_points: z.array(z.string()).optional().default([]),
  cloze_answers: z
    .array(
      z.union([
        z.string(),
        z.object({
          index: z.number().int(),
          answer: z.string(),
          hint: z.string().optional(),
        }),
      ])
    )
    .optional()
    .default([]),
  explanation: z.string().optional().default(""),
  tags: z.array(z.string()).optional().default([]),
});

export async function GET(req: Request) {
  const guard = await guardApiRequest();
  if (guard) return guard;

  try {
    const { searchParams } = new URL(req.url);
    const subjectId = searchParams.get("subjectId");
    const chapterId = searchParams.get("chapterId");
    const itemType = searchParams.get("itemType");
    const q = searchParams.get("q")?.trim();
    const limit = Math.min(500, Math.max(1, Number(searchParams.get("limit") || 200)));

    const sb = getSupabaseAdmin();
    let query = sb
      .from("study_items")
      .select(
        "*, subject:subjects(id, code, name, color, exam_format), chapter:chapters(id, name), fsrs_cards(id, cloze_index, enrolled, state, due, stability, difficulty, reps, lapses, last_review)"
      )
      .order("created_at", { ascending: false })
      .limit(limit);

    if (subjectId && subjectId !== "all") query = query.eq("subject_id", subjectId);
    if (chapterId && chapterId !== "all") query = query.eq("chapter_id", chapterId);
    if (itemType && itemType !== "all") query = query.eq("item_type", itemType);
    if (q) {
      query = query.or(
        `question.ilike.%${q}%,external_id.ilike.%${q}%,explanation.ilike.%${q}%`
      );
    }

    const { data, error } = await query;
    if (error) throw error;

    return NextResponse.json({ items: data || [] });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  const guard = await guardApiRequest();
  if (guard) return guard;

  try {
    const body = await req.json();
    const parsed = createItemSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dữ liệu câu hỏi không hợp lệ.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const clozeBlanks =
      d.item_type === "cloze"
        ? extractClozeBlanks(d.question, d.cloze_answers)
        : [];

    if (d.item_type === "cloze" && clozeBlanks.length === 0) {
      return NextResponse.json(
        {
          error:
            "Câu điền khuyết cần có ít nhất 1 vị trí khuyết ({{c1::đáp án}} hoặc [...] kèm đáp án).",
        },
        { status: 400 }
      );
    }

    if (
      d.item_type === "multiple_choice" &&
      (!d.options || !d.correct_answer || !d.options[d.correct_answer.toUpperCase()])
    ) {
      return NextResponse.json(
        { error: "Câu trắc nghiệm cần có đầy đủ phương án và đáp án đúng hợp lệ." },
        { status: 400 }
      );
    }

    if (d.item_type === "short_answer" && !d.correct_answer?.trim()) {
      return NextResponse.json(
        { error: "Câu tự luận ngắn cần có đáp án mẫu." },
        { status: 400 }
      );
    }

    const sb = getSupabaseAdmin();
    const { data: item, error: itemErr } = await sb
      .from("study_items")
      .insert({
        external_id: d.external_id,
        subject_id: d.subject_id,
        chapter_id: d.chapter_id || null,
        item_type: d.item_type,
        question: d.question,
        options: d.item_type === "multiple_choice" ? d.options : null,
        correct_answer:
          d.item_type === "multiple_choice"
            ? d.correct_answer?.toUpperCase() || null
            : d.correct_answer || null,
        key_points: d.key_points.map((k) => k.trim()).filter(Boolean),
        cloze_answers: clozeBlanks,
        explanation: d.explanation,
        tags: d.tags.map((t) => t.trim()).filter(Boolean),
      })
      .select("*")
      .single();

    if (itemErr) {
      if (itemErr.code === "23505") {
        return NextResponse.json(
          { error: `Mã ID '${d.external_id}' đã tồn tại trong kho dữ liệu.` },
          { status: 409 }
        );
      }
      throw itemErr;
    }

    // Create FSRS cards: 1 independent card per cloze blank, 1 for short_answer, 1 unenrolled for MCQ
    const cardsToInsert =
      d.item_type === "cloze"
        ? clozeBlanks.map((b) => ({
            item_id: item.id,
            subject_id: item.subject_id,
            cloze_index: b.index,
            enrolled: true,
          }))
        : [
            {
              item_id: item.id,
              subject_id: item.subject_id,
              cloze_index: 0,
              enrolled: d.item_type !== "multiple_choice",
            },
          ];

    const { error: cardErr } = await sb.from("fsrs_cards").insert(cardsToInsert);
    if (cardErr) throw cardErr;

    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

const bulkDeleteSchema = z.object({
  ids: z.array(z.string().uuid()).min(1, "Cần chọn ít nhất 1 câu hỏi").max(500),
});

export async function DELETE(req: Request) {
  const guard = await guardApiRequest();
  if (guard) return guard;

  try {
    const body = await req.json();
    const parsed = bulkDeleteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Danh sách câu hỏi cần xóa không hợp lệ." },
        { status: 400 }
      );
    }

    const sb = getSupabaseAdmin();
    const { data, error } = await sb
      .from("study_items")
      .delete()
      .in("id", parsed.data.ids)
      .select("id");

    if (error) throw error;

    return NextResponse.json({
      ok: true,
      deletedCount: data?.length ?? 0,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
