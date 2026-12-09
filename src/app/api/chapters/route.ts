import { NextResponse } from "next/server";
import { z } from "zod";
import { guardApiRequest, handleApiError } from "@/lib/api-helpers";
import { getSupabaseAdmin } from "@/lib/supabase";

const createChapterSchema = z.object({
  subject_id: z.string().uuid(),
  name: z.string().trim().min(1, "Tên chương không được để trống").max(160),
  sort_order: z.number().int().optional().default(0),
});

export async function GET(req: Request) {
  const guard = await guardApiRequest();
  if (guard) return guard;

  try {
    const { searchParams } = new URL(req.url);
    const subjectId = searchParams.get("subjectId");
    const sb = getSupabaseAdmin();
    let query = sb
      .from("chapters")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true });

    if (subjectId) {
      query = query.eq("subject_id", subjectId);
    }

    const { data, error } = await query;
    if (error) throw error;
    return NextResponse.json({ chapters: data || [] });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  const guard = await guardApiRequest();
  if (guard) return guard;

  try {
    const body = await req.json();
    const parsed = createChapterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Thông tin chương không hợp lệ.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const sb = getSupabaseAdmin();
    const { data, error } = await sb
      .from("chapters")
      .insert(parsed.data)
      .select("*")
      .single();

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json(
          { error: "Tên chương này đã tồn tại trong môn học." },
          { status: 409 }
        );
      }
      throw error;
    }

    return NextResponse.json({ chapter: data }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
