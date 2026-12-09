import { NextResponse } from "next/server";
import { guardApiRequest, handleApiError } from "@/lib/api-helpers";
import { getSupabaseAdmin } from "@/lib/supabase";
import {
  computeStudyStreak,
  daysUntil,
  getLocalDateKey,
} from "@/lib/utils";

export async function GET() {
  const guard = await guardApiRequest();
  if (guard) return guard;

  try {
    const sb = getSupabaseAdmin();
    const now = new Date();
    const nowIso = now.toISOString();

    const [
      subjectsRes,
      chaptersRes,
      itemsRes,
      cardsRes,
      logsRes,
      examsRes,
      settingsRes,
    ] = await Promise.all([
      sb.from("subjects").select("*").order("created_at", { ascending: true }),
      sb.from("chapters").select("id, subject_id"),
      sb.from("study_items").select("id, subject_id, item_type"),
      sb
        .from("fsrs_cards")
        .select(
          "id, item_id, subject_id, enrolled, state, due, stability, reps, lapses"
        ),
      sb
        .from("review_logs")
        .select("id, subject_id, rating, duration_ms, reviewed_at, source")
        .order("reviewed_at", { ascending: false })
        .limit(5000),
      sb.from("mock_exams").select("id, subject_id"),
      sb.from("user_settings").select("*").eq("id", 1).maybeSingle(),
    ]);

    if (subjectsRes.error) throw subjectsRes.error;
    if (itemsRes.error) throw itemsRes.error;
    if (cardsRes.error) throw cardsRes.error;
    if (logsRes.error) throw logsRes.error;

    const subjects = subjectsRes.data || [];
    const chapters = chaptersRes.data || [];
    const items = itemsRes.data || [];
    const allCards = (cardsRes.data || []).filter((c) => c.enrolled);
    const logs = logsRes.data || [];
    const exams = examsRes.data || [];

    const dueTodayCards = allCards.filter((c) => c.state > 0 && c.due <= nowIso);
    const newCards = allCards.filter((c) => c.state === 0);
    const stableCards = allCards.filter(
      (c) => c.state === 2 && c.stability >= 14
    );

    const totalDurationSeconds = Math.round(
      logs.reduce((acc, l) => acc + (Number(l.duration_ms) || 0), 0) / 1000
    );
    const streak = computeStudyStreak(logs.map((l) => l.reviewed_at));

    // Daily reviews for last 14 days
    const dailyMap = new Map<
      string,
      { date: string; label: string; reviewed: number; retained: number; retentionRate: number }
    >();
    const todayStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    );
    for (let i = 13; i >= 0; i--) {
      const d = new Date(todayStart);
      d.setDate(d.getDate() - i);
      const key = getLocalDateKey(d);
      dailyMap.set(key, {
        date: key,
        label: `${d.getDate()}/${d.getMonth() + 1}`,
        reviewed: 0,
        retained: 0,
        retentionRate: 0,
      });
    }

    for (const l of logs) {
      const key = getLocalDateKey(l.reviewed_at);
      const bucket = dailyMap.get(key);
      if (bucket) {
        bucket.reviewed += 1;
        if (l.rating >= 2) bucket.retained += 1;
      }
    }

    const dailyProgress = Array.from(dailyMap.values()).map((b) => ({
      ...b,
      retentionRate:
        b.reviewed > 0 ? Math.round((b.retained / b.reviewed) * 100) : 0,
    }));

    const subjectSummaries = subjects.map((s) => {
      const sItems = items.filter((i) => i.subject_id === s.id);
      const sCards = allCards.filter((c) => c.subject_id === s.id);
      const sDue = sCards.filter((c) => c.state > 0 && c.due <= nowIso).length;
      const sNew = sCards.filter((c) => c.state === 0).length;
      const sReviewed = sCards.filter((c) => c.reps > 0).length;
      const sStable = sCards.filter(
        (c) => c.state === 2 && c.stability >= 14
      ).length;
      const mastery =
        sCards.length > 0 ? Math.round((sReviewed / sCards.length) * 100) : 0;

      return {
        ...s,
        total_items: sItems.length,
        total_cards: sCards.length,
        new_cards: sNew,
        due_cards: sDue,
        stable_cards: sStable,
        reviewed_cards: sReviewed,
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

    const overallRetention =
      logs.length > 0
        ? Math.round(
            (logs.filter((l) => l.rating >= 2).length / logs.length) * 100
          )
        : 0;

    return NextResponse.json({
      overview: {
        totalSubjects: subjects.length,
        totalItems: items.length,
        totalCards: allCards.length,
        dueToday: dueTodayCards.length,
        newCards: newCards.length,
        stableCards: stableCards.length,
        totalStudySeconds: totalDurationSeconds,
        studyStreak: streak,
        overallRetention,
      },
      subjects: subjectSummaries,
      dailyProgress,
      settings: settingsRes.data || null,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
