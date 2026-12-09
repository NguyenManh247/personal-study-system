import { NextResponse } from "next/server";
import { guardApiRequest, handleApiError } from "@/lib/api-helpers";
import { getSupabaseAdmin } from "@/lib/supabase";
import {
  computeStudyStreak,
  daysUntil,
  getLocalDateKey,
} from "@/lib/utils";

export async function GET(req: Request) {
  const guard = await guardApiRequest();
  if (guard) return guard;

  try {
    const { searchParams } = new URL(req.url);
    const range = searchParams.get("range") || "30d"; // 7d | 30d | 90d | all

    const sb = getSupabaseAdmin();
    const now = new Date();
    const nowIso = now.toISOString();

    let cutoffIso: string | null = null;
    let chartDays = 30;
    if (range === "7d") {
      chartDays = 7;
      cutoffIso = new Date(now.getTime() - 7 * 86400000).toISOString();
    } else if (range === "30d") {
      chartDays = 30;
      cutoffIso = new Date(now.getTime() - 30 * 86400000).toISOString();
    } else if (range === "90d") {
      chartDays = 90;
      cutoffIso = new Date(now.getTime() - 90 * 86400000).toISOString();
    } else {
      chartDays = 30;
    }

    const [subjectsRes, itemsRes, cardsRes, allLogsRes] = await Promise.all([
      sb.from("subjects").select("*").order("created_at", { ascending: true }),
      sb.from("study_items").select("id, external_id, subject_id, item_type, question"),
      sb
        .from("fsrs_cards")
        .select("*")
        .eq("enrolled", true),
      sb
        .from("review_logs")
        .select("*")
        .order("reviewed_at", { ascending: false })
        .limit(10000),
    ]);

    if (subjectsRes.error) throw subjectsRes.error;
    if (itemsRes.error) throw itemsRes.error;
    if (cardsRes.error) throw cardsRes.error;
    if (allLogsRes.error) throw allLogsRes.error;

    const subjects = subjectsRes.data || [];
    const items = itemsRes.data || [];
    const cards = cardsRes.data || [];
    const allLogs = allLogsRes.data || [];

    const filteredLogs = cutoffIso
      ? allLogs.filter((l) => l.reviewed_at >= cutoffIso!)
      : allLogs;

    const totalLearned = cards.filter((c) => c.reps > 0).length;
    const totalRetaining = cards.filter((c) => c.state === 2).length;
    const totalDue = cards.filter((c) => c.state > 0 && c.due <= nowIso).length;
    const totalStudySeconds = Math.round(
      filteredLogs.reduce((acc, l) => acc + (Number(l.duration_ms) || 0), 0) /
        1000
    );
    const studyStreak = computeStudyStreak(allLogs.map((l) => l.reviewed_at));

    const ratingCounts = { 1: 0, 2: 0, 3: 0, 4: 0 };
    for (const l of filteredLogs) {
      const r = l.rating as 1 | 2 | 3 | 4;
      if (ratingCounts[r] !== undefined) ratingCounts[r] += 1;
    }
    const totalRatings = filteredLogs.length;
    const ratingBreakdown = [
      {
        rating: 1,
        name: "Again (Quên)",
        count: ratingCounts[1],
        percent: totalRatings ? Math.round((ratingCounts[1] / totalRatings) * 100) : 0,
        color: "#ef4444",
      },
      {
        rating: 2,
        name: "Hard (Khó)",
        count: ratingCounts[2],
        percent: totalRatings ? Math.round((ratingCounts[2] / totalRatings) * 100) : 0,
        color: "#f59e0b",
      },
      {
        rating: 3,
        name: "Good (Tốt)",
        count: ratingCounts[3],
        percent: totalRatings ? Math.round((ratingCounts[3] / totalRatings) * 100) : 0,
        color: "#10b981",
      },
      {
        rating: 4,
        name: "Easy (Dễ)",
        count: ratingCounts[4],
        percent: totalRatings ? Math.round((ratingCounts[4] / totalRatings) * 100) : 0,
        color: "#3b82f6",
      },
    ];

    // Daily reviews + retention chart
    const todayStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    );
    const dailyMap = new Map<
      string,
      { date: string; label: string; reviews: number; retained: number; retentionRate: number }
    >();

    for (let i = chartDays - 1; i >= 0; i--) {
      const d = new Date(todayStart);
      d.setDate(d.getDate() - i);
      const key = getLocalDateKey(d);
      dailyMap.set(key, {
        date: key,
        label: `${d.getDate()}/${d.getMonth() + 1}`,
        reviews: 0,
        retained: 0,
        retentionRate: 0,
      });
    }

    for (const l of filteredLogs) {
      const key = getLocalDateKey(l.reviewed_at);
      const bucket = dailyMap.get(key);
      if (bucket) {
        bucket.reviews += 1;
        if (l.rating >= 2) bucket.retained += 1;
      }
    }

    const dailySeries = Array.from(dailyMap.values()).map((b) => ({
      ...b,
      retentionRate:
        b.reviews > 0 ? Math.round((b.retained / b.reviews) * 100) : 0,
    }));

    // Per-subject progress
    const subjectProgress = subjects.map((s) => {
      const sCards = cards.filter((c) => c.subject_id === s.id);
      const learned = sCards.filter((c) => c.reps > 0).length;
      const due = sCards.filter((c) => c.state > 0 && c.due <= nowIso).length;
      const stable = sCards.filter(
        (c) => c.state === 2 && c.stability >= 14
      ).length;
      const sLogs = filteredLogs.filter((l) => l.subject_id === s.id);
      const retention =
        sLogs.length > 0
          ? Math.round(
              (sLogs.filter((l) => l.rating >= 2).length / sLogs.length) * 100
            )
          : 0;
      return {
        id: s.id,
        code: s.code,
        name: s.name,
        color: s.color,
        exam_date: s.exam_date,
        days_until_exam: daysUntil(s.exam_date),
        totalCards: sCards.length,
        learnedCards: learned,
        newCards: sCards.filter((c) => c.state === 0).length,
        dueCards: due,
        stableCards: stable,
        progressPercent: sCards.length
          ? Math.round((learned / sCards.length) * 100)
          : 0,
        retentionRate: retention,
      };
    });

    // Frequently forgotten items (leeches)
    const itemMap = new Map(items.map((i) => [i.id, i]));
    const subjectMap = new Map(subjects.map((s) => [s.id, s]));
    const frequentlyForgotten = cards
      .filter((c) => c.lapses >= 1)
      .sort((a, b) => b.lapses - a.lapses || a.stability - b.stability)
      .slice(0, 15)
      .map((c) => {
        const item = itemMap.get(c.item_id);
        const subj = subjectMap.get(c.subject_id);
        return {
          cardId: c.id,
          itemId: c.item_id,
          externalId: item?.external_id || "",
          question: item?.question || "",
          itemType: item?.item_type || "short_answer",
          clozeIndex: c.cloze_index,
          subjectCode: subj?.code || "",
          subjectName: subj?.name || "",
          subjectColor: subj?.color || "#2563eb",
          lapses: c.lapses,
          reps: c.reps,
          stability: Math.round(c.stability * 10) / 10,
          difficulty: Math.round(c.difficulty * 10) / 10,
          due: c.due,
        };
      });

    // 14-day FSRS forecast
    const forecast14d = Array.from({ length: 14 }, (_, i) => {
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

    return NextResponse.json({
      range,
      summary: {
        totalLearned,
        totalRetaining,
        totalDue,
        totalReviewsInRange: filteredLogs.length,
        totalStudySeconds,
        studyStreak,
        overallRetention: totalRatings
          ? Math.round(
              ((totalRatings - ratingCounts[1]) / totalRatings) * 100
            )
          : 0,
      },
      ratingBreakdown,
      dailySeries,
      subjectProgress,
      frequentlyForgotten,
      forecast14d,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
