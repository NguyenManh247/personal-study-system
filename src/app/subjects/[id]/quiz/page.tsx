"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  XCircle,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Clock,
  Flag,
  Send,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useToast } from "@/components/ui/ToastProvider";
import type { Chapter, StudyItem } from "@/types/study";

type QuizMode =
  | "all"
  | "chapter"
  | "unseen"
  | "wrong"
  | "random"
  | "custom_exam";

interface CheckedState {
  selected: string;
  isCorrect: boolean;
  correctAnswer: string;
  explanation: string;
  enrolledToFsrs: boolean;
}

function QuizPageContent() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const subjectId = params.id;
  const { showToast } = useToast();

  const initialMode = (searchParams.get("mode") as QuizMode) || "all";
  const initialChapterId = searchParams.get("chapterId") || "all";

  const [subjectName, setSubjectName] = useState("");
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [mode, setMode] = useState<QuizMode>(initialMode);
  const [chapterId, setChapterId] = useState(initialChapterId);
  const [customCount, setCustomCount] = useState(30);
  const [customMinutes, setCustomMinutes] = useState(40);

  const [started, setStarted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [questions, setQuestions] = useState<StudyItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);

  const [pendingSelection, setPendingSelection] = useState<string>("");
  const [checkedMap, setCheckedMap] = useState<Record<string, CheckedState>>({});
  const [submittingAnswer, setSubmittingAnswer] = useState(false);
  const [finishedPractice, setFinishedPractice] = useState(false);
  const questionStartRef = useRef<number>(Date.now());

  const [examAnswers, setExamAnswers] = useState<Record<string, string>>({});
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [examSubmitting, setExamSubmitting] = useState(false);
  const [examSummary, setExamSummary] = useState<{
    attempt: {
      correct_count: number;
      wrong_count: number;
      unanswered_count: number;
      total_questions: number;
      score_percent: number;
    };
    chapterBreakdown: Array<{
      chapterName: string;
      total: number;
      correct: number;
      wrong: number;
    }>;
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
    enrolledToFsrsCount: number;
  } | null>(null);
  const examStartTimeRef = useRef<number>(Date.now());

  useEffect(() => {
    fetch(`/api/subjects/${subjectId}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.subject) setSubjectName(d.subject.name);
        if (d.chapters) setChapters(d.chapters);
      })
      .catch(() => {});
  }, [subjectId]);

  useEffect(() => {
    if (!started || mode !== "custom_exam" || examSummary || remainingSeconds <= 0)
      return;
    const t = setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(t);
          handleSubmitCustomExam();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [started, mode, examSummary, remainingSeconds]);

  const startSession = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        subjectId,
        mode,
        limit: String(
          mode === "custom_exam" || mode === "random" ? customCount : 200
        ),
      });
      if (mode === "chapter" && chapterId !== "all") {
        qs.set("chapterId", chapterId);
      }

      const res = await fetch(`/api/quiz?${qs.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      if (!data.questions || data.questions.length === 0) {
        showToast("Không có câu hỏi phù hợp.", "info");
        return;
      }

      setQuestions(data.questions);
      setCurrentIndex(0);
      setPendingSelection("");
      setCheckedMap({});
      setFinishedPractice(false);
      setExamAnswers({});
      setFlagged({});
      setExamSummary(null);
      questionStartRef.current = Date.now();
      examStartTimeRef.current = Date.now();
      if (mode === "custom_exam") {
        setRemainingSeconds(customMinutes * 60);
      }
      setStarted(true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Lỗi tải câu hỏi", "error");
    } finally {
      setLoading(false);
    }
  };

  const currentQuestion = questions[currentIndex];
  const currentChecked = currentQuestion
    ? checkedMap[currentQuestion.id]
    : undefined;

  const handleCheckAnswer = async () => {
    if (!currentQuestion || !pendingSelection || currentChecked) return;
    setSubmittingAnswer(true);
    try {
      const durationMs = Date.now() - questionStartRef.current;
      const res = await fetch("/api/quiz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemId: currentQuestion.id,
          selectedOption: pendingSelection,
          durationMs,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);

      setCheckedMap((prev) => ({
        ...prev,
        [currentQuestion.id]: {
          selected: pendingSelection,
          isCorrect: json.isCorrect,
          correctAnswer: json.correctAnswer,
          explanation: json.explanation || "",
          enrolledToFsrs: Boolean(json.enrolledToFsrs),
        },
      }));
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Lỗi", "error");
    } finally {
      setSubmittingAnswer(false);
    }
  };

  const goToIndex = (idx: number) => {
    setCurrentIndex(idx);
    setPendingSelection("");
    questionStartRef.current = Date.now();
  };

  const handleSubmitCustomExam = async () => {
    if (examSubmitting) return;
    setExamSubmitting(true);
    setConfirmSubmitOpen(false);
    try {
      const durationSeconds = Math.round(
        (Date.now() - examStartTimeRef.current) / 1000
      );
      const res = await fetch("/api/mock-exams/custom/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          answers: examAnswers,
          durationSeconds,
          customTitle: `Đề ngẫu nhiên (${questions.length} câu)`,
          subjectId,
          questionIds: questions.map((q) => q.id),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setExamSummary(json);
      showToast("Đã chấm xong.", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Lỗi nộp bài", "error");
    } finally {
      setExamSubmitting(false);
    }
  };

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  if (!started) {
    return (
      <div className="mx-auto max-w-2xl space-y-5">
        <div>
          <Link
            href={`/subjects/${subjectId}`}
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {subjectName || "Môn học"}
          </Link>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">
            Trắc nghiệm
          </h1>
        </div>

        <div className="card-surface space-y-5 p-5">
          <div className="grid gap-2.5 sm:grid-cols-2">
            {(
              [
                ["all", "Toàn bộ câu hỏi"],
                ["chapter", "Theo chương"],
                ["unseen", "Chưa từng làm"],
                ["wrong", "Câu đã làm sai"],
                ["random", "Ngẫu nhiên"],
                ["custom_exam", "Thi thử bấm giờ"],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`rounded-xl border px-4 py-3 text-left text-sm font-medium transition-all ${
                  mode === m
                    ? "border-brand-cyan bg-brand-cyan/10 text-brand-deep dark:text-brand-ice"
                    : "border-border hover:bg-muted/40"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {mode === "chapter" && (
            <select
              value={chapterId}
              onChange={(e) => setChapterId(e.target.value)}
              className="input-field"
            >
              <option value="all">Tất cả chương</option>
              {chapters.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.name}
                </option>
              ))}
            </select>
          )}

          {(mode === "random" || mode === "custom_exam") && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-muted-foreground">
                  Số câu
                </label>
                <input
                  type="number"
                  min={5}
                  max={200}
                  value={customCount}
                  onChange={(e) => setCustomCount(Number(e.target.value))}
                  className="input-field"
                />
              </div>
              {mode === "custom_exam" && (
                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">
                    Thời gian (phút)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={180}
                    value={customMinutes}
                    onChange={(e) => setCustomMinutes(Number(e.target.value))}
                    className="input-field"
                  />
                </div>
              )}
            </div>
          )}

          <button
            onClick={startSession}
            disabled={loading}
            className="btn-primary w-full"
          >
            {loading ? "Đang tải..." : "Bắt đầu"}
          </button>
        </div>
      </div>
    );
  }

  if (mode === "custom_exam" && examSummary) {
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="card-surface p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-xl font-bold">
              Kết quả: {examSummary.attempt.score_percent}%
            </h1>
            <div className="flex gap-2">
              <button
                onClick={() => setStarted(false)}
                className="btn-secondary text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Làm lại
              </button>
              <Link href={`/subjects/${subjectId}`} className="btn-primary text-xs">
                Xong
              </Link>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl bg-brand-cyan/15 p-3">
              <p className="text-xl font-bold text-brand-teal dark:text-brand-ice">
                {examSummary.attempt.correct_count}
              </p>
              <p className="text-xs text-muted-foreground">Đúng</p>
            </div>
            <div className="rounded-xl bg-brand-rust/10 p-3">
              <p className="text-xl font-bold text-brand-rust">
                {examSummary.attempt.wrong_count +
                  examSummary.attempt.unanswered_count}
              </p>
              <p className="text-xs text-muted-foreground">Sai / Bỏ</p>
            </div>
            <div className="rounded-xl bg-muted/50 p-3">
              <p className="text-xl font-bold">
                {examSummary.enrolledToFsrsCount}
              </p>
              <p className="text-xs text-muted-foreground">Đã vào FSRS</p>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          {examSummary.results.map((r, i) => (
            <div key={r.itemId} className="card-surface p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-medium">
                  {i + 1}. {r.question}
                </p>
                <span
                  className={`shrink-0 rounded-lg px-2 py-0.5 text-xs font-semibold ${
                    r.isCorrect
                      ? "bg-brand-cyan/15 text-brand-teal dark:text-brand-ice"
                      : "bg-brand-rust/15 text-brand-rust"
                  }`}
                >
                  {r.isCorrect ? "Đúng" : `Đáp án ${r.correct}`}
                </span>
              </div>
              {r.explanation && (
                <p className="mt-2 text-xs text-muted-foreground">
                  {r.explanation}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (mode !== "custom_exam" && finishedPractice) {
    const entries = Object.values(checkedMap);
    const correct = entries.filter((e) => e.isCorrect).length;
    const wrong = entries.length - correct;
    const accuracy = entries.length
      ? Math.round((correct / entries.length) * 100)
      : 0;

    return (
      <div className="mx-auto max-w-md">
        <div className="card-surface p-6 text-center">
          <h1 className="text-xl font-bold">{accuracy}% chính xác</h1>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-brand-cyan/15 p-3">
              <p className="text-xl font-bold text-brand-teal dark:text-brand-ice">
                {correct}
              </p>
              <p className="text-xs text-muted-foreground">Đúng</p>
            </div>
            <div className="rounded-xl bg-brand-rust/10 p-3">
              <p className="text-xl font-bold text-brand-rust">{wrong}</p>
              <p className="text-xs text-muted-foreground">Sai (vào FSRS)</p>
            </div>
          </div>
          <div className="mt-6 flex justify-center gap-2">
            <button
              onClick={() => {
                setStarted(false);
                setFinishedPractice(false);
              }}
              className="btn-secondary text-xs"
            >
              Đổi chế độ
            </button>
            <Link href={`/subjects/${subjectId}`} className="btn-primary text-xs">
              Về môn học
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (mode === "custom_exam" && currentQuestion) {
    const answeredCount = Object.keys(examAnswers).length;
    return (
      <div className="space-y-4">
        <div className="card-surface flex items-center justify-between gap-3 px-4 py-3">
          <span className="text-xs font-medium text-muted-foreground">
            {answeredCount}/{questions.length} câu
          </span>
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
              onClick={() => setConfirmSubmitOpen(true)}
              className="btn-primary px-3 py-1.5 text-xs"
            >
              <Send className="h-3.5 w-3.5" />
              Nộp
            </button>
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-12">
          <div className="card-surface space-y-4 p-6 lg:col-span-8">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground">
                Câu {currentIndex + 1}/{questions.length}
              </span>
              <button
                type="button"
                onClick={() =>
                  setFlagged((p) => ({
                    ...p,
                    [currentQuestion.id]: !p[currentQuestion.id],
                  }))
                }
                className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                  flagged[currentQuestion.id]
                    ? "bg-brand-rust/15 text-brand-rust"
                    : "text-muted-foreground hover:bg-muted"
                }`}
              >
                <Flag className="inline h-3.5 w-3.5 mr-1" />
                Đánh dấu
              </button>
            </div>

            <p className="text-base font-medium leading-relaxed">
              {currentQuestion.question}
            </p>

            <div className="space-y-2">
              {currentQuestion.options &&
                Object.entries(currentQuestion.options).map(([key, text]) => {
                  const isSelected = examAnswers[currentQuestion.id] === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() =>
                        setExamAnswers((p) => ({
                          ...p,
                          [currentQuestion.id]: key,
                        }))
                      }
                      className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left text-sm ${
                        isSelected
                          ? "border-brand-cyan bg-brand-cyan/15 font-medium"
                          : "border-border hover:bg-muted/40"
                      }`}
                    >
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-semibold ${
                          isSelected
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
                onClick={() => goToIndex(Math.max(0, currentIndex - 1))}
                disabled={currentIndex === 0}
                className="btn-secondary text-xs"
              >
                <ChevronLeft className="h-4 w-4" />
                Trước
              </button>
              <button
                onClick={() =>
                  goToIndex(Math.min(questions.length - 1, currentIndex + 1))
                }
                disabled={currentIndex === questions.length - 1}
                className="btn-primary text-xs"
              >
                Tiếp
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="card-surface p-4 lg:col-span-4">
            <div className="grid grid-cols-5 gap-2">
              {questions.map((q, idx) => {
                const isCurr = idx === currentIndex;
                const isAns = Boolean(examAnswers[q.id]);
                const isFlag = Boolean(flagged[q.id]);
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => goToIndex(idx)}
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
          open={confirmSubmitOpen}
          title="Nộp bài?"
          description={`Đã chọn ${answeredCount}/${questions.length} câu.`}
          confirmLabel="Nộp bài"
          danger={false}
          loading={examSubmitting}
          onConfirm={handleSubmitCustomExam}
          onCancel={() => setConfirmSubmitOpen(false)}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between text-xs">
        <button
          onClick={() => setStarted(false)}
          className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Chế độ
        </button>
        <div className="flex items-center gap-3">
          <span className="font-medium">
            {currentIndex + 1}/{questions.length}
          </span>
          <button
            onClick={() => setFinishedPractice(true)}
            className="btn-secondary px-2.5 py-1 text-xs"
          >
            Kết thúc
          </button>
        </div>
      </div>

      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full bg-brand-cyan transition-all"
          style={{
            width: `${((currentIndex + 1) / Math.max(1, questions.length)) * 100}%`,
          }}
        />
      </div>

      {currentQuestion && (
        <div className="card-surface space-y-5 p-6">
          <p className="text-base font-medium leading-relaxed">
            {currentQuestion.question}
          </p>

          <div className="space-y-2">
            {currentQuestion.options &&
              Object.entries(currentQuestion.options).map(([key, text]) => {
                const locked = Boolean(currentChecked);
                const isSelected = locked
                  ? currentChecked!.selected === key
                  : pendingSelection === key;
                const isCorrectOpt =
                  locked && currentChecked!.correctAnswer === key;
                const isWrongSelected =
                  locked && isSelected && !currentChecked!.isCorrect;

                let style = "border-border hover:bg-muted/40";
                if (locked) {
                  if (isCorrectOpt) {
                    style =
                      "border-brand-cyan bg-brand-cyan/15 font-medium";
                  } else if (isWrongSelected) {
                    style =
                      "border-brand-rust bg-brand-rust/10 text-brand-rust";
                  } else {
                    style = "border-border opacity-55";
                  }
                } else if (isSelected) {
                  style =
                    "border-brand-teal bg-brand-ice/30 font-medium dark:bg-brand-teal/40";
                }

                return (
                  <button
                    key={key}
                    type="button"
                    disabled={locked}
                    onClick={() => setPendingSelection(key)}
                    className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left text-sm ${style}`}
                  >
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-semibold ${
                        isCorrectOpt
                          ? "bg-brand-cyan text-brand-deep"
                          : isWrongSelected
                          ? "bg-brand-rust text-white"
                          : isSelected
                          ? "bg-brand-teal text-white"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {key}
                    </span>
                    <span className="flex-1 pt-0.5">{text}</span>
                    {isCorrectOpt && (
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-brand-cyan" />
                    )}
                    {isWrongSelected && (
                      <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-brand-rust" />
                    )}
                  </button>
                );
              })}
          </div>

          {!currentChecked ? (
            <button
              onClick={handleCheckAnswer}
              disabled={!pendingSelection || submittingAnswer}
              className="btn-primary w-full"
            >
              {submittingAnswer ? "Đang chấm..." : "Kiểm tra"}
            </button>
          ) : (
            <div className="rounded-xl bg-muted/40 p-4 text-xs leading-relaxed">
              <p
                className={`font-semibold ${
                  currentChecked.isCorrect ? "text-brand-cyan" : "text-brand-rust"
                }`}
              >
                {currentChecked.isCorrect
                  ? "Chính xác"
                  : `Đáp án: ${currentChecked.correctAnswer} · Đã lưu FSRS`}
              </p>
              {currentChecked.explanation && (
                <p className="mt-1.5 text-muted-foreground">
                  {currentChecked.explanation}
                </p>
              )}
            </div>
          )}

          <div className="flex justify-between border-t border-border pt-4">
            <button
              onClick={() => goToIndex(Math.max(0, currentIndex - 1))}
              disabled={currentIndex === 0}
              className="btn-secondary text-xs"
            >
              <ChevronLeft className="h-4 w-4" />
              Trước
            </button>

            {currentIndex === questions.length - 1 ? (
              <button
                onClick={() => setFinishedPractice(true)}
                className="btn-primary text-xs"
              >
                Tổng kết
              </button>
            ) : (
              <button
                onClick={() => goToIndex(currentIndex + 1)}
                className="btn-primary text-xs"
              >
                Tiếp
                <ChevronRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function SubjectQuizPage() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-muted" />}>
      <QuizPageContent />
    </Suspense>
  );
}
