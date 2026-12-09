"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CalendarClock, CheckCircle2, RefreshCw, Upload } from "lucide-react";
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

  const loadQueue = async (targetSubject = subjectId, targetMode = mode) => {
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
      if (!qRes.ok) throw new Error(qJson.error);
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
      showToast(err instanceof Error ? err.message : "Lỗi tải thẻ", "error");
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
      if (!res.ok) throw new Error(json.error);

      setCompletedCount((c) => c + 1);
      setSessionRatings((prev) => ({
        ...prev,
        [rating]: (prev[rating] || 0) + 1,
      }));

      setQueue((prev) => {
        const rest = prev.slice(1);
        if (rating === 1) {
          return [...rest, { ...currentCard, ...json.card }];
        }
        return rest;
      });
      cardStartRef.current = Date.now();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Lỗi lưu", "error");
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
    <div className="mx-auto max-w-3xl space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Ôn hôm nay</h1>
        {data && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>
              Ôn: <strong className="text-foreground">{data.counts.reviewsDoneToday}/{data.counts.maxReviewsPerDay}</strong>
            </span>
            <span>·</span>
            <span>
              Mới: <strong className="text-foreground">{data.counts.newDoneToday}/{data.counts.maxNewPerDay}</strong>
            </span>
          </div>
        )}
      </div>

      {/* Compact Filter Bar */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["all", `Tổng hợp (${(data?.counts.dueAllowed || 0) + (data?.counts.newAllowed || 0)})`],
              ["due", `Đến hạn (${data?.counts.dueTotal || 0})`],
              ["new", `Mới (${data?.counts.newTotal || 0})`],
              ["weak", `Hay quên (${data?.counts.weakTotal || 0})`],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`rounded-xl px-3 py-1.5 text-xs font-medium transition-colors ${
                mode === m
                  ? "bg-brand-teal text-white dark:bg-brand-cyan dark:text-brand-deep"
                  : "border border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <select
          value={subjectId}
          onChange={(e) => setSubjectId(e.target.value)}
          className="input-field sm:w-52"
        >
          <option value="all">Tất cả môn</option>
          {(data?.bySubject || []).map((s) => (
            <option key={s.id} value={s.id}>
              {s.code} ({s.dueCount}/{s.newCount})
            </option>
          ))}
        </select>
      </div>

      {/* Slim Progress */}
      {!loading && (completedCount > 0 || totalRemaining > 0) && (
        <div className="flex items-center gap-3">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full bg-brand-cyan transition-all"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <span className="text-xs text-muted-foreground">
            {completedCount}/{completedCount + totalRemaining}
          </span>
        </div>
      )}

      {loading ? (
        <div className="h-72 animate-pulse rounded-2xl bg-muted" />
      ) : currentCard ? (
        <ActiveRecallCard
          card={currentCard}
          aiAvailable={aiAvailable}
          submitting={submitting}
          onRate={handleRate}
        />
      ) : completedCount > 0 ? (
        <div className="card-surface p-8 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-brand-cyan" />
          <h2 className="mt-3 text-lg font-bold">Hoàn thành phiên ôn!</h2>
          <div className="mx-auto mt-4 grid max-w-xs grid-cols-4 gap-2 text-xs">
            <div className="rounded-xl bg-brand-rust/10 p-2 text-brand-rust">
              <p className="font-bold">{sessionRatings[1]}</p>
              <p>Again</p>
            </div>
            <div className="rounded-xl bg-amber-500/10 p-2 text-amber-700 dark:text-amber-300">
              <p className="font-bold">{sessionRatings[2]}</p>
              <p>Hard</p>
            </div>
            <div className="rounded-xl bg-brand-cyan/15 p-2 text-brand-teal dark:text-brand-ice">
              <p className="font-bold">{sessionRatings[3]}</p>
              <p>Good</p>
            </div>
            <div className="rounded-xl bg-brand-ice/40 p-2 text-brand-deep dark:bg-brand-teal/50 dark:text-brand-ice">
              <p className="font-bold">{sessionRatings[4]}</p>
              <p>Easy</p>
            </div>
          </div>
          <div className="mt-6 flex justify-center gap-2.5">
            <button
              onClick={() => loadQueue(subjectId, mode)}
              className="btn-secondary text-xs"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Làm mới
            </button>
            <Link href="/" className="btn-primary text-xs">
              Tổng quan
            </Link>
          </div>
        </div>
      ) : (
        <div className="card-surface p-10 text-center">
          <CalendarClock className="mx-auto h-8 w-8 text-muted-foreground" />
          <p className="mt-3 text-sm font-medium">Không còn thẻ cần ôn</p>
          <div className="mt-4 flex justify-center gap-2">
            <Link href="/library?tab=import" className="btn-primary text-xs">
              <Upload className="h-3.5 w-3.5" />
              Import câu hỏi
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ReviewPage() {
  return (
    <Suspense fallback={<div className="h-72 animate-pulse rounded-2xl bg-muted" />}>
      <ReviewContent />
    </Suspense>
  );
}
