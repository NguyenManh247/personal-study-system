"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  CalendarClock,
  Sparkles,
  CheckCircle2,
  Plus,
  Trash2,
  ClipboardCheck,
  FileSpreadsheet,
  Upload,
  AlertCircle,
  Play,
  BookOpen,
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
  const [deleteExamTarget, setDeleteExamTarget] = useState<MockExam | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadDetail = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/subjects/${subjectId}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Không tải được môn học");
      setData(json);
      setExamDateInput(json.subject.exam_date || "");
      setExamNotesInput(json.subject.exam_notes || "");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Lỗi tải thông tin môn học",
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
      if (!res.ok) throw new Error(json.error || "Không tạo được chương");
      setNewChapterName("");
      showToast("Đã thêm chương mới.", "success");
      await loadDetail();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Lỗi thêm chương",
        "error"
      );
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
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Lưu ngày thi thất bại");
      showToast(
        "Đã cập nhật lịch thi (lịch FSRS hiện có vẫn được giữ nguyên).",
        "success"
      );
      await loadDetail();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Lỗi lưu ngày thi",
        "error"
      );
    } finally {
      setSavingExamDate(false);
    }
  };

  const handleDeleteChapter = async () => {
    if (!deleteChapterTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/chapters/${deleteChapterTarget.id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Xóa chương thất bại");
      showToast("Đã xóa chương (các câu hỏi vẫn được giữ trong kho).", "success");
      setDeleteChapterTarget(null);
      await loadDetail();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Lỗi xóa chương", "error");
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteMockExam = async () => {
    if (!deleteExamTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/mock-exams/${deleteExamTarget.id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Xóa đề thi thử thất bại");
      showToast("Đã xóa đề thi thử.", "success");
      setDeleteExamTarget(null);
      await loadDetail();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Lỗi xóa đề thi", "error");
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-10 w-64 animate-pulse rounded-lg bg-muted" />
        <div className="grid gap-4 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
        <div className="h-64 animate-pulse rounded-xl bg-muted" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="card-surface p-6 text-sm text-muted-foreground">
        Không tìm thấy môn học.{" "}
        <Link href="/subjects" className="text-primary underline">
          Quay lại danh sách môn học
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
      {/* Breadcrumb & Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <Link
            href="/subjects"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Tất cả môn học
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <span
              className="h-3.5 w-3.5 rounded-full"
              style={{ backgroundColor: subject.color }}
            />
            <h1 className="text-2xl font-bold tracking-tight">
              {subject.name}
            </h1>
            <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-semibold">
              {subject.code}
            </span>
          </div>
          {subject.description && (
            <p className="mt-1 text-sm text-muted-foreground">
              {subject.description}
            </p>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href={`/library?tab=import&subject=${encodeURIComponent(subject.code)}`}
            className="btn-secondary"
          >
            <Upload className="h-4 w-4" />
            Import dữ liệu
          </Link>
          {isMcqSubject && (
            <Link
              href={`/subjects/${subject.id}/quiz`}
              className="btn-secondary"
            >
              <ClipboardCheck className="h-4 w-4" />
              Luyện trắc nghiệm ({stats.mcq_count})
            </Link>
          )}
          <Link
            href={`/review?subjectId=${subject.id}`}
            className="btn-primary"
          >
            <CalendarClock className="h-4 w-4" />
            Ôn tập FSRS ({stats.due_cards + stats.new_cards})
          </Link>
        </div>
      </div>

      {/* Subject Stats */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card-surface p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Tổng nội dung</span>
            <BookOpen className="h-4 w-4" />
          </div>
          <p className="mt-2 text-2xl font-bold">{stats.total_items}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {stats.mcq_count} trắc nghiệm • {stats.cloze_count} điền khuyết •{" "}
            {stats.short_answer_count} tự luận
          </p>
        </div>
        <div className="card-surface p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Đến hạn ôn (FSRS)</span>
            <CalendarClock className="h-4 w-4 text-blue-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-blue-600 dark:text-blue-400">
            {stats.due_cards}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            <Link
              href={`/review?subjectId=${subject.id}&mode=due`}
              className="text-primary hover:underline"
            >
              Ôn ngay phần đến hạn →
            </Link>
          </p>
        </div>
        <div className="card-surface p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Mới chưa học</span>
            <Sparkles className="h-4 w-4 text-amber-500" />
          </div>
          <p className="mt-2 text-2xl font-bold">{stats.new_cards}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            <Link
              href={`/review?subjectId=${subject.id}&mode=new`}
              className="text-primary hover:underline"
            >
              Học thẻ mới ngay →
            </Link>
          </p>
        </div>
        <div className="card-surface p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Đã ghi nhớ ổn định</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            {stats.stable_cards}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Tiến độ đã học: {stats.mastery_percent}% ({stats.reviewed_cards}/
            {stats.total_cards} thẻ)
          </p>
        </div>
      </div>

      {/* Mock Exams Section (especially for MKTDL 50-question sets) */}
      {isMcqSubject && (
        <section className="card-surface p-5">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold">
                <FileSpreadsheet className="h-4 w-4 text-primary" />
                Bộ Đề Thi Thử (Mock Exams)
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Import đề thi thử (ví dụ đề 50 câu) để luyện thi bấm giờ. Câu làm sai sẽ tự động vào lịch ôn FSRS.
              </p>
            </div>
            <div className="flex gap-2">
              <Link
                href={`/subjects/${subject.id}/quiz?mode=custom_exam`}
                className="btn-secondary text-xs"
              >
                Tạo đề thi ngẫu nhiên
              </Link>
              <Link
                href={`/library?tab=import&type=mock_exam&subject=${encodeURIComponent(
                  subject.code
                )}`}
                className="btn-primary text-xs"
              >
                <Upload className="h-3.5 w-3.5" />
                Import đề thi thử
              </Link>
            </div>
          </div>

          {mockExams.length === 0 ? (
            <div className="mt-4 rounded-lg border border-dashed border-border bg-muted/30 p-6 text-center text-sm text-muted-foreground">
              Chưa có bộ đề thi thử nào cho môn <strong>{subject.code}</strong>. Hãy bấm{" "}
              <strong>Import đề thi thử</strong> để tải file JSON/CSV đề 50 câu của bạn vào.
            </div>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {mockExams.map((ex) => (
                <div
                  key={ex.id}
                  className="flex flex-col justify-between rounded-xl border border-border bg-background p-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="rounded bg-muted px-2 py-0.5 text-[11px] font-medium">
                        {ex.external_id}
                      </span>
                      <button
                        onClick={() => setDeleteExamTarget(ex)}
                        className="rounded p-1 text-muted-foreground hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950"
                        title="Xóa đề thi thử"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <h3 className="mt-2 text-sm font-semibold">{ex.title}</h3>
                    {ex.description && (
                      <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                        {ex.description}
                      </p>
                    )}
                    <div className="mt-3 flex items-center gap-3 text-xs text-muted-foreground">
                      <span>{ex.question_count || 0} câu hỏi</span>
                      <span>•</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {ex.duration_minutes} phút
                      </span>
                    </div>
                    {ex.last_attempt && (
                      <p className="mt-2 text-xs text-emerald-600 dark:text-emerald-400">
                        Lần gần nhất: <strong>{ex.last_attempt.score_percent}%</strong> (
                        {ex.last_attempt.correct_count}/
                        {ex.last_attempt.total_questions} đúng)
                      </p>
                    )}
                  </div>
                  <Link
                    href={`/subjects/${subject.id}/mock-exam/${ex.id}`}
                    className="btn-primary mt-4 w-full text-xs"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Bắt đầu làm đề
                  </Link>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Main Split: Chapters + Exam Planner & Forecast */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Chapters Management */}
        <section className="card-surface p-5 lg:col-span-7">
          <h2 className="text-base font-semibold">Danh sách chương & chủ đề</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Thêm, theo dõi tiến độ từng chương hoặc chọn chương để luyện tập riêng.
          </p>

          <form onSubmit={handleAddChapter} className="mt-4 flex gap-2">
            <input
              value={newChapterName}
              onChange={(e) => setNewChapterName(e.target.value)}
              placeholder="Thêm chương mới (VD: Chương 1: Tổng quan)..."
              className="input-field"
            />
            <button
              type="submit"
              disabled={addingChapter || !newChapterName.trim()}
              className="btn-primary shrink-0"
            >
              <Plus className="h-4 w-4" />
              Thêm
            </button>
          </form>

          <div className="mt-4 space-y-2.5">
            {chapters.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Chưa có chương nào. Chương cũng sẽ tự động được tạo khi bạn import câu hỏi.
              </p>
            ) : (
              chapters.map((ch) => (
                <div
                  key={ch.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border px-4 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{ch.name}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {ch.item_count} nội dung • Mới: {ch.new_count} • Đến hạn:{" "}
                      <strong className="text-foreground">{ch.due_count}</strong>{" "}
                      • Đã ôn: {ch.reviewed_count}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {isMcqSubject && (
                      <Link
                        href={`/subjects/${subject.id}/quiz?mode=chapter&chapterId=${ch.id}`}
                        className="btn-secondary px-2.5 py-1.5 text-xs"
                      >
                        Luyện chương
                      </Link>
                    )}
                    <Link
                      href={`/library?subjectId=${subject.id}&chapterId=${ch.id}`}
                      className="btn-secondary px-2.5 py-1.5 text-xs"
                    >
                      Xem câu hỏi
                    </Link>
                    <button
                      onClick={() => setDeleteChapterTarget(ch)}
                      className="rounded-md p-1.5 text-muted-foreground hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950"
                      title="Xóa chương"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Exam Planner & 7-day Forecast */}
        <div className="space-y-6 lg:col-span-5">
          <section className="card-surface p-5">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-semibold">
                <Calendar className="h-4 w-4 text-amber-500" />
                Ngày thi & Kế hoạch ôn tập
              </h2>
              {subject.days_until_exam !== null && (
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                  {subject.days_until_exam > 0
                    ? `Còn ${subject.days_until_exam} ngày`
                    : subject.days_until_exam === 0
                    ? "Thi hôm nay"
                    : "Đã thi"}
                </span>
              )}
            </div>

            <form onSubmit={handleSaveExamSchedule} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  Ngày thi dự kiến
                </label>
                <input
                  type="date"
                  value={examDateInput}
                  onChange={(e) => setExamDateInput(e.target.value)}
                  className="input-field"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  Ghi chú kế hoạch ôn
                </label>
                <input
                  value={examNotesInput}
                  onChange={(e) => setExamNotesInput(e.target.value)}
                  placeholder="VD: Ôn kỹ Chương 2, 3 và 5..."
                  className="input-field"
                />
              </div>
              <button
                type="submit"
                disabled={savingExamDate}
                className="btn-secondary w-full text-xs"
              >
                {savingExamDate ? "Đang lưu..." : "Lưu ngày thi"}
              </button>
            </form>

            {subject.days_until_exam !== null && subject.days_until_exam > 0 && (
              <div className="mt-4 rounded-lg bg-muted/50 p-3 text-xs leading-relaxed text-muted-foreground">
                Để hoàn thành{" "}
                <strong className="text-foreground">{stats.new_cards}</strong>{" "}
                thẻ mới trước kỳ thi, bạn nên học trung bình{" "}
                <strong className="text-foreground">
                  {Math.ceil(stats.new_cards / Math.max(1, subject.days_until_exam - 2))}
                </strong>{" "}
                thẻ mới/ngày (dự phòng 2 ngày cuối chỉ tổng ôn). Lịch FSRS tự động vẫn được bảo toàn.
              </div>
            )}

            <div className="mt-4">
              <p className="mb-2 text-xs font-medium text-muted-foreground">
                Dự báo khối lượng ôn FSRS 7 ngày tới
              </p>
              <div className="h-36 w-full">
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
                        borderRadius: "0.5rem",
                        fontSize: "12px",
                      }}
                    />
                    <Bar
                      dataKey="count"
                      name="Thẻ cần ôn"
                      fill={subject.color}
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          {/* Weak / Frequently Forgotten Cards */}
          <section className="card-surface p-5">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-semibold">
                <AlertCircle className="h-4 w-4 text-red-500" />
                Nội dung hay quên (Ưu tiên ôn)
              </h2>
              {weakCards.length > 0 && (
                <Link
                  href={`/review?subjectId=${subject.id}&mode=weak`}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  Ôn ngay
                </Link>
              )}
            </div>
            <div className="mt-3 space-y-2">
              {weakCards.length === 0 ? (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  Chưa có nội dung nào bị đánh dấu quên nhiều lần.
                </p>
              ) : (
                weakCards.slice(0, 5).map((wc) => (
                  <div
                    key={wc.id}
                    className="rounded-lg border border-border px-3 py-2 text-xs"
                  >
                    <p className="line-clamp-2 font-medium">{wc.question}</p>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-muted-foreground">
                      <span className="text-red-600 dark:text-red-400">
                        Quên {wc.lapses} lần
                      </span>
                      <span>Ôn lại: {formatDateVN(wc.due)}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteChapterTarget)}
        title={`Xóa chương "${deleteChapterTarget?.name}"?`}
        description="Chương này sẽ bị xóa khỏi danh sách. Các câu hỏi bên trong vẫn được giữ lại trong kho dữ liệu (trạng thái chưa phân chương)."
        confirmLabel="Xóa chương"
        loading={deleting}
        onConfirm={handleDeleteChapter}
        onCancel={() => setDeleteChapterTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteExamTarget)}
        title={`Xóa đề thi thử "${deleteExamTarget?.title}"?`}
        description="Bộ đề thi thử này sẽ bị xóa. Các câu hỏi đã lưu trong kho dữ liệu và lịch sử FSRS của bạn không bị mất."
        confirmLabel="Xóa đề thi"
        loading={deleting}
        onConfirm={handleDeleteMockExam}
        onCancel={() => setDeleteExamTarget(null)}
      />
    </div>
  );
}
