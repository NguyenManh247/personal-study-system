"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  CalendarClock,
  Plus,
  Trash2,
  ClipboardCheck,
  FileSpreadsheet,
  Upload,
  AlertCircle,
  Play,
  Clock,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useToast } from "@/components/ui/ToastProvider";
import { formatDateVN } from "@/lib/utils";
import type { MockExam, MockExamAttempt, Subject } from "@/types/study";

interface ChapterWithStats {
  id: string;
  name: string;
  sort_order: number;
  item_count: number;
  new_count: number;
  due_count: number;
  reviewed_count: number;
}

interface WeakCardSummary {
  id: string;
  external_id: string;
  question: string;
  item_type: string;
  lapses: number;
  reps: number;
  stability: number;
  due: string;
}

interface SubjectDetailResponse {
  subject: Subject & { days_until_exam: number | null };
  stats: {
    total_items: number;
    total_cards: number;
    new_cards: number;
    due_cards: number;
    reviewed_cards: number;
    stable_cards: number;
    mcq_count: number;
    mcq_wrong_count: number;
    mcq_unseen_count: number;
    cloze_count: number;
    short_answer_count: number;
    mastery_percent: number;
  };
  chapters: ChapterWithStats[];
  weakCards: WeakCardSummary[];
  forecast7d: Array<{ date: string; label: string; count: number }>;
  mockExams: MockExam[];
  recentAttempts: MockExamAttempt[];
}

