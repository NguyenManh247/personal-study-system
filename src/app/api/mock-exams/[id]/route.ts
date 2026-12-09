import { NextResponse } from "next/server";
import { guardApiRequest, handleApiError } from "@/lib/api-helpers";
import { getSupabaseAdmin } from "@/lib/supabase";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await guardApiRequest();
  if (guard) return guard;

  try {
    const { id } = await context.params;
    const sb = getSupabaseAdmin();

    const [examRes, linksRes, attemptsRes] = await Promise.all([
      sb
        .from("mock_exams")
        .select("*, subject:subjects(id, code, name, color)")
        .eq("id", id)
        .maybeSingle(),
      sb
        .from("mock_exam_questions")
        .select("sort_order, item:study_items(*, chapter:chapters(id, name))")
        .eq("exam_id", id)
        .order("sort_order", { ascending: true }),
      sb
        .from("mock_exam_attempts")
        .select("*")
        .eq("exam_id", id)
        .order("completed_at", { ascending: false })
        .limit(10),
    ]);

    if (examRes.error) throw examRes.error;
    if (!examRes.data) {
      return NextResponse.json(
        { error: "Không tìm thấy đề thi thử." },
        { status: 404 }
      );
    }

    const questions = (linksRes.data || [])
      .map((row) => row.item)
      .filter(Boolean);

    return NextResponse.json({
      exam: examRes.data,
      questions,
      attempts: attemptsRes.data || [],
    });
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
    const { error } = await sb.from("mock_exams").delete().eq("id", id);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
