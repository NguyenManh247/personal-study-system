"use client";

import React, { useEffect, useState } from "react";
import {
  Eye,
  Sparkles,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Loader2,
} from "lucide-react";
import { parseClozeSegments } from "@/lib/cloze";
import type {
  AiGradeResult,
  FsrsCardRow,
  FsrsRatingValue,
  RatingPreview,
} from "@/types/study";

export interface ReviewQueueCard extends FsrsCardRow {
  ratingPreviews: RatingPreview[];
}

interface ActiveRecallCardProps {
  card: ReviewQueueCard;
  aiAvailable: boolean;
  submitting: boolean;
  onRate: (rating: FsrsRatingValue) => void;
}

const RATING_STYLES: Record<FsrsRatingValue, { label: string; sub: string; cls: string }> = {
  1: {
    label: "1. Again",
    sub: "Quên",
    cls: "border-red-300 bg-red-50 text-red-700 hover:bg-red-100 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300",
  },
  2: {
    label: "2. Hard",
    sub: "Khó",
    cls: "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-300",
  },
  3: {
    label: "3. Good",
    sub: "Tốt",
    cls: "border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300",
  },
  4: {
    label: "4. Easy",
    sub: "Dễ",
    cls: "border-blue-300 bg-blue-50 text-blue-700 hover:bg-blue-100 dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-300",
  },
};

