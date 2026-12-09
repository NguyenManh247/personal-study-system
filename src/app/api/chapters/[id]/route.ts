import { NextResponse } from "next/server";
import { z } from "zod";
import { guardApiRequest, handleApiError } from "@/lib/api-helpers";
import { getSupabaseAdmin } from "@/lib/supabase";

const updateChapterSchema = z.object({
  name: z.string().trim().min(1).max(160).optional(),
  sort_order: z.number().int().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await guardApiRequest();
  if (guard) return guard;

  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateChapterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dữ liệu cập nhật chương không hợp lệ." },
        { status: 400 }
      );
    }

    const sb = getSupabaseAdmin();
    const { data, error } = await sb
      .from("chapters")
      .update(parsed.data)
      .eq("id", id)
      .select("*")
      .single();
    if (error) throw error;
    return NextResponse.json({ chapter: data });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await guardApiRequest();
  if (guard) return guard;

  try {
    const { id } = await context.params;
    const sb = getSupabaseAdmin();
    const { error } = await sb.from("chapters").delete().eq("id", id);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
