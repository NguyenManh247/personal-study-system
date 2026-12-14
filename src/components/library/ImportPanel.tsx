"use client";

import React, { useState } from "react";
import {
  Upload,
  FileJson,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Download,
  Eye,
} from "lucide-react";
import { IMPORT_TEMPLATES } from "@/lib/import-parser";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useToast } from "@/components/ui/ToastProvider";
import type { SubjectSummary } from "@/types/study";

interface PreviewResponse {
  summary: {
    totalParsed: number;
    validNewCount: number;
    errorCount: number;
    duplicateInFileCount: number;
    duplicateInDbCount: number;
    duplicateItemsCount?: number;
    totalFsrsCardsToCreate: number;
  };
  mockExam: {
    external_id: string;
    subject_code: string;
    title: string;
    description: string;
    duration_minutes: number;
  } | null;
  mockExamExists: boolean;
  previewItems: Array<{
    rowNumber: number;
    external_id: string;
    subject_code: string;
    chapter_name: string;
    item_type: string;
    question: string;
    correct_answer: string | null;
    cloze_answers: Array<{ index: number; answer: string }>;
    status: "ready" | "error" | "duplicate_in_db";
  }>;
  issues: Array<{
    rowNumber: number;
    external_id?: string;
    severity: "error" | "duplicate_in_file" | "duplicate_in_db";
    message: string;
  }>;
}

