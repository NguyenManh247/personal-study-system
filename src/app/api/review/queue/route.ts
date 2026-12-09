import { NextResponse } from "next/server";
import { guardApiRequest, handleApiError } from "@/lib/api-helpers";
import { previewFsrsRatings } from "@/lib/fsrs";
import { getSupabaseAdmin } from "@/lib/supabase";
import { daysUntil } from "@/lib/utils";
import type { FsrsCardRow } from "@/types/study";

export async function GET(req: Request) {
  const guard = await guardApiRequest();
  if (guard) return guard;

  try {
    const { searchParams } = new URL(req.url);
    const subjectId = searchParams.get("subjectId");
    const mode = searchParams.get("mode") || "all"; // 'due' | 'new' | 'all' | 'weak'

    const sb = getSupabaseAdmin();
    const now = new Date();
    const nowIso = now.toISOString();
    const todayStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    ).toISOString();

    const [settingsRes, todayLogsRes, subjectsRes] = await Promise.all([
      sb.from("user_settings").select("*").eq("id", 1).maybeSingle(),
      sb
        .from("review_logs")
        .select("id, state, source")
        .gte("reviewed_at", todayStart)
        .eq("source", "fsrs"),
      sb.from("subjects").select("id, code, name, color, exam_date"),
    ]);

    const settings = settingsRes.data || {
      desired_retention: 0.9,
      max_new_per_day: 20,
      max_reviews_per_day: 100,
    };

    const todayLogs = todayLogsRes.data || [];
    const newDoneToday = todayLogs.filter((l) => l.state === 0).length;
    const reviewsDoneToday = todayLogs.filter((l) => l.state > 0).length;

    const remainingNewAllowance = Math.max(
      0,
      settings.max_new_per_day - newDoneToday
    );
    const remainingReviewAllowance = Math.max(
      0,
      settings.max_reviews_per_day - reviewsDoneToday
    );

    let cardQuery = sb
      .from("fsrs_cards")
      .select(
        "*, item:study_items(*, chapter:chapters(id, name)), subject:subjects(id, code, name, color, exam_date)"
      )
      .eq("enrolled", true);

    if (subjectId && subjectId !== "all") {
      cardQuery = cardQuery.eq("subject_id", subjectId);
    }

    const { data: rawCards, error: cardsErr } = await cardQuery;
    if (cardsErr) throw cardsErr;

    const allCards = (rawCards || []) as Array<
      FsrsCardRow & {
        subject?: {
          id: string;
          code: string;
          name: string;
          color: string;
          exam_date: string | null;
        };
      }
    >;

    // Priority helper: Exam proximity is a non-destructive ordering layer (never alters FSRS dates)
    const examUrgencyBoost = (examDate: string | null | undefined) => {
      const days = daysUntil(examDate);
      if (days === null || days < 0) return 0;
      if (days <= 7) return 3;
      if (days <= 14) return 2;
      if (days <= 30) return 1;
      return 0;
    };

    const duePool = allCards
      .filter((c) => c.state > 0 && c.due <= nowIso)
      .sort((a, b) => {
        // Relearning / Learning first, then exam urgency, then most overdue
        const stateOrder = (s: number) => (s === 3 ? 0 : s === 1 ? 1 : 2);
        const sDiff = stateOrder(a.state) - stateOrder(b.state);
        if (sDiff !== 0) return sDiff;
        const eDiff =
          examUrgencyBoost(b.subject?.exam_date) -
          examUrgencyBoost(a.subject?.exam_date);
        if (eDiff !== 0) return eDiff;
        return new Date(a.due).getTime() - new Date(b.due).getTime();
      });

    const newPool = allCards
      .filter((c) => c.state === 0)
      .sort((a, b) => {
        const eDiff =
          examUrgencyBoost(b.subject?.exam_date) -
          examUrgencyBoost(a.subject?.exam_date);
        if (eDiff !== 0) return eDiff;
        return (
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        );
      });

    const weakPool = allCards
      .filter((c) => c.lapses >= 1)
      .sort((a, b) => b.lapses - a.lapses);

    let selected: typeof allCards = [];
    if (mode === "due") {
      selected = duePool.slice(0, remainingReviewAllowance);
    } else if (mode === "new") {
      selected = newPool.slice(0, remainingNewAllowance);
    } else if (mode === "weak") {
      selected = weakPool.slice(0, 50);
    } else {
      selected = [
        ...duePool.slice(0, remainingReviewAllowance),
        ...newPool.slice(0, remainingNewAllowance),
      ];
    }

    // Attach real ts-fsrs interval previews for Again/Hard/Good/Easy
    const queue = selected.map((card) => ({
      ...card,
      ratingPreviews: previewFsrsRatings(card, settings.desired_retention, now),
    }));

    // Per-subject breakdown for the Today Review overview
    const subjects = subjectsRes.data || [];
    const bySubject = subjects.map((s) => {
      const sCards = allCards.filter((c) => c.subject_id === s.id);
      return {
        ...s,
        dueCount: sCards.filter((c) => c.state > 0 && c.due <= nowIso).length,
        newCount: sCards.filter((c) => c.state === 0).length,
        weakCount: sCards.filter((c) => c.lapses >= 1).length,
      };
    });

    return NextResponse.json({
      queue,
      counts: {
        dueTotal: duePool.length,
        newTotal: newPool.length,
        weakTotal: weakPool.length,
        dueAllowed: Math.min(duePool.length, remainingReviewAllowance),
        newAllowed: Math.min(newPool.length, remainingNewAllowance),
        newDoneToday,
        reviewsDoneToday,
        maxNewPerDay: settings.max_new_per_day,
        maxReviewsPerDay: settings.max_reviews_per_day,
      },
      bySubject,
      settings,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
