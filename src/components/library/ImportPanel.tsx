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

  // Optional pack as Mock Exam (useful when importing CSV or raw MCQ list as a 50-question exam)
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
    if (file.name.toLowerCase().endsWith(".csv")) {
      setFormat("csv");
    } else {
      setFormat("json");
    }
    const text = await file.text();
    setContent(text);
    setPreview(null);
  };

  const downloadTemplate = (key: keyof typeof IMPORT_TEMPLATES, filename: string) => {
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
              examId.trim() || `EXAM_${fallbackSubject}_${Date.now().toString().slice(-4)}`,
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
    if (!content.trim()) {
      showToast("Vui lòng chọn tệp hoặc dán nội dung JSON/CSV trước.", "error");
      return;
    }
    setValidating(true);
    try {
      const res = await fetch("/api/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildPayload("preview")),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Kiểm tra dữ liệu thất bại");
      setPreview(json);
      if (json.summary.errorCount === 0 && json.summary.duplicateInFileCount === 0) {
        showToast(
          `Kiểm tra hoàn tất: ${json.summary.validNewCount} câu hợp lệ sẵn sàng import.`,
          "success"
        );
      } else {
        showToast(
          `Phát hiện ${json.summary.errorCount} lỗi và ${json.summary.duplicateInFileCount} trùng ID trong file.`,
          "error"
        );
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Lỗi kiểm tra file import",
        "error"
      );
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
      if (!res.ok) throw new Error(json.error || "Import thất bại");

      const msg = json.createdMockExam
        ? `Import thành công ${json.importedCount} câu và tạo đề thi thử "${json.createdMockExam.title}"!`
        : `Import thành công ${json.importedCount} nội dung vào kho dữ liệu!`;
      showToast(msg, "success");
      setContent("");
      setFileName("");
      setPreview(null);
      onImported();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Lỗi khi xác nhận import",
        "error"
      );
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
    <div className="space-y-6">
      {/* Templates */}
      <div className="card-surface p-5">
        <h2 className="text-sm font-semibold">
          Tải file mẫu chuẩn (JSON / CSV)
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Chuẩn bị dữ liệu ôn thi của bạn theo đúng cấu trúc dưới đây để hệ thống nhận diện chính xác mà không làm sai lệch kiến thức.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              downloadTemplate("multiple_choice_json", "mau-trac-nghiem.json")
            }
            className="btn-secondary text-xs"
          >
            <Download className="h-3.5 w-3.5" />
            Trắc nghiệm (JSON)
          </button>
          <button
            type="button"
            onClick={() =>
              downloadTemplate("mock_exam_json", "mau-de-thi-thu-50-cau.json")
            }
            className="btn-secondary text-xs"
          >
            <Download className="h-3.5 w-3.5" />
            Đề thi thử 50 câu (JSON)
          </button>
          <button
            type="button"
            onClick={() =>
              downloadTemplate("cloze_json", "mau-dien-khuyet-cloze.json")
            }
            className="btn-secondary text-xs"
          >
            <Download className="h-3.5 w-3.5" />
            Điền khuyết Cloze (JSON)
          </button>
          <button
            type="button"
            onClick={() =>
              downloadTemplate("short_answer_json", "mau-tu-luan-ngan.json")
            }
            className="btn-secondary text-xs"
          >
            <Download className="h-3.5 w-3.5" />
            Tự luận ngắn (JSON)
          </button>
          <button
            type="button"
            onClick={() =>
              downloadTemplate("multiple_choice_csv", "mau-trac-nghiem.csv")
            }
            className="btn-secondary text-xs"
          >
            <Download className="h-3.5 w-3.5" />
            Trắc nghiệm (CSV)
          </button>
        </div>
      </div>

      {/* Upload & Options */}
      <div className="card-surface space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold">
            Bước 1 & 2: Chọn tệp dữ liệu và kiểm tra cú pháp
          </h2>
          <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => {
                setFormat("json");
                setPreview(null);
              }}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium ${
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
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium ${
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

        {/* File picker */}
        <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-border bg-muted/20 p-6 text-center transition-colors hover:border-primary/50 hover:bg-muted/40">
          <Upload className="h-6 w-6 text-muted-foreground" />
          <p className="mt-2 text-sm font-medium">
            {fileName ? `Đã chọn: ${fileName}` : "Bấm để chọn file .json hoặc .csv"}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Hoặc dán trực tiếp nội dung JSON/CSV vào ô bên dưới
          </p>
          <input
            type="file"
            accept=".json,.csv,application/json,text/csv"
            onChange={handleFileChange}
            className="hidden"
          />
        </label>

        {/* Optional Defaults */}
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              Môn mặc định (nếu file không ghi)
            </label>
            <select
              value={fallbackSubject}
              onChange={(e) => {
                setFallbackSubject(e.target.value);
                setPreview(null);
              }}
              className="input-field"
            >
              <option value="">-- Đọc từ file --</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.code}>
                  {s.code} — {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              Chương mặc định (nếu file không ghi)
            </label>
            <input
              value={fallbackChapter}
              onChange={(e) => {
                setFallbackChapter(e.target.value);
                setPreview(null);
              }}
              placeholder="VD: Chương 1"
              className="input-field"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              Dạng câu hỏi mặc định
            </label>
            <select
              value={fallbackType}
              onChange={(e) => {
                setFallbackType(e.target.value);
                setPreview(null);
              }}
              className="input-field"
            >
              <option value="">-- Tự nhận diện --</option>
              <option value="multiple_choice">Trắc nghiệm</option>
              <option value="cloze">Điền khuyết (Cloze)</option>
              <option value="short_answer">Tự luận ngắn</option>
            </select>
          </div>
        </div>

        {/* Optional Mock Exam wrapper */}
        <div className="rounded-lg border border-border bg-muted/20 p-3.5">
          <label className="flex items-center gap-2 text-xs font-medium">
            <input
              type="checkbox"
              checked={asMockExam}
              onChange={(e) => {
                setAsMockExam(e.target.checked);
                setPreview(null);
              }}
              className="rounded border-border"
            />
            Đóng gói danh sách câu trắc nghiệm này thành một Bộ Đề Thi Thử (nếu file JSON chưa khai báo sẵn <code>type: &quot;mock_exam&quot;</code>)
          </label>
          {asMockExam && (
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs text-muted-foreground">
                  Tên đề thi thử *
                </label>
                <input
                  value={examTitle}
                  onChange={(e) => setExamTitle(e.target.value)}
                  placeholder="VD: Đề thi thử số 1 (50 câu)"
                  className="input-field"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-muted-foreground">
                  Mã đề (tùy chọn)
                </label>
                <input
                  value={examId}
                  onChange={(e) => setExamId(e.target.value)}
                  placeholder="VD: MKTDL_DE_01"
                  className="input-field"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-muted-foreground">
                  Thời gian làm bài (phút)
                </label>
                <input
                  type="number"
                  min={5}
                  max={300}
                  value={examDuration}
                  onChange={(e) => setExamDuration(Number(e.target.value))}
                  className="input-field"
                />
              </div>
            </div>
          )}
        </div>

        {/* Raw editor */}
        <div>
          <label className="mb-1 block text-xs font-medium text-muted-foreground">
            Nội dung {format.toUpperCase()}
          </label>
          <textarea
            rows={8}
            value={content}
            onChange={(e) => {
              setContent(e.target.value);
              setPreview(null);
            }}
            placeholder={
              format === "json"
                ? 'Dán nội dung JSON vào đây hoặc chọn file ở trên...'
                : 'Dán nội dung CSV (dòng đầu là tiêu đề cột) hoặc chọn file ở trên...'
            }
            className="input-field font-mono text-xs"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={handlePreview}
            disabled={validating || !content.trim()}
            className="btn-primary"
          >
            <Eye className="h-4 w-4" />
            {validating
              ? "Đang kiểm tra cú pháp..."
              : "Kiểm tra & Xem trước dữ liệu"}
          </button>
        </div>
      </div>

      {/* Step 3, 4, 5: Validation Summary, Issues, Preview & Confirm */}
      {preview && (
        <div className="card-surface space-y-5 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold">
                Bước 3–5: Bản xem trước & Xác nhận Import
              </h2>
              {preview.mockExam && (
                <p className="mt-0.5 text-xs text-primary">
                  Sẽ tạo Bộ đề thi thử: <strong>{preview.mockExam.title}</strong> (
                  {preview.mockExam.duration_minutes} phút • Môn{" "}
                  {preview.mockExam.subject_code})
                </p>
              )}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs text-muted-foreground">Hợp lệ (câu mới)</p>
              <p className="mt-1 text-xl font-bold text-emerald-600">
                {preview.summary.validNewCount}
              </p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs text-muted-foreground">Thẻ FSRS sẽ tạo</p>
              <p className="mt-1 text-xl font-bold text-blue-600">
                {preview.summary.totalFsrsCardsToCreate}
              </p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs text-muted-foreground">Lỗi cú pháp / thiếu trường</p>
              <p className="mt-1 text-xl font-bold text-red-600">
                {preview.summary.errorCount + preview.summary.duplicateInFileCount}
              </p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs text-muted-foreground">Trùng ID trong hệ thống</p>
              <p className="mt-1 text-xl font-bold text-amber-600">
                {preview.summary.duplicateInDbCount}
              </p>
            </div>
          </div>

          {/* Issues list */}
          {preview.issues.length > 0 && (
            <div className="space-y-2 rounded-lg border border-red-200 bg-red-50/70 p-4 dark:border-red-900 dark:bg-red-950/30">
              <p className="flex items-center gap-2 text-xs font-semibold text-red-700 dark:text-red-300">
                <AlertCircle className="h-4 w-4" />
                Chi tiết cảnh báo & lỗi ({preview.issues.length})
              </p>
              <ul className="max-h-48 space-y-1 overflow-y-auto text-xs">
                {preview.issues.map((iss, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="shrink-0 font-mono font-semibold">
                      [Dòng {iss.rowNumber}]
                    </span>
                    <span>{iss.message}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Duplicate DB option */}
          {preview.summary.duplicateInDbCount > 0 && (
            <label className="flex items-center gap-2.5 rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              <input
                type="checkbox"
                checked={skipDuplicates}
                onChange={(e) => setSkipDuplicates(e.target.checked)}
              />
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                Bỏ qua {preview.summary.duplicateInDbCount} câu đã trùng ID trong hệ thống (không ghi đè dữ liệu cũ), chỉ import các câu mới.
              </span>
            </label>
          )}

          {/* Preview Table */}
          {preview.previewItems.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-muted/50 text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2">ID</th>
                    <th className="px-3 py-2">Môn / Chương</th>
                    <th className="px-3 py-2">Dạng</th>
                    <th className="px-3 py-2">Nội dung câu hỏi</th>
                    <th className="px-3 py-2">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {preview.previewItems.map((it) => (
                    <tr key={it.external_id + it.rowNumber}>
                      <td className="whitespace-nowrap px-3 py-2 font-mono font-medium">
                        {it.external_id}
                      </td>
                      <td className="px-3 py-2">
                        <span className="font-semibold">{it.subject_code}</span>
                        {it.chapter_name && (
                          <span className="block text-[11px] text-muted-foreground">
                            {it.chapter_name}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2">
                        {it.item_type === "multiple_choice"
                          ? "Trắc nghiệm"
                          : it.item_type === "cloze"
                          ? `Điền khuyết (${it.cloze_answers.length} ô)`
                          : "Tự luận ngắn"}
                      </td>
                      <td className="max-w-md px-3 py-2">
                        <p className="line-clamp-2">{it.question}</p>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2">
                        {it.status === "ready" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" />
                            Sẵn sàng
                          </span>
                        ) : it.status === "duplicate_in_db" ? (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                            Trùng ID
                          </span>
                        ) : (
                          <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-medium text-red-700 dark:bg-red-950 dark:text-red-300">
                            Lỗi
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex items-center justify-between border-t border-border pt-4">
            <p className="text-xs text-muted-foreground">
              {canCommit
                ? "Dữ liệu đã sẵn sàng. Nhấn xác nhận để lưu vào Supabase."
                : "Hãy khắc phục các dòng lỗi hoặc bật tùy chọn bỏ qua câu trùng ID để tiếp tục."}
            </p>
            <button
              type="button"
              onClick={handleCommit}
              disabled={!canCommit || committing}
              className="btn-primary"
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
