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
import { useToast } from "@/components/ui/ToastProvider";
import type { SubjectSummary } from "@/types/study";

interface PreviewResponse {
  summary: {
    totalParsed: number;
    validNewCount: number;
    errorCount: number;
    duplicateInFileCount: number;
    duplicateInDbCount: number;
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
  const [skipDuplicates, setSkipDuplicates] = useState(false);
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
      skipDuplicates,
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
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Lỗi kiểm tra", "error");
    } finally {
      setValidating(false);
    }
  };

  const handleCommit = async () => {
    if (!preview) return;
    setCommitting(true);
    try {
      const res = await fetch("/api/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildPayload("commit")),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      showToast(`Đã import ${json.importedCount} nội dung.`, "success");
      setContent("");
      setFileName("");
      setPreview(null);
      onImported();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Lỗi import", "error");
    } finally {
      setCommitting(false);
    }
  };

  const canCommit =
    preview !== null &&
    preview.summary.errorCount === 0 &&
    preview.summary.duplicateInFileCount === 0 &&
    !preview.mockExamExists &&
    (preview.summary.duplicateInDbCount === 0 || skipDuplicates) &&
    (preview.summary.validNewCount > 0 || Boolean(preview.mockExam));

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
              <p className="text-xs text-muted-foreground">Hợp lệ</p>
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
              <p className="text-lg font-bold">
                {preview.summary.duplicateInDbCount}
              </p>
              <p className="text-xs text-muted-foreground">Trùng ID</p>
            </div>
          </div>

          {preview.issues.length > 0 && (
            <div className="rounded-xl border border-brand-rust/30 bg-brand-rust/10 p-3.5 text-xs text-brand-rust">
              <p className="mb-1.5 flex items-center gap-1.5 font-semibold">
                <AlertCircle className="h-4 w-4" />
                Chi tiết lỗi ({preview.issues.length})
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

          {preview.summary.duplicateInDbCount > 0 && (
            <label className="flex items-center gap-2 rounded-xl bg-muted/50 p-3 text-xs">
              <input
                type="checkbox"
                checked={skipDuplicates}
                onChange={(e) => setSkipDuplicates(e.target.checked)}
              />
              <AlertTriangle className="h-4 w-4 text-brand-rust" />
              Bỏ qua {preview.summary.duplicateInDbCount} câu trùng ID (chỉ nhập câu mới)
            </label>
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
                          <span className="text-brand-cyan font-medium">OK</span>
                        ) : (
                          <span className="text-brand-rust font-medium">
                            {it.status === "duplicate_in_db" ? "Trùng" : "Lỗi"}
                          </span>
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
              onClick={handleCommit}
              disabled={!canCommit || committing}
              className="btn-primary text-xs"
            >
              <CheckCircle2 className="h-4 w-4" />
              {committing ? "Đang import..." : "Xác nhận Import"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
