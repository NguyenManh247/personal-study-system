import { NextResponse } from "next/server";
import { z } from "zod";
import { guardApiRequest, handleApiError } from "@/lib/api-helpers";
import {
  getAvailableAiProviders,
  gradeShortAnswerWithAI,
} from "@/lib/ai-grader";
import { getSupabaseAdmin } from "@/lib/supabase";

const gradeSchema = z.object({
  question: z.string().min(1),
  userAnswer: z.string().trim().min(1, "Vui lòng nhập câu trả lời trước khi nhờ AI nhận xét."),
  modelAnswer: z.string().min(1),
  keyPoints: z.array(z.string()).optional().default([]),
  explanation: z.string().optional().default(""),
});

export async function POST(req: Request) {
  const guard = await guardApiRequest();
  if (guard) return guard;

  try {
    const available = getAvailableAiProviders();
    if (!available.gemini && !available.openai) {
      return NextResponse.json(
        {
          error:
            "Chưa cấu hình AI API Key (GEMINI_API_KEY hoặc OPENAI_API_KEY) trên máy chủ. Bạn vẫn có thể tự so sánh đáp án mẫu bình thường.",
          code: "AI_NOT_CONFIGURED",
        },
        { status: 503 }
      );
    }

    const body = await req.json();
    const parsed = gradeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Thiếu nội dung câu hỏi hoặc câu trả lời để chấm điểm." },
        { status: 400 }
      );
    }

    const sb = getSupabaseAdmin();
    const { data: settings } = await sb
      .from("user_settings")
      .select("ai_provider, ai_model")
      .eq("id", 1)
      .maybeSingle();

    const result = await gradeShortAnswerWithAI({
      ...parsed.data,
      provider: settings?.ai_provider || "gemini",
      model: settings?.ai_model || "gemini-2.5-flash",
    });

    return NextResponse.json({ result });
  } catch (err) {
    return handleApiError(err);
  }
}