export function ImportPanel({
  subjects,
  defaultSubjectCode = "",
  defaultMode = "",
  onImported,
}: {
  subjects: SubjectSummary[];
  defaultSubjectCode?: string;
  defaultMode?: string;
  onImported: () => void;
}) {
  const { showToast } = useToast();
  const [format, setFormat] = useState<"json" | "csv">("json");
  const [content, setContent] = useState("");
  const [fileName, setFileName] = useState("");
  const [fallbackSubject, setFallbackSubject] = useState(defaultSubjectCode);
  const [fallbackChapter, setFallbackChapter] = useState("");
  const [fallbackType, setFallbackType] = useState(
    defaultMode === "mock_exam" ? "multiple_choice" : ""
  );

  const [asMockExam, setAsMockExam] = useState(defaultMode === "mock_exam");
  const [examId, setExamId] = useState("");
  const [examTitle, setExamTitle] = useState("");
  const [examDuration, setExamDuration] = useState(60);

  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [duplicateStrategy, setDuplicateStrategy] = useState<
    "block" | "skip" | "overwrite"
  >("block");
  const [confirmOverwriteOpen, setConfirmOverwriteOpen] = useState(false);
  const [validating, setValidating] = useState(false);
  const [committing, setCommitting] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setFormat(file.name.toLowerCase().endsWith(".csv") ? "csv" : "json");
    const text = await file.text();
    setContent(text);
    setPreview(null);
    setDuplicateStrategy("block");
  };

  const downloadTemplate = (
    key: keyof typeof IMPORT_TEMPLATES,
    filename: string
  ) => {
    const blob = new Blob([IMPORT_TEMPLATES[key]], {
      type: filename.endsWith(".csv")
        ? "text/csv;charset=utf-8"
        : "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const buildPayload = (mode: "preview" | "commit") => {
    const mockExamOverride =
      asMockExam && examTitle.trim() && fallbackSubject
        ? {
            external_id:
              examId.trim() ||
              `EXAM_${fallbackSubject}_${Date.now().toString().slice(-4)}`,
            subject_code: fallbackSubject,
            title: examTitle.trim(),
            description: "",
            duration_minutes: Number(examDuration) || 60,
          }
        : null;

    return {
      mode,
      format,
      content,
      fallbackSubject: fallbackSubject || undefined,
      fallbackChapter: fallbackChapter.trim() || undefined,
      fallbackType: fallbackType || undefined,
      duplicateStrategy,
      mockExamOverride,
    };
  };

  const handlePreview = async () => {
    if (!content.trim()) return;
    setValidating(true);
    try {
      const res = await fetch("/api/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildPayload("preview")),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setPreview(json);
      setDuplicateStrategy("block");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Lỗi kiểm tra", "error");
    } finally {
      setValidating(false);
    }
  };

  const executeCommit = async () => {
    if (!preview) return;
    setCommitting(true);
    setConfirmOverwriteOpen(false);
    try {
      const res = await fetch("/api/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildPayload("commit")),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);

      const parts: string[] = [];
      if (json.importedCount > 0) parts.push(`nhập mới ${json.importedCount}`);
      if (json.overwrittenCount > 0) parts.push(`ghi đè ${json.overwrittenCount}`);
      if (json.skippedDuplicatesCount > 0)
        parts.push(`bỏ qua ${json.skippedDuplicatesCount}`);
      showToast(
        parts.length > 0 ? `Hoàn tất: ${parts.join(", ")} câu.` : "Đã cập nhật đề thi thử.",
        "success"
      );

      setContent("");
      setFileName("");
      setPreview(null);
      setDuplicateStrategy("block");
      onImported();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Lỗi import", "error");
    } finally {
      setCommitting(false);
    }
  };

  const handleCommitClick = () => {
    if (!preview) return;
    if (
      duplicateStrategy === "overwrite" &&
      (duplicateItemsCount > 0 || preview.mockExamExists)
    ) {
      setConfirmOverwriteOpen(true);
      return;
    }
    executeCommit();
  };

  const duplicateItemsCount =
    preview?.summary.duplicateItemsCount ??
    preview?.summary.duplicateInDbCount ??
    0;
  const hasDuplicates =
    preview !== null && (duplicateItemsCount > 0 || preview.mockExamExists);

  const canCommit =
    preview !== null &&
    preview.summary.errorCount === 0 &&
    preview.summary.duplicateInFileCount === 0 &&
    (!hasDuplicates || duplicateStrategy !== "block") &&
    (!preview.mockExamExists || duplicateStrategy === "overwrite") &&
    (preview.summary.validNewCount > 0 ||
      (duplicateStrategy === "overwrite" && duplicateItemsCount > 0) ||
      Boolean(preview.mockExam));

  return (
    <div className="space-y-5">
      {/* Compact Templates */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-muted-foreground">
          File mẫu:
        </span>
        {(
          [
            ["multiple_choice_json", "mau-trac-nghiem.json", "Trắc nghiệm"],
            ["mock_exam_json", "mau-de-thi-thu.json", "Đề thi 50 câu"],
            ["cloze_json", "mau-dien-khuyet.json", "Điền khuyết"],
            ["short_answer_json", "mau-tu-luan.json", "Tự luận"],
            ["multiple_choice_csv", "mau-trac-nghiem.csv", "CSV"],
          ] as const
        ).map(([key, file, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => downloadTemplate(key, file)}
            className="btn-secondary px-2.5 py-1 text-xs"
          >
            <Download className="h-3 w-3" />
            {label}
          </button>
        ))}
      </div>

      {/* Upload Box */}
      <div className="card-surface space-y-4 p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold">Tải file hoặc dán dữ liệu</h2>
          <div className="inline-flex rounded-xl border border-border bg-muted/40 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => {
                setFormat("json");
                setPreview(null);
              }}
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium ${
                format === "json"
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground"
              }`}
            >
              <FileJson className="h-3.5 w-3.5" />
              JSON
            </button>
            <button
              type="button"
              onClick={() => {
                setFormat("csv");
                setPreview(null);
              }}
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium ${
                format === "csv"
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground"
              }`}
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              CSV
            </button>
          </div>
        </div>

        <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-border bg-muted/20 py-5 text-center transition-colors hover:border-brand-cyan">
          <Upload className="h-5 w-5 text-brand-cyan" />
          <p className="mt-1.5 text-xs font-medium">
            {fileName || "Chọn file .json hoặc .csv"}
          </p>
          <input
            type="file"
            accept=".json,.csv,application/json,text/csv"
            onChange={handleFileChange}
            className="hidden"
          />
        </label>

        <div className="grid gap-2.5 sm:grid-cols-3">
          <select
            value={fallbackSubject}
            onChange={(e) => {
              setFallbackSubject(e.target.value);
              setPreview(null);
            }}
            className="input-field"
          >
            <option value="">Môn (tự đọc từ file)</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.code}>
                {s.code} — {s.name}
              </option>
            ))}
          </select>
          <input
            value={fallbackChapter}
            onChange={(e) => {
              setFallbackChapter(e.target.value);
              setPreview(null);
            }}
            placeholder="Chương mặc định (tùy chọn)"
            className="input-field"
          />
          <select
            value={fallbackType}
            onChange={(e) => {
              setFallbackType(e.target.value);
              setPreview(null);
            }}
            className="input-field"
          >
            <option value="">Dạng (tự nhận diện)</option>
            <option value="multiple_choice">Trắc nghiệm</option>
            <option value="cloze">Điền khuyết</option>
            <option value="short_answer">Tự luận</option>
          </select>
        </div>

        <div className="space-y-2.5">
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={asMockExam}
              onChange={(e) => {
                setAsMockExam(e.target.checked);
                setPreview(null);
              }}
            />
            Đóng gói thành bộ đề thi thử
          </label>
          {asMockExam && (
            <div className="grid gap-2.5 sm:grid-cols-3">
              <input
                value={examTitle}
                onChange={(e) => setExamTitle(e.target.value)}
                placeholder="Tên đề thi thử *"
                className="input-field"
              />
              <input
                value={examId}
                onChange={(e) => setExamId(e.target.value)}
                placeholder="Mã đề (VD: MKTDL_DE1)"
                className="input-field"
              />
              <input
                type="number"
                min={5}
                max={300}
                value={examDuration}
                onChange={(e) => setExamDuration(Number(e.target.value))}
                placeholder="Phút"
                className="input-field"
              />
            </div>
          )}
        </div>

        <textarea
          rows={6}
          value={content}
          onChange={(e) => {
            setContent(e.target.value);
            setPreview(null);
          }}
          placeholder={`Dán nội dung ${format.toUpperCase()}...`}
          className="input-field font-mono text-xs"
        />

        <div className="flex justify-end">
          <button
            type="button"
            onClick={handlePreview}
            disabled={validating || !content.trim()}
            className="btn-primary text-xs"
          >
            <Eye className="h-3.5 w-3.5" />
            {validating ? "Đang kiểm tra..." : "Kiểm tra & Xem trước"}
          </button>
        </div>
      </div>

      {/* Preview Result */}
      {preview && (
        <div className="card-surface space-y-4 p-5">
          <div className="grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
            <div className="rounded-xl bg-brand-cyan/15 p-3">
              <p className="text-lg font-bold text-brand-teal dark:text-brand-ice">
                {preview.summary.validNewCount}
              </p>
              <p className="text-xs text-muted-foreground">Câu mới</p>
            </div>
            <div className="rounded-xl bg-muted/50 p-3">
              <p className="text-lg font-bold">
                {preview.summary.totalFsrsCardsToCreate}
              </p>
              <p className="text-xs text-muted-foreground">Thẻ FSRS</p>
            </div>
            <div className="rounded-xl bg-brand-rust/10 p-3">
              <p className="text-lg font-bold text-brand-rust">
                {preview.summary.errorCount +
                  preview.summary.duplicateInFileCount}
              </p>
              <p className="text-xs text-muted-foreground">Lỗi</p>
            </div>
            <div className="rounded-xl bg-muted/50 p-3">
              <p className="text-lg font-bold text-brand-rust">
                {duplicateItemsCount}
              </p>
              <p className="text-xs text-muted-foreground">Trùng ID</p>
            </div>
          </div>

          {preview.issues.length > 0 && (
            <div className="rounded-xl border border-brand-rust/30 bg-brand-rust/10 p-3.5 text-xs text-brand-rust">
              <p className="mb-1.5 flex items-center gap-1.5 font-semibold">
                <AlertCircle className="h-4 w-4" />
                Cảnh báo & lỗi ({preview.issues.length})
              </p>
              <ul className="max-h-36 space-y-1 overflow-y-auto">
                {preview.issues.map((iss, idx) => (
                  <li key={idx}>
                    <strong>[Dòng {iss.rowNumber}]</strong> {iss.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Duplicate Handling Strategy (Skip vs Overwrite with Confirmation) */}
          {hasDuplicates && (
            <div className="space-y-2.5 rounded-xl border border-brand-rust/30 bg-muted/40 p-4 text-xs">
              <p className="flex items-center gap-1.5 font-semibold text-foreground">
                <AlertTriangle className="h-4 w-4 text-brand-rust" />
                Xử lý dữ liệu trùng ID (
                {duplicateItemsCount > 0 ? `${duplicateItemsCount} câu` : ""}
                {duplicateItemsCount > 0 && preview.mockExamExists ? " · " : ""}
                {preview.mockExamExists ? "1 đề thi thử" : ""})
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {!preview.mockExamExists && (
                  <label
                    className={`flex cursor-pointer items-start gap-2 rounded-xl border p-3 transition-colors ${
                      duplicateStrategy === "skip"
                        ? "border-brand-cyan bg-brand-cyan/10"
                        : "border-border bg-card hover:bg-muted/40"
                    }`}
                  >
                    <input
                      type="radio"
                      name="dupStrategy"
                      checked={duplicateStrategy === "skip"}
                      onChange={() => setDuplicateStrategy("skip")}
                      className="mt-0.5 accent-[#024950]"
                    />
                    <div>
                      <p className="font-semibold">Bỏ qua câu trùng</p>
                      <p className="text-[11px] text-muted-foreground">
                        Giữ nguyên câu cũ, chỉ nhập {preview.summary.validNewCount} câu mới.
                      </p>
                    </div>
                  </label>
                )}

                <label
                  className={`flex cursor-pointer items-start gap-2 rounded-xl border p-3 transition-colors ${
                    duplicateStrategy === "overwrite"
                      ? "border-brand-rust bg-brand-rust/10"
                      : "border-border bg-card hover:bg-muted/40"
                  }`}
                >
                  <input
                    type="radio"
                    name="dupStrategy"
                    checked={duplicateStrategy === "overwrite"}
                    onChange={() => setDuplicateStrategy("overwrite")}
                    className="mt-0.5 accent-[#964734]"
                  />
                  <div>
                    <p className="font-semibold text-brand-rust">
                      Ghi đè câu trùng
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Cập nhật nội dung & đáp án mới, giữ nguyên lịch sử FSRS.
                    </p>
                  </div>
                </label>
              </div>
            </div>
          )}

          {preview.previewItems.length > 0 && (
            <div className="max-h-64 overflow-auto rounded-xl border border-border">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/50 text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2">ID</th>
                    <th className="px-3 py-2">Môn</th>
                    <th className="px-3 py-2">Câu hỏi</th>
                    <th className="px-3 py-2">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {preview.previewItems.map((it) => (
                    <tr key={it.external_id + it.rowNumber}>
                      <td className="whitespace-nowrap px-3 py-2 font-mono">
                        {it.external_id}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 font-semibold">
                        {it.subject_code}
                      </td>
                      <td className="max-w-sm truncate px-3 py-2">
                        {it.question}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2">
                        {it.status === "ready" ? (
                          <span className="font-medium text-brand-cyan">Mới</span>
                        ) : it.status === "duplicate_in_db" ? (
                          <span className="font-medium text-brand-rust">
                            {duplicateStrategy === "overwrite"
                              ? "Sẽ ghi đè"
                              : duplicateStrategy === "skip"
                              ? "Bỏ qua"
                              : "Trùng ID"}
                          </span>
                        ) : (
                          <span className="font-medium text-brand-rust">Lỗi</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleCommitClick}
              disabled={!canCommit || committing}
              className={
                duplicateStrategy === "overwrite"
                  ? "btn-danger text-xs"
                  : "btn-primary text-xs"
              }
            >
              <CheckCircle2 className="h-4 w-4" />
              {committing
                ? "Đang xử lý..."
                : duplicateStrategy === "overwrite"
                ? "Ghi đè & Import"
                : "Xác nhận Import"}
            </button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmOverwriteOpen}
        title="Xác nhận ghi đè dữ liệu trùng ID?"
        description={`Hệ thống sẽ ghi đè nội dung/đáp án của ${duplicateItemsCount} câu hỏi trùng ID${
          preview?.mockExamExists ? " và cập nhật lại đề thi thử trùng mã" : ""
        }${
          preview?.summary.validNewCount
            ? `, đồng thời nhập mới ${preview.summary.validNewCount} câu`
            : ""
        }. Lịch sử ôn tập FSRS của các câu cũ vẫn được giữ nguyên.`}
        confirmLabel="Xác nhận ghi đè"
        loading={committing}
        onConfirm={executeCommit}
        onCancel={() => setConfirmOverwriteOpen(false)}
      />
    </div>
  );
}
