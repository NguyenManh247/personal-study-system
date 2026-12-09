import type { ClozeBlank } from "@/types/study";

const ANKI_CLOZE_REGEX = /\{\{c(\d+)::([^}:]+?)(?:::([^}]+?))?\}\}/g;
const BRACKET_PLACEHOLDER_REGEX = /\[\.\.\.\]|\[___\]|___+/g;

export interface ParsedClozeSegment {
  type: "text" | "blank";
  content: string;
  clozeIndex?: number;
  hint?: string;
}

/**
 * Extracts cloze blanks from either:
 * 1) Anki syntax: "Hàng hóa có {{c1::Giá trị sử dụng}} và {{c2::Giá trị}}."
 * 2) Bracket syntax + provided answers array: "Hàng hóa có [...] và [...]." + ["Giá trị sử dụng", "Giá trị"]
 */
export function extractClozeBlanks(
  question: string,
  providedAnswers?: Array<string | ClozeBlank>
): ClozeBlank[] {
  const fromAnki: ClozeBlank[] = [];
  let match: RegExpExecArray | null;
  const regex = new RegExp(ANKI_CLOZE_REGEX.source, "g");
  while ((match = regex.exec(question)) !== null) {
    fromAnki.push({
      index: Number(match[1]),
      answer: match[2].trim(),
      hint: match[3]?.trim() || undefined,
    });
  }
  if (fromAnki.length > 0) {
    // Deduplicate by index keeping order
    const seen = new Map<number, ClozeBlank>();
    for (const b of fromAnki) {
      if (!seen.has(b.index)) {
        seen.set(b.index, b);
      } else {
        const existing = seen.get(b.index)!;
        existing.answer = `${existing.answer} / ${b.answer}`;
      }
    }
    return Array.from(seen.values()).sort((a, b) => a.index - b.index);
  }

  if (providedAnswers && providedAnswers.length > 0) {
    return providedAnswers
      .map((item, idx) => {
        if (typeof item === "string") {
          return { index: idx + 1, answer: item.trim() };
        }
        return {
          index: Number(item.index) || idx + 1,
          answer: String(item.answer ?? "").trim(),
          hint: item.hint?.trim() || undefined,
        };
      })
      .filter((b) => b.answer.length > 0);
  }

  return [];
}

/**
 * Splits a cloze question into renderable text + blank segments.
 */
export function parseClozeSegments(
  question: string,
  clozeAnswers: ClozeBlank[] = []
): ParsedClozeSegment[] {
  const segments: ParsedClozeSegment[] = [];

  // Check if Anki {{c1::...}} syntax is present
  if (ANKI_CLOZE_REGEX.test(question)) {
    const regex = new RegExp(ANKI_CLOZE_REGEX.source, "g");
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(question)) !== null) {
      if (match.index > lastIndex) {
        segments.push({
          type: "text",
          content: question.slice(lastIndex, match.index),
        });
      }
      segments.push({
        type: "blank",
        content: match[2].trim(),
        clozeIndex: Number(match[1]),
        hint: match[3]?.trim(),
      });
      lastIndex = regex.lastIndex;
    }
    if (lastIndex < question.length) {
      segments.push({ type: "text", content: question.slice(lastIndex) });
    }
    return segments;
  }

  // Otherwise handle [...] placeholders matched with clozeAnswers in order
  const regex = new RegExp(BRACKET_PLACEHOLDER_REGEX.source, "g");
  let lastIndex = 0;
  let blankCounter = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(question)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        type: "text",
        content: question.slice(lastIndex, match.index),
      });
    }
    const blankInfo = clozeAnswers[blankCounter];
    blankCounter += 1;
    segments.push({
      type: "blank",
      content: blankInfo?.answer || "???",
      clozeIndex: blankInfo?.index || blankCounter,
      hint: blankInfo?.hint,
    });
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < question.length) {
    segments.push({ type: "text", content: question.slice(lastIndex) });
  }
  return segments;
}

/**
 * Returns plain readable text with all blanks filled in (for previews/library).
 */
export function renderClozePlainText(
  question: string,
  clozeAnswers: ClozeBlank[] = []
): string {
  const segs = parseClozeSegments(question, clozeAnswers);
  return segs
    .map((s) => (s.type === "blank" ? `[${s.content}]` : s.content))
    .join("");
}
