import {
  Card,
  createEmptyCard,
  fsrs,
  generatorParameters,
  Grade,
  Rating,
  State,
} from "ts-fsrs";
import type { FsrsCardRow, FsrsRatingValue, RatingPreview } from "@/types/study";

export function createFsrsScheduler(desiredRetention = 0.9) {
  const clamped = Math.min(0.97, Math.max(0.7, desiredRetention || 0.9));
  const params = generatorParameters({
    request_retention: clamped,
    enable_fuzz: true,
    enable_short_term: true,
  });
  return fsrs(params);
}

export function rowToFsrsCard(row: FsrsCardRow): Card {
  if (row.reps === 0 && row.state === 0) {
    return createEmptyCard(new Date(row.due || row.created_at));
  }
  return {
    due: new Date(row.due),
    stability: Number(row.stability) || 0,
    difficulty: Number(row.difficulty) || 0,
    elapsed_days: Number(row.elapsed_days) || 0,
    scheduled_days: Number(row.scheduled_days) || 0,
    learning_steps: Number(row.learning_steps) || 0,
    reps: Number(row.reps) || 0,
    lapses: Number(row.lapses) || 0,
    state: (row.state as State) ?? State.New,
    last_review: row.last_review ? new Date(row.last_review) : undefined,
  };
}

export function ratingValueToGrade(rating: FsrsRatingValue): Grade {
  switch (rating) {
    case 1:
      return Rating.Again;
    case 2:
      return Rating.Hard;
    case 3:
      return Rating.Good;
    case 4:
      return Rating.Easy;
  }
}

export function computeFsrsReview(
  row: FsrsCardRow,
  rating: FsrsRatingValue,
  desiredRetention = 0.9,
  now = new Date()
) {
  const scheduler = createFsrsScheduler(desiredRetention);
  const card = rowToFsrsCard(row);
  const grade = ratingValueToGrade(rating);
  const record = scheduler.next(card, now, grade);

  return {
    nextCard: {
      state: record.card.state as number,
      due: record.card.due.toISOString(),
      stability: record.card.stability,
      difficulty: record.card.difficulty,
      elapsed_days: record.card.elapsed_days,
      scheduled_days: record.card.scheduled_days,
      learning_steps: record.card.learning_steps,
      reps: record.card.reps,
      lapses: record.card.lapses,
      first_learned_at: row.first_learned_at ?? now.toISOString(),
      last_review: now.toISOString(),
      enrolled: true,
      updated_at: now.toISOString(),
    },
    log: {
      rating,
      state: record.log.state as number,
      due: record.log.due.toISOString(),
      stability: record.log.stability,
      difficulty: record.log.difficulty,
      elapsed_days: record.log.elapsed_days,
      last_elapsed_days: record.log.last_elapsed_days,
      scheduled_days: record.log.scheduled_days,
    },
  };
}

export function previewFsrsRatings(
  row: FsrsCardRow,
  desiredRetention = 0.9,
  now = new Date()
): RatingPreview[] {
  const scheduler = createFsrsScheduler(desiredRetention);
  const card = rowToFsrsCard(row);
  const labels: Record<FsrsRatingValue, string> = {
    1: "Again",
    2: "Hard",
    3: "Good",
    4: "Easy",
  };

  return ([1, 2, 3, 4] as FsrsRatingValue[]).map((r) => {
    const res = scheduler.next(card, now, ratingValueToGrade(r));
    return {
      rating: r,
      label: labels[r],
      intervalText: formatInterval(now, res.card.due),
      due: res.card.due.toISOString(),
    };
  });
}

export function getCardRetrievability(
  row: FsrsCardRow,
  desiredRetention = 0.9,
  now = new Date()
): number {
  if (row.state === 0 || row.reps === 0 || row.stability <= 0) return 0;
  const scheduler = createFsrsScheduler(desiredRetention);
  const card = rowToFsrsCard(row);
  const r = scheduler.get_retrievability(card, now, false);
  return typeof r === "number" && Number.isFinite(r) ? r : 0;
}

export function formatInterval(from: Date, to: Date): string {
  const diffMs = Math.max(0, to.getTime() - from.getTime());
  const diffMin = Math.round(diffMs / 60000);
  if (diffMin < 1) return "< 1 phút";
  if (diffMin < 60) return `${diffMin} phút`;
  const diffHours = Math.round(diffMin / 60);
  if (diffHours < 24) return `${diffHours} giờ`;
  const diffDays = Math.round(diffMs / 86400000);
  if (diffDays < 30) return `${diffDays} ngày`;
  const diffMonths = Math.round(diffDays / 30);
  if (diffMonths < 12) return `${diffMonths} tháng`;
  const diffYears = (diffDays / 365).toFixed(1);
  return `${diffYears} năm`;
}
