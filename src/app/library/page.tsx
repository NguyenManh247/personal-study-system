"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Search,
  Plus,
  Upload,
  Download,
  Pencil,
  Trash2,
  Database,
} from "lucide-react";
import { ImportPanel } from "@/components/library/ImportPanel";
import { ItemFormModal } from "@/components/library/ItemFormModal";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useToast } from "@/components/ui/ToastProvider";
import { renderClozePlainText } from "@/lib/cloze";
import type { Chapter, StudyItem, SubjectSummary } from "@/types/study";

const TYPE_LABELS: Record<string, string> = {
  multiple_choice: "Trắc nghiệm",
  cloze: "Điền khuyết",
  short_answer: "Tự luận ngắn",
};

function LibraryContent() {
  const searchParams = useSearchParams();
  const { showToast } = useToast();

  const initialTab = searchParams.get("tab") === "import" ? "import" : "browse";
  const initialSubjectId = searchParams.get("subjectId") || "all";
  const initialChapterId = searchParams.get("chapterId") || "all";
  const defaultImportSubject = searchParams.get("subject") || "";
  const defaultImportType = searchParams.get("type") || "";

  const [tab, setTab] = useState<"browse" | "import">(initialTab);
  const [subjects, setSubjects] = useState<SubjectSummary[]>([]);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [items, setItems] = useState<StudyItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [subjectFilter, setSubjectFilter] = useState(initialSubjectId);
  const [chapterFilter, setChapterFilter] = useState(initialChapterId);
  const [typeFilter, setTypeFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<StudyItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StudyItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadSubjects = async () => {
    const res = await fetch("/api/subjects", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setSubjects(data.subjects || []);
    }
  };

  const loadItems = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (subjectFilter !== "all") params.set("subjectId", subjectFilter);
      if (chapterFilter !== "all") params.set("chapterId", chapterFilter);
      if (typeFilter !== "all") params.set("itemType", typeFilter);
      if (searchQuery.trim()) params.set("q", searchQuery.trim());

      const res = await fetch(`/api/items?${params.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setItems(data.items || []);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Không tải được kho dữ liệu",
        "error"
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSubjects();
  }, []);

  useEffect(() => {
    if (subjectFilter === "all") {
      setChapters([]);
      setChapterFilter("all");
      return;
    }
    fetch(`/api/chapters?subjectId=${subjectFilter}`)
      .then((r) => r.json())
      .then((d) => setChapters(d.chapters || []))
      .catch(() => setChapters([]));
  }, [subjectFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadItems();
    }, 200);
    return () => clearTimeout(t);
  }, [subjectFilter, chapterFilter, typeFilter, searchQuery]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/items/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Xóa nội dung thất bại");
      showToast(`Đã xóa nội dung ${deleteTarget.external_id}.`, "success");
      setDeleteTarget(null);
      await loadItems();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Lỗi khi xóa", "error");
    } finally {
      setDeleting(false);
    }
  };

  const handleExport = () => {
    const url =
      subjectFilter !== "all"
        ? `/api/export?subjectId=${subjectFilter}`
        : "/api/export";
    window.open(url, "_blank");
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Kho dữ liệu</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Quản lý toàn bộ câu hỏi trắc nghiệm, điền khuyết, tự luận ngắn, import hàng loạt và sao lưu JSON.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={handleExport} className="btn-secondary text-xs">
            <Download className="h-4 w-4" />
            Export JSON (Sao lưu)
          </button>
          <button
            onClick={() => {
              setEditingItem(null);
              setFormOpen(true);
            }}
            className="btn-primary text-xs"
          >
            <Plus className="h-4 w-4" />
            Thêm thủ công
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-border">
        <button
          onClick={() => setTab("browse")}
          className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
            tab === "browse"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Database className="h-4 w-4" />
          Danh sách nội dung ({items.length})
        </button>
        <button
          onClick={() => setTab("import")}
          className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
            tab === "import"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Upload className="h-4 w-4" />
          Import JSON / CSV
        </button>
      </div>

      {tab === "import" ? (
        <ImportPanel
          subjects={subjects}
          defaultSubjectCode={defaultImportSubject}
          defaultMode={defaultImportType}
          onImported={() => {
            setTab("browse");
            loadItems();
          }}
        />
      ) : (
        <div className="space-y-4">
          {/* Filters */}
          <div className="card-surface grid gap-3 p-4 sm:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm theo từ khóa hoặc mã ID..."
                className="input-field pl-9"
              />
            </div>
            <select
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="input-field"
            >
              <option value="all">Tất cả môn học</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} — {s.name}
                </option>
              ))}
            </select>
            <select
              value={chapterFilter}
              onChange={(e) => setChapterFilter(e.target.value)}
              disabled={subjectFilter === "all"}
              className="input-field"
            >
              <option value="all">Tất cả chương</option>
              {chapters.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.name}
                </option>
              ))}
            </select>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="input-field"
            >
              <option value="all">Tất cả dạng câu hỏi</option>
              <option value="multiple_choice">Trắc nghiệm</option>
              <option value="cloze">Điền khuyết (Cloze)</option>
              <option value="short_answer">Tự luận ngắn</option>
            </select>
          </div>

          {/* Items list */}
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-24 animate-pulse rounded-xl bg-muted" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="card-surface p-10 text-center">
              <p className="text-sm text-muted-foreground">
                Chưa có nội dung nào phù hợp với bộ lọc hiện tại.
              </p>
              <button
                onClick={() => setTab("import")}
                className="btn-primary mt-4 text-xs"
              >
                <Upload className="h-4 w-4" />
                Chuyển sang Import dữ liệu
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {items.map((item) => {
                const cards = item.fsrs_cards || [];
                const activeCards = cards.filter((c) => c.enrolled);
                const maxLapses = activeCards.reduce(
                  (m, c) => Math.max(m, c.lapses),
                  0
                );
                return (
                  <div key={item.id} className="card-surface p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="rounded bg-muted px-2 py-0.5 font-mono font-semibold">
                          {item.external_id}
                        </span>
                        {item.subject && (
                          <span
                            className="rounded px-2 py-0.5 font-medium text-white"
                            style={{ backgroundColor: item.subject.color }}
                          >
                            {item.subject.code}
                          </span>
                        )}
                        <span className="rounded-full border border-border px-2 py-0.5 text-muted-foreground">
                          {TYPE_LABELS[item.item_type] || item.item_type}
                        </span>
                        {item.chapter && (
                          <span className="text-muted-foreground">
                            • {item.chapter.name}
                          </span>
                        )}
                        {item.item_type === "cloze" && (
                          <span className="text-blue-600 dark:text-blue-400">
                            • {activeCards.length} thẻ FSRS độc lập
                          </span>
                        )}
                        {maxLapses > 0 && (
                          <span className="text-red-600 dark:text-red-400">
                            • Quên {maxLapses} lần
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => {
                            setEditingItem(item);
                            setFormOpen(true);
                          }}
                          className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                          title="Chỉnh sửa (giữ nguyên lịch sử FSRS)"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => setDeleteTarget(item)}
                          className="rounded-md p-1.5 text-muted-foreground hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950"
                          title="Xóa nội dung"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <p className="mt-2.5 text-sm font-medium leading-relaxed">
                      {item.item_type === "cloze"
                        ? renderClozePlainText(item.question, item.cloze_answers)
                        : item.question}
                    </p>

                    {item.item_type === "multiple_choice" && item.options && (
                      <div className="mt-2 grid gap-1.5 text-xs sm:grid-cols-2">
                        {Object.entries(item.options).map(([k, v]) => (
                          <div
                            key={k}
                            className={`rounded-md border px-2.5 py-1.5 ${
                              k === item.correct_answer
                                ? "border-emerald-300 bg-emerald-50 font-medium text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                                : "border-border text-muted-foreground"
                            }`}
                          >
                            <strong>{k}.</strong> {v}
                          </div>
                        ))}
                      </div>
                    )}

                    {item.item_type === "short_answer" && item.correct_answer && (
                      <p className="mt-2 line-clamp-2 rounded-lg bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                        <strong className="text-foreground">Đáp án mẫu:</strong>{" "}
                        {item.correct_answer}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <ItemFormModal
        open={formOpen}
        editingItem={editingItem}
        subjects={subjects}
        onClose={() => setFormOpen(false)}
        onSaved={loadItems}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Xóa nội dung "${deleteTarget?.external_id}"?`}
        description="Câu hỏi này cùng lịch sử ôn tập FSRS tương ứng sẽ bị xóa vĩnh viễn."
        confirmLabel="Xóa nội dung"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

export default function LibraryPage() {
  return (
    <Suspense
      fallback={
        <div className="h-64 animate-pulse rounded-xl bg-muted" />
      }
    >
      <LibraryContent />
    </Suspense>
  );
}
