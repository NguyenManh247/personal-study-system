"use client";

import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";
import type { Chapter, ItemType, StudyItem, SubjectSummary } from "@/types/study";

interface ItemFormModalProps {
  open: boolean;
  editingItem: StudyItem | null;
  subjects: SubjectSummary[];
  onClose: () => void;
  onSaved: () => void;
}

export function ItemFormModal({
  open,
  editingItem,
  subjects,
  onClose,
  onSaved,
}: ItemFormModalProps) {
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);

  const [externalId, setExternalId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [chapterId, setChapterId] = useState("");
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [itemType, setItemType] = useState<ItemType>("short_answer");
  const [question, setQuestion] = useState("");

  // MCQ fields
  const [optA, setOptA] = useState("");
  const [optB, setOptB] = useState("");
  const [optC, setOptC] = useState("");
  const [optD, setOptD] = useState("");
  const [mcqCorrect, setMcqCorrect] = useState("A");

  // Cloze fields
  const [clozeAnswersText, setClozeAnswersText] = useState("");

  // Short answer fields
  const [modelAnswer, setModelAnswer] = useState("");
  const [keyPointsText, setKeyPointsText] = useState("");

  // Common fields
  const [explanation, setExplanation] = useState("");
  const [tagsText, setTagsText] = useState("");

  useEffect(() => {
    if (!open) return;
    if (editingItem) {
      setExternalId(editingItem.external_id);
      setSubjectId(editingItem.subject_id);
      setChapterId(editingItem.chapter_id || "");
      setItemType(editingItem.item_type);
      setQuestion(editingItem.question);
      setOptA(editingItem.options?.A || "");
      setOptB(editingItem.options?.B || "");
      setOptC(editingItem.options?.C || "");
      setOptD(editingItem.options?.D || "");
      setMcqCorrect(editingItem.correct_answer || "A");
      setClozeAnswersText(
        (editingItem.cloze_answers || []).map((b) => b.answer).join("\n")
      );
      setModelAnswer(editingItem.correct_answer || "");
      setKeyPointsText((editingItem.key_points || []).join("\n"));
      setExplanation(editingItem.explanation || "");
      setTagsText((editingItem.tags || []).join(", "));
    } else {
      const firstSubj = subjects[0];
      setExternalId(
        `${firstSubj?.code || "ITEM"}_${Date.now().toString().slice(-5)}`
      );
      setSubjectId(firstSubj?.id || "");
      setChapterId("");
      setItemType(
        firstSubj?.exam_format === "multiple_choice"
          ? "multiple_choice"
          : "short_answer"
      );
      setQuestion("");
      setOptA("");
      setOptB("");
      setOptC("");
      setOptD("");
      setMcqCorrect("A");
      setClozeAnswersText("");
      setModelAnswer("");
      setKeyPointsText("");
      setExplanation("");
      setTagsText("");
    }
  }, [open, editingItem, subjects]);

  useEffect(() => {
    if (!subjectId) {
      setChapters([]);
      return;
    }
    fetch(`/api/chapters?subjectId=${subjectId}`)
      .then((r) => r.json())
      .then((d) => setChapters(d.chapters || []))
      .catch(() => setChapters([]));
  }, [subjectId]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const tags = tagsText
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);

      const options =
        itemType === "multiple_choice"
          ? {
              ...(optA.trim() ? { A: optA.trim() } : {}),
              ...(optB.trim() ? { B: optB.trim() } : {}),
              ...(optC.trim() ? { C: optC.trim() } : {}),
              ...(optD.trim() ? { D: optD.trim() } : {}),
            }
          : null;

      const clozeAnswers =
        itemType === "cloze"
          ? clozeAnswersText
              .split("\n")
              .map((s) => s.trim())
              .filter(Boolean)
          : [];

      const keyPoints =
        itemType === "short_answer"
          ? keyPointsText
              .split("\n")
              .map((s) => s.trim())
              .filter(Boolean)
          : [];

      const payload = {
        external_id: externalId.trim(),
        subject_id: subjectId,
        chapter_id: chapterId || null,
        item_type: itemType,
        question: question.trim(),
        options,
        correct_answer:
          itemType === "multiple_choice"
            ? mcqCorrect
            : itemType === "short_answer"
            ? modelAnswer.trim()
            : null,
        key_points: keyPoints,
        cloze_answers: clozeAnswers,
        explanation: explanation.trim(),
        tags,
      };

      const url = editingItem ? `/api/items/${editingItem.id}` : "/api/items";
      const method = editingItem ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Lưu nội dung thất bại");

      showToast(
        editingItem
          ? "Đã cập nhật nội dung (lịch sử ôn tập FSRS vẫn được giữ nguyên)."
          : "Đã thêm nội dung mới vào kho.",
        "success"
      );
      onSaved();
      onClose();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Lỗi khi lưu nội dung",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div className="card-surface max-h-[90vh] w-full max-w-2xl overflow-y-auto p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">
            {editingItem
              ? `Chỉnh sửa nội dung (${editingItem.external_id})`
              : "Thêm nội dung ôn tập thủ công"}
          </h2>
          <button onClick={onClose} className="rounded-md p-1 hover:bg-muted">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                Mã ID *
              </label>
              <input
                value={externalId}
                onChange={(e) => setExternalId(e.target.value)}
                disabled={Boolean(editingItem)}
                className="input-field font-mono"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                Môn học *
              </label>
              <select
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                disabled={Boolean(editingItem)}
                className="input-field"
                required
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                Dạng câu hỏi
              </label>
              <select
                value={itemType}
                onChange={(e) => setItemType(e.target.value as ItemType)}
                disabled={Boolean(editingItem)}
                className="input-field"
              >
                <option value="multiple_choice">Trắc nghiệm</option>
                <option value="cloze">Điền khuyết (Cloze)</option>
                <option value="short_answer">Tự luận ngắn</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              Chương học
            </label>
            <select
              value={chapterId}
              onChange={(e) => setChapterId(e.target.value)}
              className="input-field"
            >
              <option value="">-- Chưa phân chương --</option>
              {chapters.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              {itemType === "cloze"
                ? "Đoạn văn có chỗ khuyết * (dùng [...] hoặc {{c1::đáp án}})"
                : "Nội dung câu hỏi *"}
            </label>
            <textarea
              rows={3}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={
                itemType === "cloze"
                  ? "VD: Hàng hóa có hai thuộc tính cơ bản là [...] và [...]."
                  : "Nhập nội dung câu hỏi..."
              }
              className="input-field"
              required
            />
          </div>

          {itemType === "multiple_choice" && (
            <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">
                    Phương án A *
                  </label>
                  <input
                    value={optA}
                    onChange={(e) => setOptA(e.target.value)}
                    className="input-field"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">
                    Phương án B *
                  </label>
                  <input
                    value={optB}
                    onChange={(e) => setOptB(e.target.value)}
                    className="input-field"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">
                    Phương án C
                  </label>
                  <input
                    value={optC}
                    onChange={(e) => setOptC(e.target.value)}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">
                    Phương án D
                  </label>
                  <input
                    value={optD}
                    onChange={(e) => setOptD(e.target.value)}
                    className="input-field"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  Đáp án chính xác *
                </label>
                <select
                  value={mcqCorrect}
                  onChange={(e) => setMcqCorrect(e.target.value)}
                  className="input-field w-32"
                >
                  <option value="A">A</option>
                  <option value="B">B</option>
                  <option value="C">C</option>
                  <option value="D">D</option>
                </select>
              </div>
            </div>
          )}

          {itemType === "cloze" && (
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                Danh sách đáp án theo thứ tự các dấu [...] (mỗi dòng 1 đáp án; để trống nếu bạn đã dùng cú pháp {"{{c1::đáp án}}"})
              </label>
              <textarea
                rows={3}
                value={clozeAnswersText}
                onChange={(e) => setClozeAnswersText(e.target.value)}
                placeholder={"Giá trị sử dụng\nGiá trị"}
                className="input-field"
              />
            </div>
          )}

          {itemType === "short_answer" && (
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  Đáp án mẫu *
                </label>
                <textarea
                  rows={4}
                  value={modelAnswer}
                  onChange={(e) => setModelAnswer(e.target.value)}
                  placeholder="Nhập đáp án mẫu chuẩn của môn học..."
                  className="input-field"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  Các ý chính bắt buộc (mỗi ý 1 dòng — dùng để đối chiếu & AI chấm ý)
                </label>
                <textarea
                  rows={3}
                  value={keyPointsText}
                  onChange={(e) => setKeyPointsText(e.target.value)}
                  placeholder={"Ý chính 1\nÝ chính 2\nÝ chính 3"}
                  className="input-field"
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              Giải thích bổ sung
            </label>
            <textarea
              rows={2}
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              placeholder="Ghi chú, ví dụ hoặc giải thích..."
              className="input-field"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              Tags (ngăn cách bởi dấu phẩy)
            </label>
            <input
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="VD: chuong-1, trong-tam"
              className="input-field"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="btn-secondary"
            >
              Hủy
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? "Đang lưu..." : editingItem ? "Lưu thay đổi" : "Thêm nội dung"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
