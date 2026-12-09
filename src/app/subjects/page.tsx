"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Plus,
  Pencil,
  Trash2,
  Calendar,
  ArrowRight,
  X,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useToast } from "@/components/ui/ToastProvider";
import type { ExamFormat, SubjectSummary } from "@/types/study";

const COLOR_PRESETS = [
  "#024950",
  "#0FA4AF",
  "#964734",
  "#003135",
  "#2D7A82",
  "#B85D43",
];

const FORMAT_LABELS: Record<ExamFormat, string> = {
  multiple_choice: "Trắc nghiệm",
  essay: "Tự luận",
  mixed: "Kết hợp",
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
  const [color, setColor] = useState("#0FA4AF");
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
        err instanceof Error ? err.message : "Lỗi tải môn học",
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
    setColor("#0FA4AF");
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
    setColor(s.color || "#0FA4AF");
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
      if (!res.ok) throw new Error(data.error || "Lưu thất bại");

      showToast(editing ? "Đã cập nhật." : "Đã thêm môn học.", "success");
      setModalOpen(false);
      await fetchSubjects();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Lỗi lưu", "error");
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
      if (!res.ok) throw new Error("Xóa thất bại");
      showToast(`Đã xóa ${deleteTarget.code}.`, "success");
      setDeleteTarget(null);
      await fetchSubjects();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Lỗi xóa", "error");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight">Môn học</h1>
        <button onClick={openCreate} className="btn-primary">
          <Plus className="h-4 w-4" />
          Thêm môn
        </button>
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-44 animate-pulse rounded-2xl bg-muted" />
          ))}
        </div>
      ) : subjects.length === 0 ? (
        <div className="card-surface p-10 text-center text-sm text-muted-foreground">
          Chưa có môn học.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {subjects.map((s) => (
            <div
              key={s.id}
              className="card-surface flex flex-col justify-between p-5"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-brand-ice/40 px-2 py-0.5 text-xs font-semibold text-brand-deep dark:bg-brand-teal dark:text-brand-ice">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: s.color }}
                      />
                      {s.code}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {FORMAT_LABELS[s.exam_format]}
                    </span>
                  </div>
                  <div className="flex items-center gap-0.5">
                    <button
                      onClick={() => openEdit(s)}
                      className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                      title="Sửa"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => setDeleteTarget(s)}
                      className="rounded-lg p-1.5 text-muted-foreground hover:bg-brand-rust/10 hover:text-brand-rust"
                      title="Xóa"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <Link
                  href={`/subjects/${s.id}`}
                  className="mt-3 block text-base font-semibold hover:text-brand-cyan"
                >
                  {s.name}
                </Link>

                <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span>{s.chapters_count} chương</span>
                  <span>·</span>
                  <span>{s.total_items} câu</span>
                  <span>·</span>
                  <span className="font-medium text-brand-cyan">
                    {s.due_cards} đến hạn
                  </span>
                  {s.mock_exam_count > 0 && (
                    <>
                      <span>·</span>
                      <span>{s.mock_exam_count} đề thi</span>
                    </>
                  )}
                </div>

                {s.days_until_exam !== null && (
                  <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-brand-rust">
                    <Calendar className="h-3.5 w-3.5" />
                    {s.days_until_exam > 0
                      ? `Thi sau ${s.days_until_exam} ngày`
                      : s.days_until_exam === 0
                      ? "Thi hôm nay"
                      : `Đã thi (${s.exam_date})`}
                  </p>
                )}
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-border pt-3">
                <span className="text-xs text-muted-foreground">
                  {s.mastery_percent}% hoàn thành
                </span>
                <Link
                  href={`/subjects/${s.id}`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-brand-teal hover:text-brand-cyan dark:text-brand-cyan"
                >
                  Mở
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-deep/60 p-4 backdrop-blur-sm">
          <div className="card-surface w-full max-w-md p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">
                {editing ? "Sửa môn học" : "Thêm môn học"}
              </h2>
              <button
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-3.5">
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">
                    Mã môn *
                  </label>
                  <input
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="MKTDL"
                    className="input-field uppercase"
                    required
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs text-muted-foreground">
                    Tên môn *
                  </label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Marketing du lịch"
                    className="input-field"
                    required
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">
                    Hình thức thi
                  </label>
                  <select
                    value={examFormat}
                    onChange={(e) => setExamFormat(e.target.value as ExamFormat)}
                    className="input-field"
                  >
                    <option value="multiple_choice">Trắc nghiệm</option>
                    <option value="essay">Tự luận</option>
                    <option value="mixed">Kết hợp</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">
                    Ngày thi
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
                <label className="mb-1.5 block text-xs text-muted-foreground">
                  Màu đại diện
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

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="btn-secondary"
                >
                  Hủy
                </button>
                <button type="submit" disabled={saving} className="btn-primary">
                  {saving ? "Đang lưu..." : "Lưu"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Xóa môn ${deleteTarget?.name}?`}
        description="Toàn bộ câu hỏi, đề thi và lịch sử FSRS của môn này sẽ bị xóa."
        confirmLabel="Xóa"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
