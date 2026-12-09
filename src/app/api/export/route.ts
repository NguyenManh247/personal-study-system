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

    const [
      subjectsRes,
      chaptersRes,
      itemsRes,
      cardsRes,
      examsRes,
      examQuestionsRes,
      reviewLogsRes,
      settingsRes,
    ] = await Promise.all([
      subjectId
        ? sb.from("subjects").select("*").eq("id", subjectId)
        : sb.from("subjects").select("*"),
      subjectId
        ? sb.from("chapters").select("*").eq("subject_id", subjectId)
        : sb.from("chapters").select("*"),
      subjectId
        ? sb.from("study_items").select("*").eq("subject_id", subjectId)
        : sb.from("study_items").select("*"),
      subjectId
        ? sb.from("fsrs_cards").select("*").eq("subject_id", subjectId)
        : sb.from("fsrs_cards").select("*"),
      subjectId
        ? sb.from("mock_exams").select("*").eq("subject_id", subjectId)
        : sb.from("mock_exams").select("*"),
      sb.from("mock_exam_questions").select("*"),
      subjectId
        ? sb.from("review_logs").select("*").eq("subject_id", subjectId)
        : sb.from("review_logs").select("*"),
      sb.from("user_settings").select("*").eq("id", 1).maybeSingle(),
    ]);

    const payload = {
      exported_at: new Date().toISOString(),
      version: "1.0.0",
      subjects: subjectsRes.data || [],
      chapters: chaptersRes.data || [],
      study_items: itemsRes.data || [],
      fsrs_cards: cardsRes.data || [],
      mock_exams: examsRes.data || [],
      mock_exam_questions: examQuestionsRes.data || [],
      review_logs: reviewLogsRes.data || [],
      user_settings: settingsRes.data || null,
    };

    const filename = `personal-study-backup-${new Date().toISOString().slice(0, 10)}.json`;
    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
