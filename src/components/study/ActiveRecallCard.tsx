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

const RATING_STYLES: Record<
  FsrsRatingValue,
  { label: string; sub: string; cls: string }
> = {
  1: {
    label: "Again",
    sub: "Quên",
    cls: "border-brand-rust/40 bg-brand-rust/10 text-brand-rust hover:bg-brand-rust hover:text-white",
  },
  2: {
    label: "Hard",
    sub: "Khó",
    cls: "border-amber-500/40 bg-amber-500/10 text-amber-700 hover:bg-amber-600 hover:text-white dark:text-amber-300",
  },
  3: {
    label: "Good",
    sub: "Tốt",
    cls: "border-brand-cyan/50 bg-brand-cyan/10 text-brand-teal hover:bg-brand-cyan hover:text-brand-deep dark:text-brand-ice",
  },
  4: {
    label: "Easy",
    sub: "Dễ",
    cls: "border-brand-teal/40 bg-brand-ice/40 text-brand-deep hover:bg-brand-teal hover:text-white dark:bg-brand-teal/50 dark:text-brand-ice",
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

  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<AiGradeResult | null>(null);
  const [aiError, setAiError] = useState("");

  useEffect(() => {
    setRevealed(false);
    setUserInput("");
    setSelectedMcq("");
    setAiResult(null);
    setAiError("");
  }, [card.id]);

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
      if (!res.ok) throw new Error(json.error || "AI tạm bận");
      setAiResult(json.result);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Lỗi AI");
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="card-surface overflow-hidden">
      {/* Slim Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-5 py-2.5 text-xs">
        <div className="flex items-center gap-2">
          {card.subject && (
            <span className="rounded-md bg-brand-deep px-2 py-0.5 font-semibold text-brand-ice">
              {card.subject.code}
            </span>
          )}
          <span className="text-muted-foreground">
            {item.item_type === "cloze"
              ? `Điền khuyết #${card.cloze_index}`
              : item.item_type === "short_answer"
              ? "Tự luận"
              : "Trắc nghiệm"}
          </span>
          {item.chapter && (
            <span className="text-muted-foreground">· {item.chapter.name}</span>
          )}
        </div>
        <span className="text-[11px] text-muted-foreground">
          Ôn {card.reps}
          {card.lapses > 0 ? ` · Quên ${card.lapses}` : ""}
        </span>
      </div>

      {/* Body */}
      <div className="space-y-5 p-6">
        {item.item_type === "cloze" && (
          <div className="space-y-4">
            {(item.cloze_answers?.length || 0) > 1 && (
              <div className="flex justify-end">
                <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={hideAllCloze}
                    onChange={(e) => setHideAllCloze(e.target.checked)}
                  />
                  Ẩn hết chỗ khuyết
                </label>
              </div>
            )}

            <div className="rounded-2xl bg-muted/35 p-5 text-base leading-loose">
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
                        className={`mx-1 inline-block rounded-lg border px-2.5 py-0.5 font-mono text-sm font-semibold ${
                          isTarget
                            ? "border-brand-cyan bg-brand-cyan/15 text-brand-teal dark:text-brand-ice"
                            : "border-border bg-muted text-muted-foreground"
                        }`}
                      >
                        {seg.hint ? `[${seg.hint}]` : `[...]`}
                      </span>
                    );
                  }

                  return (
                    <span
                      key={idx}
                      className={`mx-1 inline-block rounded-lg px-2 py-0.5 font-semibold ${
                        isTarget
                          ? "bg-brand-cyan/20 text-brand-deep dark:text-brand-ice"
                          : "bg-muted"
                      }`}
                    >
                      {seg.content}
                    </span>
                  );
                }
              )}
            </div>

            <input
              value={userInput}
              onChange={(e) => setUserInput(e.target.value)}
              disabled={revealed}
              placeholder="Gõ đáp án (tùy chọn)..."
              className="input-field"
            />

            {revealed && item.explanation && (
              <p className="rounded-xl bg-muted/40 p-3.5 text-xs leading-relaxed text-muted-foreground">
                <strong className="text-foreground">Giải thích: </strong>
                {item.explanation}
              </p>
            )}
          </div>
        )}

        {item.item_type === "short_answer" && (
          <div className="space-y-4">
            <p className="text-lg font-semibold leading-relaxed">
              {item.question}
            </p>

            <textarea
              rows={4}
              value={userInput}
              onChange={(e) => setUserInput(e.target.value)}
              placeholder="Nhập câu trả lời của bạn..."
              className="input-field min-h-[110px] resize-y leading-relaxed"
            />

            {revealed && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-brand-cyan/40 bg-brand-ice/20 p-4 dark:bg-brand-teal/30">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-teal dark:text-brand-ice">
                    Đáp án mẫu
                  </p>
                  <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed">
                    {item.correct_answer}
                  </p>
                </div>

                {item.key_points && item.key_points.length > 0 && (
                  <div className="rounded-xl border border-border p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Ý chính
                    </p>
                    <ul className="mt-2 space-y-1.5 text-sm">
                      {item.key_points.map((kp, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-cyan" />
                          <span>{kp}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {item.explanation && (
                  <p className="rounded-xl bg-muted/40 p-3.5 text-xs text-muted-foreground">
                    <strong className="text-foreground">Ghi chú: </strong>
                    {item.explanation}
                  </p>
                )}

                {aiAvailable && (
                  <div className="rounded-xl border border-border p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                        <Sparkles className="h-3.5 w-3.5 text-brand-cyan" />
                        AI nhận xét
                      </span>
                      <button
                        type="button"
                        onClick={handleAskAI}
                        disabled={aiLoading || !userInput.trim()}
                        className="btn-secondary px-3 py-1 text-xs"
                      >
                        {aiLoading ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          "Chấm ý"
                        )}
                      </button>
                    </div>

                    {aiError && (
                      <p className="mt-2 text-xs text-brand-rust">{aiError}</p>
                    )}

                    {aiResult && (
                      <div className="mt-3 space-y-2.5 border-t border-border pt-3 text-xs">
                        <div className="flex items-center justify-between">
                          <span>
                            Đầy đủ:{" "}
                            <strong className="text-brand-cyan">
                              {aiResult.completeness_score}%
                            </strong>
                          </span>
                          <span className="rounded-lg bg-brand-ice/40 px-2 py-0.5 font-semibold text-brand-deep dark:bg-brand-teal dark:text-brand-ice">
                            Gợi ý: {aiResult.suggested_rating}
                          </span>
                        </div>

                        {aiResult.covered_points.length > 0 && (
                          <ul className="space-y-1">
                            {aiResult.covered_points.map((p, i) => (
                              <li key={i} className="flex items-start gap-1.5">
                                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-cyan" />
                                <span>{p}</span>
                              </li>
                            ))}
                          </ul>
                        )}

                        {aiResult.missing_points.length > 0 && (
                          <ul className="space-y-1 text-brand-rust">
                            {aiResult.missing_points.map((p, i) => (
                              <li key={i} className="flex items-start gap-1.5">
                                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                <span>Thiếu: {p}</span>
                              </li>
                            ))}
                          </ul>
                        )}

                        {aiResult.inaccuracies.length > 0 && (
                          <ul className="space-y-1 text-brand-rust">
                            {aiResult.inaccuracies.map((p, i) => (
                              <li key={i} className="flex items-start gap-1.5">
                                <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                <span>{p}</span>
                              </li>
                            ))}
                          </ul>
                        )}

                        {aiResult.feedback && (
                          <p className="text-muted-foreground">
                            {aiResult.feedback}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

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
                  const isWrong = revealed && selectedMcq === key && !isCorrect;
                  const isPicked = !revealed && selectedMcq === key;

                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={revealed}
                      onClick={() => setSelectedMcq(key)}
                      className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left text-sm transition-all ${
                        isCorrect
                          ? "border-brand-cyan bg-brand-cyan/15 font-medium"
                          : isWrong
                          ? "border-brand-rust bg-brand-rust/10 text-brand-rust"
                          : isPicked
                          ? "border-brand-teal bg-brand-ice/30 font-medium dark:bg-brand-teal/40"
                          : "border-border hover:bg-muted/40"
                      }`}
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-muted text-xs font-semibold">
                        {key}
                      </span>
                      <span className="pt-0.5">{text}</span>
                    </button>
                  );
                })}
            </div>
            {revealed && item.explanation && (
              <p className="rounded-xl bg-muted/40 p-3.5 text-xs text-muted-foreground">
                <strong className="text-foreground">Giải thích: </strong>
                {item.explanation}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="border-t border-border bg-muted/25 px-6 py-4">
        {!revealed ? (
          <button
            type="button"
            onClick={() => setRevealed(true)}
            className="btn-primary w-full py-3"
          >
            <Eye className="h-4 w-4" />
            Hiện đáp án
          </button>
        ) : (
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
                  <span className="text-[11px] opacity-80">
                    {preview?.intervalText || meta.sub}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
