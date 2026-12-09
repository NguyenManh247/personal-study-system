import { NextResponse } from "next/server";
import { isAuthenticatedRequest } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase";

export async function guardApiRequest(): Promise<NextResponse | null> {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      {
        error: "Chưa cấu hình kết nối Supabase (SUPABASE_URL và SUPABASE_SERVICE_ROLE_KEY).",
        code: "SUPABASE_NOT_CONFIGURED",
      },
      { status: 503 }
    );
  }

  const authed = await isAuthenticatedRequest();
  if (!authed) {
    return NextResponse.json(
      { error: "Vui lòng đăng nhập để tiếp tục.", code: "UNAUTHORIZED" },
      { status: 401 }
    );
  }

  return null;
}

export function handleApiError(err: unknown) {
  console.error("[API Error]", err);
  const message =
    err instanceof Error ? err.message : "Đã xảy ra lỗi không xác định.";

  if (
    message.includes("relation") &&
    message.includes("does not exist")
  ) {
    return NextResponse.json(
      {
        error:
          "Cơ sở dữ liệu Supabase chưa được khởi tạo bảng. Hãy chạy tệp supabase/schema.sql trong Supabase SQL Editor.",
        code: "SCHEMA_NOT_INITIALIZED",
      },
      { status: 503 }
    );
  }

  return NextResponse.json({ error: message }, { status: 500 });
}
