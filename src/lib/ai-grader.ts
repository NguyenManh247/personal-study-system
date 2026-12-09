import type { AiGradeResult } from "@/types/study";

export interface AiGradeRequest {
  question: string;
  userAnswer: string;
  modelAnswer: string;
  keyPoints: string[];
  explanation?: string;
  provider?: "gemini" | "openai";
  model?: string;
}

export function getAvailableAiProviders() {
  return {
    gemini: Boolean(process.env.GEMINI_API_KEY?.trim()),
    openai: Boolean(process.env.OPENAI_API_KEY?.trim()),
  };
}

function buildGradingPrompt(req: AiGradeRequest): string {
  const keyPointsText =
    req.keyPoints.length > 0
      ? req.keyPoints.map((kp, i) => `${i + 1}. ${kp}`).join("\n")
      : "(Không có danh sách ý chính riêng — hãy dựa trên đáp án mẫu)";

  return `Bạn là trợ lý chấm bài tự luận ôn thi đại học bằng tiếng Việt.
Nguyên tắc quan trọng:
- CHỈ đánh giá dựa trên câu hỏi, đáp án mẫu, danh sách ý chính và giải thích được cung cấp bên dưới. Không bịa thêm kiến thức ngoài tài liệu.
- Đánh giá theo Ý NGHĨA, không yêu cầu người học viết giống nguyên văn từng chữ.
- Luôn trả về DUY NHẤT một đối tượng JSON hợp lệ (không bọc markdown, không giải thích ngoài JSON) theo đúng cấu trúc sau:
{
  "covered_points": ["Những ý chính người học đã trình bày đúng"],
  "missing_points": ["Những ý chính người học còn thiếu"],
  "inaccuracies": ["Những nội dung bị nhầm lẫn hoặc chưa chính xác (mảng rỗng nếu không có)"],
  "completeness_score": 0-100,
  "suggested_rating": "Again" | "Hard" | "Good" | "Easy",
  "feedback": "Nhận xét ngắn gọn, cụ thể, giúp người học nhớ lâu hơn trong 2-4 câu."
}

Quy ước gợi ý mức đánh giá FSRS:
- "Again": completeness_score < 40 hoặc hiểu sai bản chất.
- "Hard": completeness_score từ 40 đến 69, thiếu ý quan trọng hoặc diễn đạt còn mơ hồ.
- "Good": completeness_score từ 70 đến 89, nắm được đa số ý chính.
- "Easy": completeness_score >= 90, trình bày đầy đủ, chính xác, mạch lạc.

---
CÂU HỎI:
${req.question}

ĐÁP ÁN MẪU:
${req.modelAnswer}

CÁC Ý CHÍNH BẮT BUỘC:
${keyPointsText}

${req.explanation ? `GIẢI THÍCH BỔ SUNG:\n${req.explanation}\n` : ""}
CÂU TRẢ LỜI CỦA NGƯỜI HỌC:
${req.userAnswer}
---`;
}

function parseAiJsonResponse(rawText: string, providerLabel: string): AiGradeResult {
  const cleaned = rawText
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();

  const parsed = JSON.parse(cleaned);
  const validRatings = ["Again", "Hard", "Good", "Easy"] as const;
  const rating = validRatings.includes(parsed.suggested_rating)
    ? parsed.suggested_rating
    : "Good";

  return {
    covered_points: Array.isArray(parsed.covered_points)
      ? parsed.covered_points.map(String)
      : [],
    missing_points: Array.isArray(parsed.missing_points)
      ? parsed.missing_points.map(String)
      : [],
    inaccuracies: Array.isArray(parsed.inaccuracies)
      ? parsed.inaccuracies.map(String)
      : [],
    completeness_score: Math.min(
      100,
      Math.max(0, Math.round(Number(parsed.completeness_score) || 0))
    ),
    suggested_rating: rating,
    feedback: String(parsed.feedback || ""),
    provider: providerLabel,
  };
}

export async function gradeShortAnswerWithAI(
  req: AiGradeRequest
): Promise<AiGradeResult> {
  const prompt = buildGradingPrompt(req);
  const preferred = req.provider || "gemini";
  const available = getAvailableAiProviders();

  const useGemini =
    (preferred === "gemini" && available.gemini) ||
    (!available.openai && available.gemini);
  const useOpenAI =
    !useGemini &&
    ((preferred === "openai" && available.openai) || available.openai);

  if (useGemini) {
    const apiKey = process.env.GEMINI_API_KEY!.trim();
    const model = req.model?.trim() || "gemini-2.5-flash";
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Gemini API lỗi (${res.status}): ${errText.slice(0, 300)}`);
    }

    const data = await res.json();
    const text =
      data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    if (!text) {
      throw new Error("Gemini không trả về nội dung nhận xét.");
    }
    return parseAiJsonResponse(text, `Google Gemini (${model})`);
  }

  if (useOpenAI) {
    const apiKey = process.env.OPENAI_API_KEY!.trim();
    const model =
      req.model?.startsWith("gpt-") || req.model?.startsWith("o")
        ? req.model
        : "gpt-4o-mini";

    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "Bạn là trợ lý chấm bài tự luận ôn thi. Chỉ trả về JSON hợp lệ.",
          },
          { role: "user", content: prompt },
        ],
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`OpenAI API lỗi (${res.status}): ${errText.slice(0, 300)}`);
    }

    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content || "";
    if (!text) {
      throw new Error("OpenAI không trả về nội dung nhận xét.");
    }
    return parseAiJsonResponse(text, `OpenAI (${model})`);
  }

  throw new Error(
    "AI_NOT_CONFIGURED: Chưa cấu hình GEMINI_API_KEY hoặc OPENAI_API_KEY trên máy chủ."
  );
}