export default function SubjectDetailPage() {
  const params = useParams<{ id: string }>();
  const subjectId = params.id;
  const { showToast } = useToast();

  const [data, setData] = useState<SubjectDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const [newChapterName, setNewChapterName] = useState("");
  const [addingChapter, setAddingChapter] = useState(false);

  const [examDateInput, setExamDateInput] = useState("");
  const [examNotesInput, setExamNotesInput] = useState("");
  const [savingExamDate, setSavingExamDate] = useState(false);

  const [deleteChapterTarget, setDeleteChapterTarget] =
    useState<ChapterWithStats | null>(null);
  const [deleteExamTarget, setDeleteExamTarget] = useState<MockExam | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);

  const loadDetail = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/subjects/${subjectId}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setData(json);
      setExamDateInput(json.subject.exam_date || "");
      setExamNotesInput(json.subject.exam_notes || "");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Lỗi tải môn học",
        "error"
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (subjectId) loadDetail();
  }, [subjectId]);

  const handleAddChapter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChapterName.trim()) return;
    setAddingChapter(true);
    try {
      const res = await fetch("/api/chapters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject_id: subjectId,
          name: newChapterName.trim(),
          sort_order: (data?.chapters.length || 0) + 1,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setNewChapterName("");
      showToast("Đã thêm chương.", "success");
      await loadDetail();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Lỗi thêm chương", "error");
    } finally {
      setAddingChapter(false);
    }
  };

  const handleSaveExamSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingExamDate(true);
    try {
      const res = await fetch(`/api/subjects/${subjectId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          exam_date: examDateInput || null,
          exam_notes: examNotesInput.trim(),
        }),
      });
      if (!res.ok) throw new Error("Lưu thất bại");
      showToast("Đã lưu ngày thi.", "success");
      await loadDetail();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Lỗi", "error");
    } finally {
      setSavingExamDate(false);
    }
  };

  const handleDeleteChapter = async () => {
    if (!deleteChapterTarget) return;
    setDeleting(true);
    try {
      await fetch(`/api/chapters/${deleteChapterTarget.id}`, {
        method: "DELETE",
      });
      showToast("Đã xóa chương.", "success");
      setDeleteChapterTarget(null);
      await loadDetail();
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteMockExam = async () => {
    if (!deleteExamTarget) return;
    setDeleting(true);
    try {
      await fetch(`/api/mock-exams/${deleteExamTarget.id}`, {
        method: "DELETE",
      });
      showToast("Đã xóa đề thi thử.", "success");
      setDeleteExamTarget(null);
      await loadDetail();
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-9 w-56 animate-pulse rounded-xl bg-muted" />
        <div className="grid gap-4 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-20 animate-pulse rounded-2xl bg-muted" />
          ))}
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="card-surface p-6 text-sm text-muted-foreground">
        Không tìm thấy môn học.{" "}
        <Link href="/subjects" className="text-brand-cyan underline">
          Quay lại
        </Link>
      </div>
    );
  }

  const { subject, stats, chapters, weakCards, forecast7d, mockExams } = data;
  const isMcqSubject =
    subject.exam_format === "multiple_choice" ||
    subject.exam_format === "mixed" ||
    stats.mcq_count > 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <Link
            href="/subjects"
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Môn học
          </Link>
          <div className="mt-1 flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight">{subject.name}</h1>
            <span className="rounded-lg bg-brand-ice/40 px-2 py-0.5 text-xs font-semibold text-brand-deep dark:bg-brand-teal dark:text-brand-ice">
              {subject.code}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href={`/library?tab=import&subject=${encodeURIComponent(subject.code)}`}
            className="btn-secondary text-xs"
          >
            <Upload className="h-3.5 w-3.5" />
            Import
          </Link>
          {isMcqSubject && (
            <Link
              href={`/subjects/${subject.id}/quiz`}
              className="btn-secondary text-xs"
            >
              <ClipboardCheck className="h-3.5 w-3.5" />
              Trắc nghiệm ({stats.mcq_count})
            </Link>
          )}
          <Link
            href={`/review?subjectId=${subject.id}`}
            className="btn-primary text-xs"
          >
            <CalendarClock className="h-3.5 w-3.5" />
            Ôn FSRS ({stats.due_cards + stats.new_cards})
          </Link>
        </div>
      </div>

      {/* Compact Stat Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="card-surface p-4">
          <p className="text-xs text-muted-foreground">Câu hỏi</p>
          <p className="mt-1 text-xl font-bold">{stats.total_items}</p>
        </div>
        <Link
          href={`/review?subjectId=${subject.id}&mode=due`}
          className="card-surface p-4 transition-colors hover:border-brand-cyan/60"
        >
          <p className="text-xs text-muted-foreground">Đến hạn</p>
          <p className="mt-1 text-xl font-bold text-brand-cyan">
            {stats.due_cards}
          </p>
        </Link>
        <Link
          href={`/review?subjectId=${subject.id}&mode=new`}
          className="card-surface p-4 transition-colors hover:border-brand-cyan/60"
        >
          <p className="text-xs text-muted-foreground">Chưa học</p>
          <p className="mt-1 text-xl font-bold">{stats.new_cards}</p>
        </Link>
        <div className="card-surface p-4">
          <p className="text-xs text-muted-foreground">Ổn định</p>
          <p className="mt-1 text-xl font-bold text-brand-teal dark:text-brand-ice">
            {stats.stable_cards}{" "}
            <span className="text-xs font-normal text-muted-foreground">
              ({stats.mastery_percent}%)
            </span>
          </p>
        </div>
      </div>

      {/* Mock Exams */}
      {isMcqSubject && (
        <section className="card-surface p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <FileSpreadsheet className="h-4 w-4 text-brand-cyan" />
              Đề thi thử
            </h2>
            <div className="flex gap-2">
              <Link
                href={`/subjects/${subject.id}/quiz?mode=custom_exam`}
                className="btn-secondary px-3 py-1.5 text-xs"
              >
                Tạo đề ngẫu nhiên
              </Link>
              <Link
                href={`/library?tab=import&type=mock_exam&subject=${encodeURIComponent(
                  subject.code
                )}`}
                className="btn-primary px-3 py-1.5 text-xs"
              >
                <Upload className="h-3.5 w-3.5" />
                Import đề
              </Link>
            </div>
          </div>

          {mockExams.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-border py-6 text-center text-xs text-muted-foreground">
              Chưa có đề thi thử.
            </p>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {mockExams.map((ex) => (
                <div
                  key={ex.id}
                  className="flex flex-col justify-between rounded-xl border border-border bg-background p-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold">{ex.title}</h3>
                      <button
                        onClick={() => setDeleteExamTarget(ex)}
                        className="rounded p-1 text-muted-foreground hover:text-brand-rust"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="mt-1.5 flex items-center gap-2 text-xs text-muted-foreground">
                      <span>{ex.question_count || 0} câu</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {ex.duration_minutes}p
                      </span>
                      {ex.last_attempt && (
                        <>
                          <span>·</span>
                          <span className="font-semibold text-brand-cyan">
                            {ex.last_attempt.score_percent}%
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                  <Link
                    href={`/subjects/${subject.id}/mock-exam/${ex.id}`}
                    className="btn-primary mt-3.5 w-full py-1.5 text-xs"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Làm đề
                  </Link>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Chapters + Exam Date */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="card-surface p-5 lg:col-span-7">
          <h2 className="text-sm font-semibold">Chương học</h2>

          <form onSubmit={handleAddChapter} className="mt-3 flex gap-2">
            <input
              value={newChapterName}
              onChange={(e) => setNewChapterName(e.target.value)}
              placeholder="Thêm chương..."
              className="input-field"
            />
            <button
              type="submit"
              disabled={addingChapter || !newChapterName.trim()}
              className="btn-primary shrink-0 px-3"
            >
              <Plus className="h-4 w-4" />
            </button>
          </form>

          <div className="mt-4 space-y-2">
            {chapters.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                Chưa có chương.
              </p>
            ) : (
              chapters.map((ch) => (
                <div
                  key={ch.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border px-3.5 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{ch.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {ch.item_count} câu · {ch.due_count} đến hạn
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {isMcqSubject && (
                      <Link
                        href={`/subjects/${subject.id}/quiz?mode=chapter&chapterId=${ch.id}`}
                        className="btn-secondary px-2.5 py-1 text-xs"
                      >
                        Luyện
                      </Link>
                    )}
                    <Link
                      href={`/library?subjectId=${subject.id}&chapterId=${ch.id}`}
                      className="btn-secondary px-2.5 py-1 text-xs"
                    >
                      Kho
                    </Link>
                    <button
                      onClick={() => setDeleteChapterTarget(ch)}
                      className="rounded-lg p-1.5 text-muted-foreground hover:text-brand-rust"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <div className="space-y-6 lg:col-span-5">
          <section className="card-surface p-5">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <Calendar className="h-4 w-4 text-brand-rust" />
                Lịch thi & Dự báo 7 ngày
              </h2>
              {subject.days_until_exam !== null && (
                <span className="rounded-lg bg-brand-rust/15 px-2 py-0.5 text-xs font-semibold text-brand-rust">
                  {subject.days_until_exam > 0
                    ? `Còn ${subject.days_until_exam} ngày`
                    : subject.days_until_exam === 0
                    ? "Hôm nay"
                    : "Đã thi"}
                </span>
              )}
            </div>

            <form onSubmit={handleSaveExamSchedule} className="mt-3 flex gap-2">
              <input
                type="date"
                value={examDateInput}
                onChange={(e) => setExamDateInput(e.target.value)}
                className="input-field"
              />
              <button
                type="submit"
                disabled={savingExamDate}
                className="btn-secondary shrink-0 text-xs"
              >
                {savingExamDate ? "..." : "Lưu"}
              </button>
            </form>

            {subject.days_until_exam !== null &&
              subject.days_until_exam > 0 &&
              stats.new_cards > 0 && (
                <p className="mt-2.5 text-xs text-muted-foreground">
                  Gợi ý:{" "}
                  <strong className="text-foreground">
                    {Math.ceil(
                      stats.new_cards / Math.max(1, subject.days_until_exam - 2)
                    )}{" "}
                    thẻ mới/ngày
                  </strong>
                </p>
              )}

            <div className="mt-4 h-36 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={forecast7d}
                  margin={{ top: 4, right: 4, left: -24, bottom: 0 }}
                >
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "hsl(var(--card))",
                      borderColor: "hsl(var(--border))",
                      borderRadius: "0.75rem",
                      fontSize: "12px",
                    }}
                  />
                  <Bar
                    dataKey="count"
                    name="Cần ôn"
                    fill="#0FA4AF"
                    radius={[5, 5, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {weakCards.length > 0 && (
            <section className="card-surface p-5">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-1.5 text-sm font-semibold">
                  <AlertCircle className="h-4 w-4 text-brand-rust" />
                  Hay quên
                </h2>
                <Link
                  href={`/review?subjectId=${subject.id}&mode=weak`}
                  className="text-xs font-medium text-brand-cyan hover:underline"
                >
                  Ôn ngay
                </Link>
              </div>
              <div className="mt-3 space-y-2">
                {weakCards.slice(0, 4).map((wc) => (
                  <div
                    key={wc.id}
                    className="rounded-xl border border-border px-3 py-2 text-xs"
                  >
                    <p className="line-clamp-1 font-medium">{wc.question}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      <span className="text-brand-rust">Quên {wc.lapses} lần</span>{" "}
                      · {formatDateVN(wc.due)}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteChapterTarget)}
        title={`Xóa chương "${deleteChapterTarget?.name}"?`}
        description="Câu hỏi bên trong vẫn được giữ lại trong kho."
        confirmLabel="Xóa"
        loading={deleting}
        onConfirm={handleDeleteChapter}
        onCancel={() => setDeleteChapterTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteExamTarget)}
        title={`Xóa đề "${deleteExamTarget?.title}"?`}
        description="Câu hỏi và lịch sử FSRS của bạn không bị ảnh hưởng."
        confirmLabel="Xóa"
        loading={deleting}
        onConfirm={handleDeleteMockExam}
        onCancel={() => setDeleteExamTarget(null)}
      />
    </div>
  );
}
