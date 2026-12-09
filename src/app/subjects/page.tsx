"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Plus,
  Pencil,
  Trash2,
  Calendar,
  ArrowRight,
  FileText,
  X,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useToast } from "@/components/ui/ToastProvider";
import type { ExamFormat, SubjectSummary } from "@/types/study";

const COLOR_PRESETS = [
  "#2563eb",
  "#059669",
  "#d97706",
  "#7c3aed",
  "#e11d48",
  "#0891b2",
  "#4f46e5",
  "#475569",
];

const FORMAT_LABELS: Record<ExamFormat, string> = {
  multiple_choice: "Trắc nghiệm",
  essay: "Tự luận (Active Recall)",
  mixed: "Kết hợp (Trắc nghiệm + Tự luận)",
};

export default function SubjectsPage() {
  const { showToast } = useToast();
  const [subjects, setSubjects] = useState<SubjectSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SubjectSummary | null>(null);
  const [saving, setSaving] = useState(false);

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [examFormat, setExamFormat] = useState<ExamFormat>("essay");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState("#2563eb");
  const [examDate, setExamDate] = useState("");
  const [examNotes, setExamNotes] = useState("");

  const [deleteTarget, setDeleteTarget] = useState<SubjectSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchSubjects = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/subjects", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setSubjects(data.subjects || []);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Không tải được danh sách môn học",
        "error"
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSubjects();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setCode("");
    setName("");
    setExamFormat("essay");
    setDescription("");
    setColor("#2563eb");
    setExamDate("");
    setExamNotes("");
    setModalOpen(true);
  };

  const openEdit = (s: SubjectSummary) => {
    setEditing(s);
    setCode(s.code);
    setName(s.name);
    setExamFormat(s.exam_format);
    setDescription(s.description || "");
    setColor(s.color || "#2563eb");
    setExamDate(s.exam_date || "");
    setExamNotes(s.exam_notes || "");
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        code: code.trim().toUpperCase(),
        name: name.trim(),
        exam_format: examFormat,
        description: description.trim(),
        color,
        exam_date: examDate || null,
        exam_notes: examNotes.trim(),
      };
      const url = editing ? `/api/subjects/${editing.id}` : "/api/subjects";
      const method = editing ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Lưu môn học thất bại");

      showToast(
        editing ? "Đã cập nhật môn học." : "Đã thêm môn học mới.",
        "success"
      );
      setModalOpen(false);
      await fetchSubjects();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Lỗi khi lưu môn học",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/subjects/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Xóa môn học thất bại");
      showToast(`Đã xóa môn ${deleteTarget.name}.`, "success");
      setDeleteTarget(null);
      await fetchSubjects();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Lỗi khi xóa môn học",
        "error"
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Các môn học</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Quản lý không gian ôn tập, hình thức thi và lịch thi cho từng môn.
          </p>
        </div>
        <button onClick={openCreate} className="btn-primary">
          <Plus className="h-4 w-4" />
          Thêm môn học mới
        </button>
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-56 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
      ) : subjects.length === 0 ? (
        <div className="card-surface p-10 text-center">
          <p className="text-sm text-muted-foreground">
            Chưa có môn học nào. Hãy thêm môn học đầu tiên của bạn.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {subjects.map((s) => (
            <div
              key={s.id}
              className="card-surface flex flex-col justify-between p-5"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-3 w-3 rounded-full"
                      style={{ backgroundColor: s.color }}
                    />
                    <span className="rounded bg-muted px-2 py-0.5 text-xs font-semibold">
                      {s.code}
                    </span>
                    <span className="rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground">
                      {FORMAT_LABELS[s.exam_format]}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => openEdit(s)}
                      className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                      title="Sửa môn học"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => setDeleteTarget(s)}
                      className="rounded-md p-1.5 text-muted-foreground hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950"
                      title="Xóa môn học"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <Link
                  href={`/subjects/${s.id}`}
                  className="mt-3 block text-base font-semibold hover:text-primary"
                >
                  {s.name}
                </Link>
                {s.description && (
                  <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                    {s.description}
                  </p>
                )}

                <div className="mt-4 grid grid-cols-4 gap-2 text-center">
                  <div className="rounded-lg bg-muted/50 py-1.5">
                    <p className="text-sm font-semibold">{s.chapters_count}</p>
                    <p className="text-[10px] text-muted-foreground">Chương</p>
                  </div>
                  <div className="rounded-lg bg-muted/50 py-1.5">
                    <p className="text-sm font-semibold">{s.total_items}</p>
                    <p className="text-[10px] text-muted-foreground">Câu hỏi</p>
                  </div>
                  <div className="rounded-lg bg-muted/50 py-1.5">
                    <p className="text-sm font-semibold text-blue-600 dark:text-blue-400">
                      {s.due_cards}
                    </p>
                    <p className="text-[10px] text-muted-foreground">Đến hạn</p>
                  </div>
                  <div className="rounded-lg bg-muted/50 py-1.5">
                    <p className="text-sm font-semibold text-amber-600 dark:text-amber-400">
                      {s.new_cards}
                    </p>
                    <p className="text-[10px] text-muted-foreground">Mới</p>
                  </div>
                </div>

                {s.mock_exam_count > 0 && (
                  <div className="mt-2.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <FileText className="h-3.5 w-3.5" />
                    <span>{s.mock_exam_count} bộ đề thi thử</span>
                  </div>
                )}

                {s.days_until_exam !== null && (
                  <div className="mt-2 flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-400">
                    <Calendar className="h-3.5 w-3.5" />
                    <span>
                      Ngày thi: {s.exam_date} (
                      {s.days_until_exam > 0
                        ? `còn ${s.days_until_exam} ngày`
                        : s.days_until_exam === 0
                        ? "hôm nay"
                        : `đã qua ${Math.abs(s.days_until_exam)} ngày`}
                      )
                    </span>
                  </div>
                )}
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-border pt-3.5">
                <span className="text-xs text-muted-foreground">
                  Tiến độ: <strong className="text-foreground">{s.mastery_percent}%</strong>
                </span>
                <Link
                  href={`/subjects/${s.id}`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                >
                  Vào môn học
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Subject Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="card-surface w-full max-w-lg p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">
                {editing ? "Chỉnh sửa môn học" : "Thêm môn học mới"}
              </h2>
              <button
                onClick={() => setModalOpen(false)}
                className="rounded-md p-1 hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    Mã môn *
                  </label>
                  <input
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="VD: MKTDL"
                    className="input-field uppercase"
                    required
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    Tên môn học *
                  </label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="VD: Marketing du lịch"
                    className="input-field"
                    required
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    Hình thức thi
                  </label>
                  <select
                    value={examFormat}
                    onChange={(e) => setExamFormat(e.target.value as ExamFormat)}
                    className="input-field"
                  >
                    <option value="multiple_choice">Trắc nghiệm</option>
                    <option value="essay">Tự luận (Active Recall)</option>
                    <option value="mixed">Kết hợp</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    Ngày thi (tùy chọn)
                  </label>
                  <input
                    type="date"
                    value={examDate}
                    onChange={(e) => setExamDate(e.target.value)}
                    className="input-field"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  Mô tả ngắn
                </label>
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ghi chú phạm vi ôn tập..."
                  className="input-field"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  Ghi chú kỳ thi
                </label>
                <input
                  value={examNotes}
                  onChange={(e) => setExamNotes(e.target.value)}
                  placeholder="VD: Thi 60 phút, không dùng tài liệu..."
                  className="input-field"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                  Màu nhận diện
                </label>
                <div className="flex flex-wrap gap-2">
                  {COLOR_PRESETS.map((c) => (
                    <button
                      type="button"
                      key={c}
                      onClick={() => setColor(c)}
                      className={`h-7 w-7 rounded-full border-2 transition-transform ${
                        color === c
                          ? "scale-110 border-foreground"
                          : "border-transparent"
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="btn-secondary"
                >
                  Hủy
                </button>
                <button type="submit" disabled={saving} className="btn-primary">
                  {saving ? "Đang lưu..." : editing ? "Lưu thay đổi" : "Tạo môn học"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Xóa môn học "${deleteTarget?.name}"?`}
        description="Toàn bộ chương, câu hỏi, đề thi thử và lịch sử ôn tập thuộc môn này sẽ bị xóa vĩnh viễn. Hãy sao lưu dữ liệu trước nếu cần."
        confirmLabel="Xóa môn học"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
