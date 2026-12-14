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
  short_answer: "Tự luận",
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

  // Multi-select bulk delete state
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);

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
      setSelectedIds([]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Lỗi tải kho", "error");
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

  const selectedSet = new Set(selectedIds);
  const allSelected = items.length > 0 && selectedIds.length === items.length;

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(items.map((i) => i.id));
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/items/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Xóa thất bại");
      showToast("Đã xóa.", "success");
      setDeleteTarget(null);
      await loadItems();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Lỗi xóa", "error");
    } finally {
      setDeleting(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    setDeleting(true);
    try {
      const res = await fetch("/api/items", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedIds }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Xóa hàng loạt thất bại");
      showToast(`Đã xóa ${data.deletedCount} câu hỏi.`, "success");
      setBulkDeleteOpen(false);
      setSelectedIds([]);
      await loadItems();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Lỗi xóa hàng loạt",
        "error"
      );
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Kho dữ liệu</h1>
        <div className="flex gap-2">
          <button onClick={handleExport} className="btn-secondary text-xs">
            <Download className="h-3.5 w-3.5" />
            Sao lưu JSON
          </button>
          <button
            onClick={() => {
              setEditingItem(null);
              setFormOpen(true);
            }}
            className="btn-primary text-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm câu
          </button>
        </div>
      </div>

      {/* Clean Tabs */}
      <div className="flex gap-2 border-b border-border">
        <button
          onClick={() => setTab("browse")}
          className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
            tab === "browse"
              ? "border-brand-cyan text-brand-teal dark:text-brand-ice"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Database className="h-4 w-4" />
          Danh sách ({items.length})
        </button>
        <button
          onClick={() => setTab("import")}
          className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
            tab === "import"
              ? "border-brand-cyan text-brand-teal dark:text-brand-ice"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Upload className="h-4 w-4" />
          Import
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
          <div className="grid gap-2.5 sm:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm câu hỏi..."
                className="input-field pl-9"
              />
            </div>
            <select
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="input-field"
            >
              <option value="all">Tất cả môn</option>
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
              <option value="all">Tất cả dạng</option>
              <option value="multiple_choice">Trắc nghiệm</option>
              <option value="cloze">Điền khuyết</option>
              <option value="short_answer">Tự luận</option>
            </select>
          </div>

          {/* Bulk Selection Bar */}
          {!loading && items.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-2.5 text-xs">
              <label className="flex cursor-pointer items-center gap-2 font-medium">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={toggleSelectAll}
                  className="h-4 w-4 rounded accent-[#024950]"
                />
                <span>
                  {allSelected
                    ? `Đã chọn tất cả (${items.length})`
                    : `Chọn tất cả (${items.length})`}
                </span>
              </label>

              {selectedIds.length > 0 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="btn-secondary px-2.5 py-1 text-xs"
                  >
                    Bỏ chọn
                  </button>
                  <button
                    type="button"
                    onClick={() => setBulkDeleteOpen(true)}
                    className="btn-danger px-3 py-1 text-xs"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Xóa {selectedIds.length} câu
                  </button>
                </div>
              )}
            </div>
          )}

          {loading ? (
            <div className="space-y-2.5">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-20 animate-pulse rounded-2xl bg-muted" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="card-surface p-10 text-center">
              <p className="text-sm text-muted-foreground">Chưa có nội dung.</p>
              <button
                onClick={() => setTab("import")}
                className="btn-primary mt-4 text-xs"
              >
                <Upload className="h-3.5 w-3.5" />
                Import ngay
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {items.map((item) => {
                const isSelected = selectedSet.has(item.id);
                return (
                  <div
                    key={item.id}
                    className={`card-surface p-4 transition-colors ${
                      isSelected ? "border-brand-cyan bg-brand-ice/15 dark:bg-brand-teal/25" : ""
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelect(item.id)}
                        className="mt-1 h-4 w-4 shrink-0 cursor-pointer rounded accent-[#024950]"
                        aria-label={`Chọn ${item.external_id}`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                          {item.subject && (
                            <span className="rounded-md bg-brand-deep px-1.5 py-0.5 font-semibold text-brand-ice">
                              {item.subject.code}
                            </span>
                          )}
                          <span>{TYPE_LABELS[item.item_type] || item.item_type}</span>
                          {item.chapter && <span>· {item.chapter.name}</span>}
                          <span className="font-mono opacity-70">
                            {item.external_id}
                          </span>
                        </div>
                        <p className="mt-2 text-sm font-medium leading-relaxed">
                          {item.item_type === "cloze"
                            ? renderClozePlainText(
                                item.question,
                                item.cloze_answers
                              )
                            : item.question}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          onClick={() => {
                            setEditingItem(item);
                            setFormOpen(true);
                          }}
                          className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                          title="Sửa"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => setDeleteTarget(item)}
                          className="rounded-lg p-1.5 text-muted-foreground hover:bg-brand-rust/10 hover:text-brand-rust"
                          title="Xóa"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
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
        title={`Xóa "${deleteTarget?.external_id}"?`}
        description="Câu hỏi và lịch sử ôn tập của nó sẽ bị xóa vĩnh viễn."
        confirmLabel="Xóa"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={bulkDeleteOpen}
        title={`Xóa ${selectedIds.length} câu hỏi đã chọn?`}
        description={`Toàn bộ ${selectedIds.length} câu hỏi này cùng lịch sử ôn tập FSRS của chúng sẽ bị xóa vĩnh viễn và không thể hoàn tác.`}
        confirmLabel={`Xóa ${selectedIds.length} câu`}
        loading={deleting}
        onConfirm={handleBulkDelete}
        onCancel={() => setBulkDeleteOpen(false)}
      />
    </div>
  );
}

export default function LibraryPage() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-muted" />}>
      <LibraryContent />
    </Suspense>
  );
}
