import { NextResponse } from "next/server";
import { z } from "zod";
import { guardApiRequest, handleApiError } from "@/lib/api-helpers";
import { extractClozeBlanks } from "@/lib/cloze";
import { getSupabaseAdmin } from "@/lib/supabase";
import type { ClozeBlank } from "@/types/study";

const updateItemSchema = z.object({
  chapter_id: z.string().uuid().nullable().optional(),
  question: z.string().trim().min(1).optional(),
  options: z.record(z.string(), z.string()).nullable().optional(),
  correct_answer: z.string().nullable().optional(),
  key_points: z.array(z.string()).optional(),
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
    .optional(),
  explanation: z.string().optional(),
  tags: z.array(z.string()).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await guardApiRequest();
  if (guard) return guard;

  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateItemSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dữ liệu cập nhật câu hỏi không hợp lệ.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const sb = getSupabaseAdmin();
    const { data: existing, error: fetchErr } = await sb
      .from("study_items")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (fetchErr) throw fetchErr;
    if (!existing) {
      return NextResponse.json(
        { error: "Không tìm thấy nội dung cần sửa." },
        { status: 404 }
      );
    }

    const d = parsed.data;
    const nextQuestion = d.question ?? existing.question;
    const nextClozeBlanks: ClozeBlank[] =
      existing.item_type === "cloze"
        ? extractClozeBlanks(
            nextQuestion,
            d.cloze_answers ?? existing.cloze_answers
          )
        : ((existing.cloze_answers as ClozeBlank[]) || []);

    if (existing.item_type === "cloze" && nextClozeBlanks.length === 0) {
      return NextResponse.json(
        { error: "Câu điền khuyết phải giữ lại ít nhất 1 vị trí khuyết." },
        { status: 400 }
      );
    }

    // Update item WITHOUT touching existing FSRS card history!
    const { data: updated, error: updateErr } = await sb
      .from("study_items")
      .update({
        chapter_id:
          d.chapter_id !== undefined ? d.chapter_id : existing.chapter_id,
        question: nextQuestion,
        options:
          existing.item_type === "multiple_choice" && d.options !== undefined
            ? d.options
            : existing.options,
        correct_answer:
          d.correct_answer !== undefined
            ? existing.item_type === "multiple_choice"
              ? d.correct_answer?.toUpperCase() || null
              : d.correct_answer
            : existing.correct_answer,
        key_points:
          d.key_points !== undefined
            ? d.key_points.map((k) => k.trim()).filter(Boolean)
            : existing.key_points,
        cloze_answers: nextClozeBlanks,
        explanation:
          d.explanation !== undefined ? d.explanation : existing.explanation,
        tags:
          d.tags !== undefined
            ? d.tags.map((t) => t.trim()).filter(Boolean)
            : existing.tags,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select("*")
      .single();

    if (updateErr) throw updateErr;

    // If new cloze blanks were added, insert FSRS cards ONLY for newly added blank indexes
    if (existing.item_type === "cloze") {
      const { data: existingCards } = await sb
        .from("fsrs_cards")
        .select("cloze_index")
        .eq("item_id", id);
      const existingIndexes = new Set(
        (existingCards || []).map((c) => c.cloze_index)
      );
      const newBlanks = nextClozeBlanks.filter(
        (b) => !existingIndexes.has(b.index)
      );
      if (newBlanks.length > 0) {
        await sb.from("fsrs_cards").insert(
          newBlanks.map((b) => ({
            item_id: id,
            subject_id: existing.subject_id,
            cloze_index: b.index,
            enrolled: true,
          }))
        );
      }
    }

    return NextResponse.json({ item: updated });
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
    const { error } = await sb.from("study_items").delete().eq("id", id);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
