import { NextResponse } from "next/server";
import { guardApiRequest, handleApiError } from "@/lib/api-helpers";
import { getSupabaseAdmin } from "@/lib/supabase";

export async function GET(req: Request) {
  const guard = await guardApiRequest();
  if (guard) return guard;

  try {
    const { searchParams } = new URL(req.url);
    const subjectId = searchParams.get("subjectId");
    const sb = getSupabaseAdmin();

    let query = sb
      .from("mock_exams")
      .select(
        "*, subject:subjects(id, code, name, color), mock_exam_questions(count)"
      )
      .order("created_at", { ascending: false });

    if (subjectId && subjectId !== "all") {
      query = query.eq("subject_id", subjectId);
    }

    const [examsRes, attemptsRes] = await Promise.all([
      query,
      sb
        .from("mock_exam_attempts")
        .select("*")
        .order("completed_at", { ascending: false }),
    ]);

    if (examsRes.error) throw examsRes.error;
    if (attemptsRes.error) throw attemptsRes.error;

    const attempts = attemptsRes.data || [];
    const exams = (examsRes.data || []).map((ex) => {
      const qCountArr = ex.mock_exam_questions as Array<{ count: number }> | undefined;
      const exAttempts = attempts.filter((a) => a.exam_id === ex.id);
      return {
        id: ex.id,
        external_id: ex.external_id,
        subject_id: ex.subject_id,
        title: ex.title,
        description: ex.description,
        duration_minutes: ex.duration_minutes,
        created_at: ex.created_at,
        updated_at: ex.updated_at,
        subject: ex.subject,
        question_count: qCountArr?.[0]?.count ?? 0,
        last_attempt: exAttempts[0] || null,
        attempt_count: exAttempts.length,
      };
    });

    return NextResponse.json({ exams });
  } catch (err) {
    return handleApiError(err);
  }
}
