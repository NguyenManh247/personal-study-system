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
  Sparkles,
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
  const [reviewFilter, setReviewFilter] = useState<"all" | "wrong">("all");
  const startTimeRef = useRef<number>(Date.now());

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/mock-exams/${examId}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Không tải được đề thi");
        setExam(data.exam);
        setQuestions(data.questions || []);
        setPastAttempts(data.attempts || []);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : "Lỗi tải đề thi thử",
          "error"
        );
      } finally {
        setLoading(false);
      }
    };
    load();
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
      if (!res.ok) throw new Error(json.error || "Nộp bài thất bại");
      setSubmitted(json);
      setInProgress(false);
      setPastAttempts((prev) => [json.attempt, ...prev]);
      showToast("Đã chấm bài thi thử xong!", "success");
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
    return <div className="h-64 animate-pulse rounded-xl bg-muted" />;
  }

  if (!exam) {
    return (
      <div className="card-surface p-6 text-sm text-muted-foreground">
        Không tìm thấy bộ đề thi thử.{" "}
        <Link href={`/subjects/${subjectId}`} className="text-primary underline">
          Quay lại môn học
        </Link>
      </div>
    );
  }

  // Submitted Result Screen
  if (submitted) {
    const visibleResults =
      reviewFilter === "wrong"
        ? submitted.results.filter((r) => !r.isCorrect)
        : submitted.results;

    return (
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="card-surface p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <span className="rounded bg-muted px-2 py-0.5 text-xs font-semibold">
                {exam.external_id}
              </span>
              <h1 className="mt-2 text-xl font-bold">{exam.title}</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Thời gian làm bài: {formatDuration(submitted.attempt.duration_seconds)}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={startExam} className="btn-secondary text-xs">
                <RotateCcw className="h-4 w-4" />
                Thi lại đề này
              </button>
              <Link
                href={`/review?subjectId=${subjectId}`}
                className="btn-primary text-xs"
              >
                <Sparkles className="h-4 w-4" />
                Ôn câu sai theo FSRS
              </Link>
            </div>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-4">
            <div className="rounded-xl bg-muted/50 p-4 text-center">
              <p className="text-xs text-muted-foreground">Điểm tổng</p>
              <p className="mt-1 text-2xl font-bold text-primary">
                {submitted.attempt.score_percent}%
              </p>
            </div>
            <div className="rounded-xl bg-emerald-50 p-4 text-center dark:bg-emerald-950/40">
              <p className="text-xs text-emerald-700 dark:text-emerald-300">Đúng</p>
              <p className="mt-1 text-2xl font-bold text-emerald-600">
                {submitted.attempt.correct_count}/{submitted.attempt.total_questions}
              </p>
            </div>
            <div className="rounded-xl bg-red-50 p-4 text-center dark:bg-red-950/40">
              <p className="text-xs text-red-700 dark:text-red-300">Sai</p>
              <p className="mt-1 text-2xl font-bold text-red-600">
                {submitted.attempt.wrong_count}
              </p>
            </div>
            <div className="rounded-xl bg-blue-50 p-4 text-center dark:bg-blue-950/40">
              <p className="text-xs text-blue-700 dark:text-blue-300">Đã thêm vào FSRS</p>
              <p className="mt-1 text-2xl font-bold text-blue-600">
                {submitted.enrolledToFsrsCount} câu
              </p>
            </div>
          </div>

          {submitted.chapterBreakdown.length > 0 && (
            <div className="mt-5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Phân tích theo chương
              </h3>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {submitted.chapterBreakdown.map((ch) => (
                  <div
                    key={ch.chapterName}
                    className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs"
                  >
                    <span className="font-medium">{ch.chapterName}</span>
                    <span>
                      <strong className="text-emerald-600">{ch.correct}</strong>/
                      {ch.total} ({Math.round((ch.correct / ch.total) * 100)}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Review filter */}
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Chi tiết đáp án & giải thích</h2>
          <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
            <button
              onClick={() => setReviewFilter("all")}
              className={`rounded-md px-3 py-1 font-medium ${
                reviewFilter === "all"
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground"
              }`}
            >
              Tất cả ({submitted.results.length})
            </button>
            <button
              onClick={() => setReviewFilter("wrong")}
              className={`rounded-md px-3 py-1 font-medium ${
                reviewFilter === "wrong"
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground"
              }`}
            >
              Chỉ câu sai/bỏ trống (
              {submitted.results.filter((r) => !r.isCorrect).length})
            </button>
          </div>
        </div>

        <div className="space-y-3">
          {visibleResults.map((r) => {
            const idx = submitted.results.findIndex((x) => x.itemId === r.itemId);
            return (
              <div key={r.itemId} className="card-surface p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold">
                    Câu {idx + 1}: {r.question}
                  </p>
                  {r.isCorrect ? (
                    <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                      Đúng
                    </span>
                  ) : (
                    <span className="shrink-0 rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-700">
                      {r.isUnanswered ? "Bỏ trống" : `Bạn chọn ${r.selected}`} • Đáp án {r.correct}
                    </span>
                  )}
                </div>
                {r.options && (
                  <div className="mt-2.5 grid gap-1.5 text-xs sm:grid-cols-2">
                    {Object.entries(r.options).map(([k, v]) => (
                      <div
                        key={k}
                        className={`rounded-lg border px-3 py-2 ${
                          k === r.correct
                            ? "border-emerald-500 bg-emerald-50 font-medium text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
                            : k === r.selected && !r.isCorrect
                            ? "border-red-500 bg-red-50 text-red-900 dark:bg-red-950/40 dark:text-red-200"
                            : "border-border text-muted-foreground"
                        }`}
                      >
                        <strong>{k}.</strong> {v}
                      </div>
                    ))}
                  </div>
                )}
                {r.explanation && (
                  <p className="mt-2.5 rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                    <strong className="text-foreground">Giải thích:</strong>{" "}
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

  // Pre-start Overview Screen
  if (!inProgress) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <Link
          href={`/subjects/${subjectId}`}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Quay lại môn học
        </Link>

        <div className="card-surface p-6">
          <span className="rounded bg-muted px-2 py-0.5 text-xs font-semibold">
            {exam.external_id}
          </span>
          <h1 className="mt-2 text-2xl font-bold">{exam.title}</h1>
          {exam.description && (
            <p className="mt-1 text-sm text-muted-foreground">
              {exam.description}
            </p>
          )}

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-muted/50 p-3.5">
              <p className="text-xs text-muted-foreground">Số câu hỏi</p>
              <p className="mt-1 text-lg font-bold">{questions.length} câu</p>
            </div>
            <div className="rounded-xl bg-muted/50 p-3.5">
              <p className="text-xs text-muted-foreground">Thời gian</p>
              <p className="mt-1 text-lg font-bold">
                {exam.duration_minutes} phút
              </p>
            </div>
            <div className="rounded-xl bg-muted/50 p-3.5 col-span-2 sm:col-span-1">
              <p className="text-xs text-muted-foreground">Cơ chế FSRS</p>
              <p className="mt-1 text-sm font-semibold text-primary">
                Tự lưu câu sai
              </p>
            </div>
          </div>

          <button
            onClick={startExam}
            disabled={questions.length === 0}
            className="btn-primary mt-6 w-full py-3"
          >
            <Play className="h-4 w-4" />
            Bắt đầu làm đề thi thử
          </button>
        </div>

        {pastAttempts.length > 0 && (
          <div className="card-surface p-5">
            <h2 className="text-sm font-semibold">Lịch sử các lần thi trước</h2>
            <div className="mt-3 space-y-2">
              {pastAttempts.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between rounded-lg border border-border px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-semibold">
                      {a.score_percent}% ({a.correct_count}/{a.total_questions} đúng)
                    </p>
                    <p className="text-muted-foreground">
                      {formatDateVN(a.completed_at)} • Làm trong{" "}
                      {formatDuration(a.duration_seconds)}
                    </p>
                  </div>
                  <span className="text-red-600 dark:text-red-400">
                    {a.wrong_count + a.unanswered_count} câu sai/bỏ
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // Active Exam Runner
  const currentQ = questions[currentIndex];
  const answeredCount = Object.keys(answers).length;

  return (
    <div className="space-y-4">
      <div className="card-surface sticky top-16 z-20 flex flex-wrap items-center justify-between gap-3 px-5 py-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{exam.title}</p>
          <p className="text-xs text-muted-foreground">
            Đã làm: {answeredCount}/{questions.length} câu
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-sm font-semibold ${
              remainingSeconds < 300
                ? "border-red-400 bg-red-50 text-red-700 dark:bg-red-950"
                : "border-border bg-muted/40"
            }`}
          >
            <Clock className="h-4 w-4" />
            {formatTimer(remainingSeconds)}
          </div>
          <button
            onClick={() => setConfirmOpen(true)}
            disabled={submitting}
            className="btn-primary text-xs"
          >
            <Send className="h-3.5 w-3.5" />
            Nộp bài
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Question Card */}
        {currentQ && (
          <div className="card-surface space-y-5 p-6 lg:col-span-8">
            <div className="flex items-center justify-between">
              <span className="rounded bg-muted px-2.5 py-1 text-xs font-semibold">
                Câu {currentIndex + 1} / {questions.length}
              </span>
              <button
                type="button"
                onClick={() =>
                  setFlagged((p) => ({ ...p, [currentQ.id]: !p[currentQ.id] }))
                }
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-medium ${
                  flagged[currentQ.id]
                    ? "border-amber-400 bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
                    : "border-border text-muted-foreground hover:bg-muted"
                }`}
              >
                <Flag className="h-3.5 w-3.5" />
                {flagged[currentQ.id] ? "Đã đánh dấu" : "Đánh dấu xem lại"}
              </button>
            </div>

            <p className="text-base font-medium leading-relaxed">
              {currentQ.question}
            </p>

            <div className="space-y-2.5">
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
                      className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left text-sm transition-all ${
                        selected
                          ? "border-primary bg-primary/10 font-medium"
                          : "border-border hover:bg-muted/40"
                      }`}
                    >
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-semibold ${
                          selected
                            ? "bg-primary text-primary-foreground"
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

            <div className="flex items-center justify-between border-t border-border pt-4">
              <button
                onClick={() => setCurrentIndex(Math.max(0, currentIndex - 1))}
                disabled={currentIndex === 0}
                className="btn-secondary text-xs"
              >
                <ChevronLeft className="h-4 w-4" />
                Câu trước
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
                Câu tiếp theo
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Navigator Grid (ideal for 50 questions) */}
        <div className="card-surface p-4 lg:col-span-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Bảng câu hỏi ({questions.length})
            </h3>
            <span className="text-[11px] text-muted-foreground">
              Chưa làm: {questions.length - answeredCount}
            </span>
          </div>
          <div className="mt-3 grid grid-cols-5 gap-2">
            {questions.map((q, idx) => {
              const isCurr = idx === currentIndex;
              const isAns = Boolean(answers[q.id]);
              const isFlag = Boolean(flagged[q.id]);
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setCurrentIndex(idx)}
                  className={`relative rounded-lg border py-2 text-xs font-semibold transition-colors ${
                    isCurr
                      ? "border-primary bg-primary text-primary-foreground"
                      : isAns
                      ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
                      : "border-border hover:bg-muted"
                  }`}
                >
                  {idx + 1}
                  {isFlag && (
                    <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-amber-500" />
                  )}
                </button>
              );
            })}
          </div>
          <div className="mt-4 flex flex-wrap gap-3 border-t border-border pt-3 text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500/40 border border-emerald-500" />
              Đã chọn
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-primary" />
              Đang xem
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-500" />
              Đánh dấu
            </span>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Xác nhận nộp bài thi thử?"
        description={`Bạn đã chọn ${answeredCount}/${questions.length} câu hỏi. Sau khi nộp, hệ thống sẽ chấm điểm, hiển thị giải thích và tự động thêm các câu làm sai vào lịch ôn FSRS.`}
        confirmLabel="Nộp bài & Chấm điểm"
        danger={false}
        loading={submitting}
        onConfirm={handleSubmit}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
