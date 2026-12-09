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
  Sparkles,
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

  // Practice mode state
  const [pendingSelection, setPendingSelection] = useState<string>("");
  const [checkedMap, setCheckedMap] = useState<Record<string, CheckedState>>({});
  const [submittingAnswer, setSubmittingAnswer] = useState(false);
  const [finishedPractice, setFinishedPractice] = useState(false);
  const questionStartRef = useRef<number>(Date.now());

  // Custom timed exam state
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
        if (d.subject) setSubjectName(`${d.subject.code} — ${d.subject.name}`);
        if (d.chapters) setChapters(d.chapters);
      })
      .catch(() => {});
  }, [subjectId]);

  // Countdown for custom_exam mode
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
        limit: String(mode === "custom_exam" || mode === "random" ? customCount : 200),
      });
      if (mode === "chapter" && chapterId !== "all") {
        qs.set("chapterId", chapterId);
      }

      const res = await fetch(`/api/quiz?${qs.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không tải được câu hỏi");

      if (!data.questions || data.questions.length === 0) {
        showToast(
          "Không có câu hỏi trắc nghiệm nào khớp với chế độ bạn chọn.",
          "info"
        );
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
      showToast(
        err instanceof Error ? err.message : "Lỗi tải câu hỏi trắc nghiệm",
        "error"
      );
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
      if (!res.ok) throw new Error(json.error || "Không kiểm tra được đáp án");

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
      showToast(
        err instanceof Error ? err.message : "Lỗi kiểm tra đáp án",
        "error"
      );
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
          customTitle: `Thi thử ngẫu nhiên (${questions.length} câu)`,
          subjectId,
          questionIds: questions.map((q) => q.id),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Nộp bài thất bại");
      setExamSummary(json);
      showToast("Đã chấm bài thi thử xong!", "success");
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

  // Setup screen
  if (!started) {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <Link
            href={`/subjects/${subjectId}`}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Quay lại {subjectName || "môn học"}
          </Link>
          <h1 className="mt-2 text-2xl font-bold tracking-tight">
            Luyện tập Trắc nghiệm
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Chọn chế độ luyện tập phù hợp. Mọi câu trả lời sai sẽ tự động được đưa vào lịch ôn Spaced Repetition (FSRS).
          </p>
        </div>

        <div className="card-surface space-y-5 p-6">
          <div className="grid gap-3 sm:grid-cols-2">
            {(
              [
                ["all", "Luyện toàn bộ câu hỏi", "Làm lần lượt tất cả câu hỏi trắc nghiệm của môn."],
                ["chapter", "Luyện theo chương", "Tập trung vào một chương cụ thể."],
                ["unseen", "Câu hỏi chưa từng làm", "Lọc các câu mới import chưa thử sức."],
                ["wrong", "Câu hỏi đã trả lời sai", "Ôn lại các câu bạn từng chọn nhầm."],
                ["random", "Luyện ngẫu nhiên", "Trộn ngẫu nhiên câu hỏi để kiểm tra phản xạ."],
                ["custom_exam", "Thi thử tùy chỉnh", "Chọn số câu & thời gian bấm giờ, nộp bài mới chấm điểm."],
              ] as const
            ).map(([m, label, desc]) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`rounded-xl border p-4 text-left transition-all ${
                  mode === m
                    ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                    : "border-border hover:bg-muted/40"
                }`}
              >
                <p className="text-sm font-semibold">{label}</p>
                <p className="mt-1 text-xs text-muted-foreground">{desc}</p>
              </button>
            ))}
          </div>

          {mode === "chapter" && (
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                Chọn chương
              </label>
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
            </div>
          )}

          {(mode === "random" || mode === "custom_exam") && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  Số lượng câu hỏi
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
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    Thời gian làm bài (phút)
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

          <div className="flex justify-end pt-2">
            <button
              onClick={startSession}
              disabled={loading}
              className="btn-primary"
            >
              {loading ? "Đang tải câu hỏi..." : "Bắt đầu luyện tập"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Custom Exam Summary Screen
  if (mode === "custom_exam" && examSummary) {
    return (
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="card-surface p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold">Kết quả bài thi thử</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {examSummary.enrolledToFsrsCount > 0
                  ? `${examSummary.enrolledToFsrsCount} câu làm sai/bỏ trống đã tự động được đưa vào lịch ôn FSRS.`
                  : "Xuất sắc! Bạn trả lời chính xác toàn bộ câu hỏi."}
              </p>
            </div>
            <div className="flex gap-2">
              <button onClick={() => setStarted(false)} className="btn-secondary">
                <RotateCcw className="h-4 w-4" />
                Làm đề mới
              </button>
              <Link href={`/subjects/${subjectId}`} className="btn-primary">
                Về trang môn học
              </Link>
            </div>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-4">
            <div className="rounded-xl bg-muted/50 p-4 text-center">
              <p className="text-xs text-muted-foreground">Điểm tỷ lệ</p>
              <p className="mt-1 text-2xl font-bold text-primary">
                {examSummary.attempt.score_percent}%
              </p>
            </div>
            <div className="rounded-xl bg-emerald-50 p-4 text-center dark:bg-emerald-950/40">
              <p className="text-xs text-emerald-700 dark:text-emerald-300">Số câu đúng</p>
              <p className="mt-1 text-2xl font-bold text-emerald-600">
                {examSummary.attempt.correct_count}
              </p>
            </div>
            <div className="rounded-xl bg-red-50 p-4 text-center dark:bg-red-950/40">
              <p className="text-xs text-red-700 dark:text-red-300">Số câu sai</p>
              <p className="mt-1 text-2xl font-bold text-red-600">
                {examSummary.attempt.wrong_count}
              </p>
            </div>
            <div className="rounded-xl bg-muted/50 p-4 text-center">
              <p className="text-xs text-muted-foreground">Chưa chọn</p>
              <p className="mt-1 text-2xl font-bold">
                {examSummary.attempt.unanswered_count}
              </p>
            </div>
          </div>

          {/* Chapter breakdown */}
          <div className="mt-5">
            <h3 className="text-sm font-semibold">Kết quả theo từng chương</h3>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {examSummary.chapterBreakdown.map((ch) => (
                <div
                  key={ch.chapterName}
                  className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs"
                >
                  <span className="font-medium">{ch.chapterName}</span>
                  <span>
                    <strong className="text-emerald-600">{ch.correct}</strong> /{" "}
                    {ch.total} đúng ({Math.round((ch.correct / ch.total) * 100)}%)
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Review answers */}
        <div className="space-y-3">
          {examSummary.results.map((r, i) => (
            <div key={r.itemId} className="card-surface p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-semibold">
                  Câu {i + 1}: {r.question}
                </p>
                {r.isCorrect ? (
                  <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                    Đúng
                  </span>
                ) : (
                  <span className="shrink-0 rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-700">
                    {r.isUnanswered ? "Bỏ trống" : "Sai"} • Đã thêm FSRS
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
          ))}
        </div>
      </div>
    );
  }

  // Practice mode summary screen
  if (mode !== "custom_exam" && finishedPractice) {
    const entries = Object.values(checkedMap);
    const totalChecked = entries.length;
    const correct = entries.filter((e) => e.isCorrect).length;
    const wrong = totalChecked - correct;
    const accuracy = totalChecked ? Math.round((correct / totalChecked) * 100) : 0;

    const chapterStats = new Map<
      string,
      { name: string; total: number; correct: number }
    >();
    questions.forEach((q) => {
      const checked = checkedMap[q.id];
      if (!checked) return;
      const chName = q.chapter?.name || "Chưa phân chương";
      const st = chapterStats.get(chName) || { name: chName, total: 0, correct: 0 };
      st.total += 1;
      if (checked.isCorrect) st.correct += 1;
      chapterStats.set(chName, st);
    });

    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="card-surface p-6 text-center">
          <h1 className="text-xl font-bold">Hoàn thành phiên luyện tập!</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {wrong > 0
              ? `${wrong} câu làm sai đã được tự động đưa vào lịch ôn FSRS để bạn ghi nhớ chắc hơn.`
              : "Tuyệt vời! Bạn đã trả lời đúng tất cả các câu đã làm."}
          </p>

          <div className="mt-6 grid grid-cols-3 gap-3">
            <div className="rounded-xl bg-emerald-50 p-4 dark:bg-emerald-950/40">
              <p className="text-xs text-emerald-700 dark:text-emerald-300">Đúng</p>
              <p className="mt-1 text-2xl font-bold text-emerald-600">{correct}</p>
            </div>
            <div className="rounded-xl bg-red-50 p-4 dark:bg-red-950/40">
              <p className="text-xs text-red-700 dark:text-red-300">Sai</p>
              <p className="mt-1 text-2xl font-bold text-red-600">{wrong}</p>
            </div>
            <div className="rounded-xl bg-muted/60 p-4">
              <p className="text-xs text-muted-foreground">Tỷ lệ chính xác</p>
              <p className="mt-1 text-2xl font-bold text-primary">{accuracy}%</p>
            </div>
          </div>

          {chapterStats.size > 0 && (
            <div className="mt-6 text-left">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Kết quả theo từng chương
              </h3>
              <div className="mt-2 space-y-2">
                {Array.from(chapterStats.values()).map((c) => (
                  <div
                    key={c.name}
                    className="flex items-center justify-between rounded-lg border border-border px-3.5 py-2 text-sm"
                  >
                    <span>{c.name}</span>
                    <span className="font-semibold">
                      {c.correct}/{c.total} (
                      {Math.round((c.correct / c.total) * 100)}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="mt-6 flex justify-center gap-3">
            <button
              onClick={() => {
                setStarted(false);
                setFinishedPractice(false);
              }}
              className="btn-secondary"
            >
              <RotateCcw className="h-4 w-4" />
              Chọn chế độ khác
            </button>
            <Link href={`/subjects/${subjectId}`} className="btn-primary">
              Về trang môn học
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Active Custom Exam Mode
  if (mode === "custom_exam" && currentQuestion) {
    const answeredCount = Object.keys(examAnswers).length;
    return (
      <div className="space-y-4">
        <div className="card-surface flex flex-wrap items-center justify-between gap-3 px-5 py-3">
          <div>
            <p className="text-sm font-semibold">
              Thi thử tùy chỉnh ({questions.length} câu)
            </p>
            <p className="text-xs text-muted-foreground">
              Đã chọn: {answeredCount}/{questions.length} câu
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
              onClick={() => setConfirmSubmitOpen(true)}
              disabled={examSubmitting}
              className="btn-primary text-xs"
            >
              <Send className="h-3.5 w-3.5" />
              Nộp bài
            </button>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="card-surface space-y-5 p-6 lg:col-span-8">
            <div className="flex items-center justify-between">
              <span className="rounded bg-muted px-2.5 py-1 text-xs font-semibold">
                Câu {currentIndex + 1} / {questions.length}
              </span>
              <button
                type="button"
                onClick={() =>
                  setFlagged((p) => ({
                    ...p,
                    [currentQuestion.id]: !p[currentQuestion.id],
                  }))
                }
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-medium ${
                  flagged[currentQuestion.id]
                    ? "border-amber-400 bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
                    : "border-border text-muted-foreground hover:bg-muted"
                }`}
              >
                <Flag className="h-3.5 w-3.5" />
                {flagged[currentQuestion.id] ? "Đã đánh dấu" : "Đánh dấu xem lại"}
              </button>
            </div>

            <p className="text-base font-medium leading-relaxed">
              {currentQuestion.question}
            </p>

            <div className="space-y-2.5">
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
                      className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left text-sm transition-all ${
                        isSelected
                          ? "border-primary bg-primary/10 font-medium"
                          : "border-border hover:bg-muted/40"
                      }`}
                    >
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-semibold ${
                          isSelected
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
                onClick={() => goToIndex(Math.max(0, currentIndex - 1))}
                disabled={currentIndex === 0}
                className="btn-secondary text-xs"
              >
                <ChevronLeft className="h-4 w-4" />
                Câu trước
              </button>
              <button
                onClick={() =>
                  goToIndex(Math.min(questions.length - 1, currentIndex + 1))
                }
                disabled={currentIndex === questions.length - 1}
                className="btn-secondary text-xs"
              >
                Câu tiếp theo
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="card-surface p-4 lg:col-span-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Danh sách câu hỏi
            </h3>
            <div className="mt-3 grid grid-cols-5 gap-2">
              {questions.map((q, idx) => {
                const isCurr = idx === currentIndex;
                const isAns = Boolean(examAnswers[q.id]);
                const isFlag = Boolean(flagged[q.id]);
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => goToIndex(idx)}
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
          </div>
        </div>

        <ConfirmDialog
          open={confirmSubmitOpen}
          title="Xác nhận nộp bài thi thử?"
          description={`Bạn đã trả lời ${answeredCount}/${questions.length} câu. Sau khi nộp bài, hệ thống sẽ chấm điểm và đưa các câu sai vào lịch ôn FSRS.`}
          confirmLabel="Nộp bài ngay"
          danger={false}
          loading={examSubmitting}
          onConfirm={handleSubmitCustomExam}
          onCancel={() => setConfirmSubmitOpen(false)}
        />
      </div>
    );
  }

  // Standard Practice Mode (Immediate check + green/red + explanation)
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={() => setStarted(false)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Đổi chế độ luyện tập
        </button>
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span>
            Câu{" "}
            <strong className="text-foreground">
              {currentIndex + 1}/{questions.length}
            </strong>
          </span>
          <button
            onClick={() => setFinishedPractice(true)}
            className="btn-secondary px-3 py-1 text-xs"
          >
            Kết thúc & Xem tổng kết
          </button>
        </div>
      </div>

      {/* Progress bar */}
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className="h-full bg-primary transition-all"
          style={{
            width: `${((currentIndex + 1) / Math.max(1, questions.length)) * 100}%`,
          }}
        />
      </div>

      {currentQuestion && (
        <div className="card-surface space-y-5 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="rounded bg-muted px-2 py-0.5 font-mono font-semibold text-foreground">
              {currentQuestion.external_id}
            </span>
            {currentQuestion.chapter && (
              <span>{currentQuestion.chapter.name}</span>
            )}
          </div>

          <p className="text-base font-medium leading-relaxed">
            {currentQuestion.question}
          </p>

          <div className="space-y-2.5">
            {currentQuestion.options &&
              Object.entries(currentQuestion.options).map(([key, text]) => {
                const locked = Boolean(currentChecked);
                const isSelected = locked
                  ? currentChecked!.selected === key
                  : pendingSelection === key;
                const isCorrectOpt = locked && currentChecked!.correctAnswer === key;
                const isWrongSelected =
                  locked && isSelected && !currentChecked!.isCorrect;

                let style = "border-border hover:bg-muted/40";
                if (locked) {
                  if (isCorrectOpt) {
                    style =
                      "border-emerald-500 bg-emerald-50 text-emerald-950 dark:bg-emerald-950/50 dark:text-emerald-100";
                  } else if (isWrongSelected) {
                    style =
                      "border-red-500 bg-red-50 text-red-950 dark:bg-red-950/50 dark:text-red-100";
                  } else {
                    style = "border-border opacity-60";
                  }
                } else if (isSelected) {
                  style = "border-primary bg-primary/10 font-medium";
                }

                return (
                  <button
                    key={key}
                    type="button"
                    disabled={locked}
                    onClick={() => setPendingSelection(key)}
                    className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left text-sm transition-all ${style}`}
                  >
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-semibold ${
                        isCorrectOpt
                          ? "bg-emerald-600 text-white"
                          : isWrongSelected
                          ? "bg-red-600 text-white"
                          : isSelected
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {key}
                    </span>
                    <span className="flex-1 pt-0.5">{text}</span>
                    {isCorrectOpt && (
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                    )}
                    {isWrongSelected && (
                      <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                    )}
                  </button>
                );
              })}
          </div>

          {!currentChecked ? (
            <div className="flex justify-end pt-2">
              <button
                onClick={handleCheckAnswer}
                disabled={!pendingSelection || submittingAnswer}
                className="btn-primary"
              >
                {submittingAnswer ? "Đang kiểm tra..." : "Kiểm tra đáp án"}
              </button>
            </div>
          ) : (
            <div className="space-y-3 rounded-xl border border-border bg-muted/40 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p
                  className={`text-sm font-semibold ${
                    currentChecked.isCorrect
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-red-600 dark:text-red-400"
                  }`}
                >
                  {currentChecked.isCorrect
                    ? "Chính xác!"
                    : `Chưa đúng — Đáp án chính xác là ${currentChecked.correctAnswer}`}
                </p>
                {currentChecked.enrolledToFsrs && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-medium text-blue-800 dark:bg-blue-950 dark:text-blue-200">
                    <Sparkles className="h-3 w-3" />
                    Đã tự động thêm vào lịch ôn FSRS
                  </span>
                )}
              </div>
              <div className="text-sm leading-relaxed text-muted-foreground">
                <strong className="text-foreground">Giải thích: </strong>
                {currentChecked.explanation || "(Chưa có giải thích bổ sung)"}
              </div>
            </div>
          )}

          {/* Prev / Next */}
          <div className="flex items-center justify-between border-t border-border pt-4">
            <button
              onClick={() => goToIndex(Math.max(0, currentIndex - 1))}
              disabled={currentIndex === 0}
              className="btn-secondary text-xs"
            >
              <ChevronLeft className="h-4 w-4" />
              Câu trước
            </button>

            {currentIndex === questions.length - 1 ? (
              <button
                onClick={() => setFinishedPractice(true)}
                className="btn-primary text-xs"
              >
                Xem tổng kết phiên
              </button>
            ) : (
              <button
                onClick={() => goToIndex(currentIndex + 1)}
                className="btn-primary text-xs"
              >
                Câu tiếp theo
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
    <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-muted" />}>
      <QuizPageContent />
    </Suspense>
  );
}