export function ActiveRecallCard({
  card,
  aiAvailable,
  submitting,
  onRate,
}: ActiveRecallCardProps) {
  const item = card.item;
  const [revealed, setRevealed] = useState(false);
  const [userInput, setUserInput] = useState("");
  const [hideAllCloze, setHideAllCloze] = useState(false);
  const [selectedMcq, setSelectedMcq] = useState("");

  // AI Grader state
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<AiGradeResult | null>(null);
  const [aiError, setAiError] = useState("");

  // Reset per card
  useEffect(() => {
    setRevealed(false);
    setUserInput("");
    setSelectedMcq("");
    setAiResult(null);
    setAiError("");
  }, [card.id]);

  // Keyboard shortcuts: 1-4 after reveal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === "TEXTAREA" ||
        document.activeElement?.tagName === "INPUT"
      ) {
        return;
      }
      if (!revealed && (e.key === " " || e.key === "Enter")) {
        e.preventDefault();
        setRevealed(true);
      } else if (revealed && !submitting) {
        if (e.key === "1") onRate(1);
        else if (e.key === "2") onRate(2);
        else if (e.key === "3") onRate(3);
        else if (e.key === "4") onRate(4);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [revealed, submitting, onRate]);

  if (!item) return null;

  const handleAskAI = async () => {
    if (!userInput.trim()) return;
    setAiLoading(true);
    setAiError("");
    try {
      const res = await fetch("/api/ai/grade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: item.question,
          userAnswer: userInput.trim(),
          modelAnswer: item.correct_answer || "",
          keyPoints: item.key_points || [],
          explanation: item.explanation || "",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "AI không thể nhận xét lúc này");
      setAiResult(json.result);
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : "Lỗi gọi AI nhận xét câu trả lời"
      );
    } finally {
      setAiLoading(false);
    }
  };

  const stateBadge =
    card.state === 0
      ? "Thẻ mới"
      : card.state === 1
      ? "Đang học"
      : card.state === 2
      ? "Ôn tập"
      : "Học lại";

  return (
    <div className="card-surface overflow-hidden">
      {/* Card Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/30 px-5 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          {card.subject && (
            <span
              className="rounded px-2 py-0.5 font-semibold text-white"
              style={{ backgroundColor: card.subject.color }}
            >
              {card.subject.code}
            </span>
          )}
          <span className="rounded bg-muted px-2 py-0.5 font-medium">
            {item.item_type === "cloze"
              ? `Điền khuyết • Vị trí #${card.cloze_index}`
              : item.item_type === "short_answer"
              ? "Tự luận ngắn"
              : "Trắc nghiệm (Ôn FSRS)"}
          </span>
          <span className="rounded-full border border-border px-2 py-0.5 text-muted-foreground">
            {stateBadge}
          </span>
          {item.chapter && (
            <span className="text-muted-foreground">• {item.chapter.name}</span>
          )}
        </div>
        <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
          <span>ID: {item.external_id}</span>
          <span>Ôn: {card.reps}</span>
          {card.lapses > 0 && (
            <span className="text-red-600 dark:text-red-400">
              Quên: {card.lapses}
            </span>
          )}
        </div>
      </div>

      {/* Card Body */}
      <div className="space-y-5 p-6">
        {/* 1. CLOZE DELETION */}
        {item.item_type === "cloze" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-muted-foreground">
                Chủ động nhớ lại từ/cụm từ bị khuyết bên dưới:
              </p>
              {(item.cloze_answers?.length || 0) > 1 && (
                <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={hideAllCloze}
                    onChange={(e) => setHideAllCloze(e.target.checked)}
                  />
                  Ẩn tất cả các vị trí khuyết
                </label>
              )}
            </div>

            <div className="rounded-xl border border-border bg-muted/20 p-5 text-base leading-loose">
              {parseClozeSegments(item.question, item.cloze_answers).map(
                (seg, idx) => {
                  if (seg.type === "text") {
                    return <span key={idx}>{seg.content}</span>;
                  }
                  const isTarget = seg.clozeIndex === card.cloze_index;
                  const shouldMask = !revealed && (isTarget || hideAllCloze);

                  if (shouldMask) {
                    return (
                      <span
                        key={idx}
                        className={`mx-1 inline-block rounded-md border px-2.5 py-0.5 font-mono text-sm font-semibold ${
                          isTarget
                            ? "border-primary bg-primary/15 text-primary"
                            : "border-border bg-muted text-muted-foreground"
                        }`}
                      >
                        {seg.hint ? `[${seg.hint}]` : `[... #${seg.clozeIndex}]`}
                      </span>
                    );
                  }

                  return (
                    <span
                      key={idx}
                      className={`mx-1 inline-block rounded-md px-2 py-0.5 font-semibold ${
                        isTarget
                          ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
                          : "bg-muted text-foreground"
                      }`}
                    >
                      {seg.content}
                    </span>
                  );
                }
              )}
            </div>

            {/* Optional typing practice */}
            <div>
              <label className="mb-1 block text-xs text-muted-foreground">
                Gõ câu trả lời của bạn (tùy chọn — hoặc chỉ suy nghĩ rồi bấm Hiện đáp án)
              </label>
              <input
                value={userInput}
                onChange={(e) => setUserInput(e.target.value)}
                disabled={revealed}
                placeholder="Nhập cụm từ bạn nhớ cho vị trí đang khuyết..."
                className="input-field"
              />
            </div>

            {revealed && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-sm dark:border-emerald-900 dark:bg-emerald-950/40">
                <p className="font-semibold text-emerald-900 dark:text-emerald-200">
                  Đáp án vị trí #{card.cloze_index}:{" "}
                  {item.cloze_answers.find((b) => b.index === card.cloze_index)
                    ?.answer || ""}
                </p>
                {userInput.trim() && (
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    Bạn đã nhập: <strong className="text-foreground">{userInput}</strong>
                  </p>
                )}
                {item.explanation && (
                  <p className="mt-2 border-t border-emerald-200/70 pt-2 text-xs leading-relaxed text-muted-foreground dark:border-emerald-900">
                    <strong className="text-foreground">Giải thích: </strong>
                    {item.explanation}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* 2. SHORT ANSWER (ESSAY ACTIVE RECALL) */}
        {item.item_type === "short_answer" && (
          <div className="space-y-4">
            <div className="rounded-xl border border-border bg-muted/20 p-5">
              <p className="text-base font-semibold leading-relaxed">
                {item.question}
              </p>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Câu trả lời tự luận của bạn (tự trình bày trước khi đối chiếu đáp án mẫu)
              </label>
              <textarea
                rows={5}
                value={userInput}
                onChange={(e) => setUserInput(e.target.value)}
                placeholder="Gõ các ý chính hoặc câu trả lời của bạn vào đây (ô có thể kéo giãn)..."
                className="input-field min-h-[120px] resize-y leading-relaxed"
              />
            </div>

            {revealed && (
              <div className="space-y-4">
                <div className="grid gap-4 lg:grid-cols-2">
                  {/* User Answer */}
                  <div className="rounded-xl border border-border bg-muted/20 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Câu trả lời của bạn
                    </p>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">
                      {userInput.trim() || "(Bạn không nhập văn bản — tự nhớ trong đầu)"}
                    </p>
                  </div>

                  {/* Model Answer */}
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 dark:border-emerald-900 dark:bg-emerald-950/30">
                    <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
                      Đáp án mẫu
                    </p>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">
                      {item.correct_answer}
                    </p>
                  </div>
                </div>

                {/* Required Key Points */}
                {item.key_points && item.key_points.length > 0 && (
                  <div className="rounded-xl border border-border p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Các ý chính cần đạt ({item.key_points.length} ý)
                    </p>
                    <ul className="mt-2 space-y-1.5 text-sm">
                      {item.key_points.map((kp, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                          <span>{kp}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {item.explanation && (
                  <div className="rounded-xl bg-muted/40 p-3.5 text-xs leading-relaxed text-muted-foreground">
                    <strong className="text-foreground">Giải thích bổ sung: </strong>
                    {item.explanation}
                  </div>
                )}

                {/* AI Grader Assistant */}
                <div className="rounded-xl border border-border bg-card p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-primary" />
                      <span className="text-xs font-semibold">
                        Trợ lý AI nhận xét theo ý nghĩa
                      </span>
                    </div>
                    {aiAvailable ? (
                      <button
                        type="button"
                        onClick={handleAskAI}
                        disabled={aiLoading || !userInput.trim()}
                        className="btn-secondary px-3 py-1.5 text-xs"
                      >
                        {aiLoading ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Đang phân tích...
                          </>
                        ) : (
                          "Nhờ AI nhận xét câu trả lời"
                        )}
                      </button>
                    ) : (
                      <span className="text-[11px] text-muted-foreground">
                        Chưa cấu hình API Key — đang dùng chế độ tự đối chiếu
                      </span>
                    )}
                  </div>

                  {aiError && (
                    <p className="mt-2 text-xs text-red-600 dark:text-red-400">
                      {aiError}
                    </p>
                  )}

                  {aiResult && (
                    <div className="mt-3 space-y-3 border-t border-border pt-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>
                          Mức độ đầy đủ:{" "}
                          <strong className="text-sm text-primary">
                            {aiResult.completeness_score}%
                          </strong>
                        </span>
                        <span className="rounded-full bg-primary/10 px-2.5 py-0.5 font-semibold text-primary">
                          AI gợi ý: {aiResult.suggested_rating} (bạn vẫn là người quyết định)
                        </span>
                      </div>

                      {aiResult.covered_points.length > 0 && (
                        <div>
                          <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                            Ý chính đã đạt được:
                          </p>
                          <ul className="mt-1 space-y-1">
                            {aiResult.covered_points.map((p, i) => (
                              <li key={i} className="flex items-start gap-1.5">
                                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                                <span>{p}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {aiResult.missing_points.length > 0 && (
                        <div>
                          <p className="font-semibold text-amber-700 dark:text-amber-400">
                            Ý còn thiếu:
                          </p>
                          <ul className="mt-1 space-y-1">
                            {aiResult.missing_points.map((p, i) => (
                              <li key={i} className="flex items-start gap-1.5">
                                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                                <span>{p}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {aiResult.inaccuracies.length > 0 && (
                        <div>
                          <p className="font-semibold text-red-700 dark:text-red-400">
                            Nội dung chưa chính xác:
                          </p>
                          <ul className="mt-1 space-y-1">
                            {aiResult.inaccuracies.map((p, i) => (
                              <li key={i} className="flex items-start gap-1.5">
                                <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                                <span>{p}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {aiResult.feedback && (
                        <p className="rounded-lg bg-muted/50 p-2.5 leading-relaxed text-muted-foreground">
                          <strong className="text-foreground">Nhận xét: </strong>
                          {aiResult.feedback}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* 3. MULTIPLE CHOICE IN FSRS QUEUE (Previously wrong questions) */}
        {item.item_type === "multiple_choice" && (
          <div className="space-y-4">
            <p className="text-base font-medium leading-relaxed">
              {item.question}
            </p>
            <div className="space-y-2">
              {item.options &&
                Object.entries(item.options).map(([key, text]) => {
                  const isCorrect =
                    revealed &&
                    key.toUpperCase() ===
                      String(item.correct_answer || "").toUpperCase();
                  const isWrongSelected =
                    revealed && selectedMcq === key && !isCorrect;
                  const isPicked = !revealed && selectedMcq === key;

                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={revealed}
                      onClick={() => setSelectedMcq(key)}
                      className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left text-sm transition-all ${
                        isCorrect
                          ? "border-emerald-500 bg-emerald-50 text-emerald-950 dark:bg-emerald-950/50 dark:text-emerald-100"
                          : isWrongSelected
                          ? "border-red-500 bg-red-50 text-red-950 dark:bg-red-950/50 dark:text-red-100"
                          : isPicked
                          ? "border-primary bg-primary/10 font-medium"
                          : "border-border hover:bg-muted/40"
                      }`}
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-muted text-xs font-semibold">
                        {key}
                      </span>
                      <span className="pt-0.5">{text}</span>
                    </button>
                  );
                })}
            </div>
            {revealed && item.explanation && (
              <div className="rounded-xl bg-muted/40 p-3.5 text-xs leading-relaxed text-muted-foreground">
                <strong className="text-foreground">Giải thích: </strong>
                {item.explanation}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Action Footer */}
      <div className="border-t border-border bg-muted/20 px-6 py-4">
        {!revealed ? (
          <button
            type="button"
            onClick={() => setRevealed(true)}
            className="btn-primary w-full py-3"
          >
            <Eye className="h-4 w-4" />
            Hiện đáp án (Phím Space)
          </button>
        ) : (
          <div className="space-y-2.5">
            <p className="text-center text-xs text-muted-foreground">
              Đánh giá mức độ ghi nhớ của bạn để FSRS tính lịch ôn tiếp theo:
            </p>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {([1, 2, 3, 4] as FsrsRatingValue[]).map((r) => {
                const preview = card.ratingPreviews?.find((p) => p.rating === r);
                const meta = RATING_STYLES[r];
                return (
                  <button
                    key={r}
                    type="button"
                    disabled={submitting}
                    onClick={() => onRate(r)}
                    className={`flex flex-col items-center rounded-xl border px-3 py-2.5 transition-colors disabled:opacity-50 ${meta.cls}`}
                  >
                    <span className="text-sm font-semibold">{meta.label}</span>
                    <span className="text-[11px] opacity-80">{meta.sub}</span>
                    <span className="mt-1 rounded bg-background/70 px-2 py-0.5 text-[11px] font-medium">
                      {preview?.intervalText || "—"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
