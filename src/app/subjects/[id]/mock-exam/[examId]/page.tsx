"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Clock,
  Flag,
  Send,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Play,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useToast } from "@/components/ui/ToastProvider";
import { formatDateVN, formatDuration } from "@/lib/utils";
import type { MockExam, MockExamAttempt, StudyItem } from "@/types/study";

interface SubmittedResult {
  attempt: MockExamAttempt;
  results: Array<{
    itemId: string;
    externalId: string;
    question: string;
    options: Record<string, string> | null;
    selected: string;
    correct: string;
    isCorrect: boolean;
    isUnanswered: boolean;
    explanation: string;
    chapterName: string;
  }>;
  chapterBreakdown: Array<{
    chapterName: string;
    total: number;
    correct: number;
    wrong: number;
  }>;
  enrolledToFsrsCount: number;
}

export default function MockExamRunnerPage() {
  const params = useParams<{ id: string; examId: string }>();
  const subjectId = params.id;
  const examId = params.examId;
  const { showToast } = useToast();

  const [exam, setExam] = useState<MockExam | null>(null);
  const [questions, setQuestions] = useState<StudyItem[]>([]);
  const [pastAttempts, setPastAttempts] = useState<MockExamAttempt[]>([]);
  const [loading, setLoading] = useState(true);

  const [inProgress, setInProgress] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<SubmittedResult | null>(null);
  const [reviewFilter, setReviewFilter] = useState<"all" | "wrong">("wrong");
  const startTimeRef = useRef<number>(Date.now());

  useEffect(() => {
    fetch(`/api/mock-exams/${examId}`, { cache: "no-store" })
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (!ok) throw new Error(d.error);
        setExam(d.exam);
        setQuestions(d.questions || []);
        setPastAttempts(d.attempts || []);
      })
      .catch((err) => showToast(err instanceof Error ? err.message : "Lỗi", "error"))
      .finally(() => setLoading(false));
  }, [examId]);

  useEffect(() => {
    if (!inProgress || submitted || remainingSeconds <= 0) return;
    const t = setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(t);
          handleSubmit();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [inProgress, submitted, remainingSeconds]);

  const startExam = () => {
    if (!exam) return;
    setAnswers({});
    setFlagged({});
    setCurrentIndex(0);
    setSubmitted(null);
    setRemainingSeconds((exam.duration_minutes || 60) * 60);
    startTimeRef.current = Date.now();
    setInProgress(true);
  };

  const handleSubmit = async () => {
    if (submitting || !exam) return;
    setSubmitting(true);
    setConfirmOpen(false);
    try {
      const durationSeconds = Math.round(
        (Date.now() - startTimeRef.current) / 1000
      );
      const res = await fetch(`/api/mock-exams/${exam.id}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers, durationSeconds }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setSubmitted(json);
      setInProgress(false);
      setPastAttempts((prev) => [json.attempt, ...prev]);
      showToast("Đã chấm bài.", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Lỗi nộp bài", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  if (loading) {
    return <div className="h-64 animate-pulse rounded-2xl bg-muted" />;
  }

  if (!exam) {
    return (
      <div className="card-surface p-6 text-sm text-muted-foreground">
        Không tìm thấy đề thi.
      </div>
    );
  }

  if (submitted) {
    const visibleResults =
      reviewFilter === "wrong"
        ? submitted.results.filter((r) => !r.isCorrect)
        : submitted.results;

    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="card-surface p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold">{exam.title}</h1>
              <p className="text-xs text-muted-foreground">
                {formatDuration(submitted.attempt.duration_seconds)}
              </p>
            </div>
            <div className="flex gap-2">
              <button onClick={startExam} className="btn-secondary text-xs">
                <RotateCcw className="h-3.5 w-3.5" />
                Thi lại
              </button>
              <Link
                href={`/review?subjectId=${subjectId}`}
                className="btn-primary text-xs"
              >
                Ôn câu sai (FSRS)
              </Link>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
            <div className="rounded-xl bg-muted/50 p-3">
              <p className="text-xl font-bold text-brand-teal dark:text-brand-ice">
                {submitted.attempt.score_percent}%
              </p>
              <p className="text-xs text-muted-foreground">Điểm</p>
            </div>
            <div className="rounded-xl bg-brand-cyan/15 p-3">
              <p className="text-xl font-bold text-brand-cyan">
                {submitted.attempt.correct_count}/{submitted.attempt.total_questions}
              </p>
              <p className="text-xs text-muted-foreground">Đúng</p>
            </div>
            <div className="rounded-xl bg-brand-rust/10 p-3">
              <p className="text-xl font-bold text-brand-rust">
                {submitted.attempt.wrong_count}
              </p>
              <p className="text-xs text-muted-foreground">Sai</p>
            </div>
            <div className="rounded-xl bg-brand-ice/40 p-3 dark:bg-brand-teal/40">
              <p className="text-xl font-bold">
                {submitted.enrolledToFsrsCount}
              </p>
              <p className="text-xs text-muted-foreground">Vào FSRS</p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Chi tiết</h2>
          <div className="inline-flex rounded-xl border border-border bg-card p-0.5 text-xs">
            <button
              onClick={() => setReviewFilter("wrong")}
              className={`rounded-lg px-3 py-1 font-medium ${
                reviewFilter === "wrong"
                  ? "bg-brand-teal text-white"
                  : "text-muted-foreground"
              }`}
            >
              Câu sai ({submitted.results.filter((r) => !r.isCorrect).length})
            </button>
            <button
              onClick={() => setReviewFilter("all")}
              className={`rounded-lg px-3 py-1 font-medium ${
                reviewFilter === "all"
                  ? "bg-brand-teal text-white"
                  : "text-muted-foreground"
              }`}
            >
              Tất cả ({submitted.results.length})
            </button>
          </div>
        </div>

        <div className="space-y-3">
          {visibleResults.map((r) => {
            const idx = submitted.results.findIndex((x) => x.itemId === r.itemId);
            return (
              <div key={r.itemId} className="card-surface p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-medium">
                    {idx + 1}. {r.question}
                  </p>
                  <span
                    className={`shrink-0 rounded-lg px-2 py-0.5 text-xs font-semibold ${
                      r.isCorrect
                        ? "bg-brand-cyan/15 text-brand-teal dark:text-brand-ice"
                        : "bg-brand-rust/15 text-brand-rust"
                    }`}
                  >
                    {r.isCorrect
                      ? "Đúng"
                      : `${r.selected || "—"} → ${r.correct}`}
                  </span>
                </div>
                {r.options && (
                  <div className="mt-2.5 grid gap-1.5 text-xs sm:grid-cols-2">
                    {Object.entries(r.options).map(([k, v]) => (
                      <div
                        key={k}
                        className={`rounded-lg border px-2.5 py-1.5 ${
                          k === r.correct
                            ? "border-brand-cyan bg-brand-cyan/15 font-medium"
                            : k === r.selected && !r.isCorrect
                            ? "border-brand-rust bg-brand-rust/10 text-brand-rust"
                            : "border-border text-muted-foreground"
                        }`}
                      >
                        <strong>{k}.</strong> {v}
                      </div>
                    ))}
                  </div>
                )}
                {r.explanation && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    {r.explanation}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (!inProgress) {
    return (
      <div className="mx-auto max-w-xl space-y-5">
        <Link
          href={`/subjects/${subjectId}`}
          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Quay lại
        </Link>

        <div className="card-surface p-6">
          <h1 className="text-xl font-bold">{exam.title}</h1>
          <div className="mt-4 flex items-center gap-4 text-sm text-muted-foreground">
            <span>{questions.length} câu</span>
            <span>·</span>
            <span>{exam.duration_minutes} phút</span>
            <span>·</span>
            <span className="text-brand-cyan">Tự lưu câu sai FSRS</span>
          </div>
          <button
            onClick={startExam}
            disabled={questions.length === 0}
            className="btn-primary mt-6 w-full py-2.5"
          >
            <Play className="h-4 w-4" />
            Bắt đầu thi
          </button>
        </div>

        {pastAttempts.length > 0 && (
          <div className="card-surface p-5">
            <h2 className="text-sm font-semibold">Lịch sử thi</h2>
            <div className="mt-3 space-y-2">
              {pastAttempts.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between rounded-xl border border-border px-3.5 py-2 text-xs"
                >
                  <span className="font-semibold">
                    {a.score_percent}% ({a.correct_count}/{a.total_questions})
                  </span>
                  <span className="text-muted-foreground">
                    {formatDateVN(a.completed_at)} ·{" "}
                    {formatDuration(a.duration_seconds)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  const currentQ = questions[currentIndex];
  const answeredCount = Object.keys(answers).length;

  return (
    <div className="space-y-4">
      <div className="card-surface sticky top-2 z-20 flex items-center justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{exam.title}</p>
          <p className="text-xs text-muted-foreground">
            {answeredCount}/{questions.length} câu
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-mono text-sm font-semibold ${
              remainingSeconds < 300
                ? "bg-brand-rust/15 text-brand-rust"
                : "bg-muted"
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            {formatTimer(remainingSeconds)}
          </span>
          <button
            onClick={() => setConfirmOpen(true)}
            disabled={submitting}
            className="btn-primary px-3 py-1.5 text-xs"
          >
            <Send className="h-3.5 w-3.5" />
            Nộp
          </button>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {currentQ && (
          <div className="card-surface space-y-4 p-6 lg:col-span-8">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground">
                Câu {currentIndex + 1}/{questions.length}
              </span>
              <button
                type="button"
                onClick={() =>
                  setFlagged((p) => ({ ...p, [currentQ.id]: !p[currentQ.id] }))
                }
                className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                  flagged[currentQ.id]
                    ? "bg-brand-rust/15 text-brand-rust"
                    : "text-muted-foreground hover:bg-muted"
                }`}
              >
                <Flag className="mr-1 inline h-3.5 w-3.5" />
                Đánh dấu
              </button>
            </div>

            <p className="text-base font-medium leading-relaxed">
              {currentQ.question}
            </p>

            <div className="space-y-2">
              {currentQ.options &&
                Object.entries(currentQ.options).map(([key, text]) => {
                  const selected = answers[currentQ.id] === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() =>
                        setAnswers((p) => ({ ...p, [currentQ.id]: key }))
                      }
                      className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left text-sm ${
                        selected
                          ? "border-brand-cyan bg-brand-cyan/15 font-medium"
                          : "border-border hover:bg-muted/40"
                      }`}
                    >
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-semibold ${
                          selected
                            ? "bg-brand-teal text-white"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {key}
                      </span>
                      <span className="pt-0.5">{text}</span>
                    </button>
                  );
                })}
            </div>

            <div className="flex justify-between pt-2">
              <button
                onClick={() => setCurrentIndex(Math.max(0, currentIndex - 1))}
                disabled={currentIndex === 0}
                className="btn-secondary text-xs"
              >
                <ChevronLeft className="h-4 w-4" />
                Trước
              </button>
              <button
                onClick={() =>
                  setCurrentIndex(
                    Math.min(questions.length - 1, currentIndex + 1)
                  )
                }
                disabled={currentIndex === questions.length - 1}
                className="btn-primary text-xs"
              >
                Tiếp
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        <div className="card-surface p-4 lg:col-span-4">
          <div className="grid grid-cols-5 gap-2">
            {questions.map((q, idx) => {
              const isCurr = idx === currentIndex;
              const isAns = Boolean(answers[q.id]);
              const isFlag = Boolean(flagged[q.id]);
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setCurrentIndex(idx)}
                  className={`relative rounded-lg border py-2 text-xs font-semibold ${
                    isCurr
                      ? "border-brand-teal bg-brand-teal text-white"
                      : isAns
                      ? "border-brand-cyan/60 bg-brand-cyan/15 text-brand-deep dark:text-brand-ice"
                      : "border-border hover:bg-muted"
                  }`}
                >
                  {idx + 1}
                  {isFlag && (
                    <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-brand-rust" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Nộp bài thi?"
        description={`Đã chọn ${answeredCount}/${questions.length} câu.`}
        confirmLabel="Nộp bài"
        danger={false}
        loading={submitting}
        onConfirm={handleSubmit}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
