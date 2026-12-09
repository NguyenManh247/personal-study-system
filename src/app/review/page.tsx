"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  CalendarClock,
  CheckCircle2,
  RefreshCw,
  Upload,
} from "lucide-react";
import {
  ActiveRecallCard,
  ReviewQueueCard,
} from "@/components/study/ActiveRecallCard";
import { useToast } from "@/components/ui/ToastProvider";
import type { FsrsRatingValue } from "@/types/study";

interface QueueResponse {
  queue: ReviewQueueCard[];
  counts: {
    dueTotal: number;
    newTotal: number;
    weakTotal: number;
    dueAllowed: number;
    newAllowed: number;
    newDoneToday: number;
    reviewsDoneToday: number;
    maxNewPerDay: number;
    maxReviewsPerDay: number;
  };
  bySubject: Array<{
    id: string;
    code: string;
    name: string;
    color: string;
    dueCount: number;
    newCount: number;
    weakCount: number;
  }>;
}

function ReviewContent() {
  const searchParams = useSearchParams();
  const { showToast } = useToast();

  const [subjectId, setSubjectId] = useState(
    searchParams.get("subjectId") || "all"
  );
  const [mode, setMode] = useState<"all" | "due" | "new" | "weak">(
    (searchParams.get("mode") as "all" | "due" | "new" | "weak") || "all"
  );

  const [data, setData] = useState<QueueResponse | null>(null);
  const [queue, setQueue] = useState<ReviewQueueCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [completedCount, setCompletedCount] = useState(0);
  const [sessionRatings, setSessionRatings] = useState<Record<number, number>>({
    1: 0,
    2: 0,
    3: 0,
    4: 0,
  });
  const [aiAvailable, setAiAvailable] = useState(false);
  const cardStartRef = useRef<number>(Date.now());

  const loadQueue = async (
    targetSubject = subjectId,
    targetMode = mode
  ) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        subjectId: targetSubject,
        mode: targetMode,
      });
      const [qRes, hRes] = await Promise.all([
        fetch(`/api/review/queue?${qs.toString()}`, { cache: "no-store" }),
        fetch("/api/health", { cache: "no-store" }),
      ]);
      const qJson = await qRes.json();
      if (!qRes.ok) throw new Error(qJson.error || "Không tải được hàng đợi ôn tập");
      setData(qJson);
      setQueue(qJson.queue || []);
      setCompletedCount(0);
      setSessionRatings({ 1: 0, 2: 0, 3: 0, 4: 0 });
      cardStartRef.current = Date.now();

      if (hRes.ok) {
        const hJson = await hRes.json();
        setAiAvailable(
          Boolean(hJson.aiProviders?.gemini || hJson.aiProviders?.openai)
        );
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Lỗi tải hàng đợi ôn tập",
        "error"
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadQueue(subjectId, mode);
  }, [subjectId, mode]);

  const currentCard = queue[0] || null;

  const handleRate = async (rating: FsrsRatingValue) => {
    if (!currentCard || submitting) return;
    setSubmitting(true);
    try {
      const durationMs = Date.now() - cardStartRef.current;
      const res = await fetch("/api/review/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cardId: currentCard.id,
          rating,
          durationMs,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Lưu đánh giá thất bại");

      setCompletedCount((c) => c + 1);
      setSessionRatings((prev) => ({
        ...prev,
        [rating]: (prev[rating] || 0) + 1,
      }));

      // Advance queue; if rated Again (1), push card to the end of this session for reinforcement
      setQueue((prev) => {
        const rest = prev.slice(1);
        if (rating === 1) {
          const updatedCard: ReviewQueueCard = {
            ...currentCard,
            ...json.card,
          };
          return [...rest, updatedCard];
        }
        return rest;
      });
      cardStartRef.current = Date.now();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Lỗi lưu đánh giá FSRS",
        "error"
      );
    } finally {
      setSubmitting(false);
    }
  };

  const totalRemaining = queue.length;
  const progressPercent =
    completedCount + totalRemaining > 0
      ? Math.round((completedCount / (completedCount + totalRemaining)) * 100)
      : 100;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Ôn tập hôm nay</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Active Recall kết hợp thuật toán FSRS tự động tối ưu khoảng thời gian ghi nhớ.
          </p>
        </div>
        {data && (
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-lg border border-border bg-card px-3 py-1.5">
              Ôn hôm nay:{" "}
              <strong>
                {data.counts.reviewsDoneToday}/{data.counts.maxReviewsPerDay}
              </strong>
            </span>
            <span className="rounded-lg border border-border bg-card px-3 py-1.5">
              Mới hôm nay:{" "}
              <strong>
                {data.counts.newDoneToday}/{data.counts.maxNewPerDay}
              </strong>
            </span>
          </div>
        )}
      </div>

      {/* Filter Bar */}
      <div className="card-surface flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["all", `Tổng hợp (${(data?.counts.dueAllowed || 0) + (data?.counts.newAllowed || 0)})`],
              ["due", `Đến hạn (${data?.counts.dueTotal || 0})`],
              ["new", `Nội dung mới (${data?.counts.newTotal || 0})`],
              ["weak", `Hay quên (${data?.counts.weakTotal || 0})`],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                mode === m
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <select
          value={subjectId}
          onChange={(e) => setSubjectId(e.target.value)}
          className="input-field sm:w-56"
        >
          <option value="all">Tất cả môn học</option>
          {(data?.bySubject || []).map((s) => (
            <option key={s.id} value={s.id}>
              {s.code} — {s.name} ({s.dueCount} đến hạn, {s.newCount} mới)
            </option>
          ))}
        </select>
      </div>

      {/* Progress bar */}
      {!loading && (completedCount > 0 || totalRemaining > 0) && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              Đã đánh giá trong phiên: <strong className="text-foreground">{completedCount}</strong>
            </span>
            <span>
              Còn lại: <strong className="text-foreground">{totalRemaining}</strong> thẻ
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full bg-primary transition-all"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      )}

      {/* Main Review Area */}
      {loading ? (
        <div className="h-80 animate-pulse rounded-xl bg-muted" />
      ) : currentCard ? (
        <ActiveRecallCard
          card={currentCard}
          aiAvailable={aiAvailable}
          submitting={submitting}
          onRate={handleRate}
        />
      ) : completedCount > 0 ? (
        <div className="card-surface p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-xl font-bold">
            Xuất sắc! Bạn đã hoàn thành phiên ôn tập
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Bạn đã hoàn thành {completedCount} lượt đánh giá FSRS. Hệ thống đã tự động lập lịch ôn tiếp theo.
          </p>

          <div className="mx-auto mt-5 grid max-w-md grid-cols-4 gap-2 text-xs">
            <div className="rounded-lg bg-red-50 p-2.5 dark:bg-red-950/40">
              <p className="font-semibold text-red-600">{sessionRatings[1]}</p>
              <p className="text-muted-foreground">Again</p>
            </div>
            <div className="rounded-lg bg-amber-50 p-2.5 dark:bg-amber-950/40">
              <p className="font-semibold text-amber-600">{sessionRatings[2]}</p>
              <p className="text-muted-foreground">Hard</p>
            </div>
            <div className="rounded-lg bg-emerald-50 p-2.5 dark:bg-emerald-950/40">
              <p className="font-semibold text-emerald-600">{sessionRatings[3]}</p>
              <p className="text-muted-foreground">Good</p>
            </div>
            <div className="rounded-lg bg-blue-50 p-2.5 dark:bg-blue-950/40">
              <p className="font-semibold text-blue-600">{sessionRatings[4]}</p>
              <p className="text-muted-foreground">Easy</p>
            </div>
          </div>

          <div className="mt-6 flex justify-center gap-3">
            <button
              onClick={() => loadQueue(subjectId, mode)}
              className="btn-secondary"
            >
              <RefreshCw className="h-4 w-4" />
              Kiểm tra thêm thẻ
            </button>
            <Link href="/" className="btn-primary">
              Về Dashboard
            </Link>
          </div>
        </div>
      ) : (
        <div className="card-surface p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <CalendarClock className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-base font-semibold">
            Không có thẻ nào cần ôn ở chế độ này
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            Bạn đã hoàn thành hết các thẻ đến hạn (hoặc chưa import câu hỏi cho môn đã chọn).
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <Link href="/library?tab=import" className="btn-primary text-xs">
              <Upload className="h-4 w-4" />
              Import thêm câu hỏi
            </Link>
            <Link href="/subjects" className="btn-secondary text-xs">
              Xem các môn học
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ReviewPage() {
  return (
    <Suspense fallback={<div className="h-80 animate-pulse rounded-xl bg-muted" />}>
      <ReviewContent />
    </Suspense>
  );
}
