"use client";

import React, { useEffect, useState } from "react";
import {
  Save,
  Sparkles,
  Download,
  CheckCircle2,
  XCircle,
  Sliders,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { useToast } from "@/components/ui/ToastProvider";
import type { UserSettings } from "@/types/study";

export default function SettingsPage() {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [displayName, setDisplayName] = useState("Học viên cá nhân");
  const [desiredRetention, setDesiredRetention] = useState(0.9);
  const [maxNewPerDay, setMaxNewPerDay] = useState(20);
  const [maxReviewsPerDay, setMaxReviewsPerDay] = useState(100);
  const [maxAnswerSeconds, setMaxAnswerSeconds] = useState(180);
  const [aiProvider, setAiProvider] = useState<"gemini" | "openai">("gemini");
  const [aiModel, setAiModel] = useState("gemini-2.5-flash");

  const [aiProviders, setAiProviders] = useState({
    gemini: false,
    openai: false,
  });
  const [forecast, setForecast] = useState<
    Array<{ date: string; label: string; count: number }>
  >([]);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch("/api/settings", { cache: "no-store" });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Không tải được cài đặt");
        const s: UserSettings = data.settings;
        if (s) {
          setDisplayName(s.display_name);
          setDesiredRetention(s.desired_retention);
          setMaxNewPerDay(s.max_new_per_day);
          setMaxReviewsPerDay(s.max_reviews_per_day);
          setMaxAnswerSeconds(s.max_answer_seconds);
          setAiProvider(s.ai_provider);
          setAiModel(s.ai_model);
        }
        setAiProviders(data.aiProviders || { gemini: false, openai: false });
        setForecast(data.forecast || []);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : "Lỗi tải cài đặt",
          "error"
        );
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          display_name: displayName.trim(),
          desired_retention: Number(desiredRetention),
          max_new_per_day: Number(maxNewPerDay),
          max_reviews_per_day: Number(maxReviewsPerDay),
          max_answer_seconds: Number(maxAnswerSeconds),
          ai_provider: aiProvider,
          ai_model: aiModel.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Lưu cài đặt thất bại");
      showToast(
        "Đã lưu cài đặt thành công (lịch ôn FSRS hiện tại không bị thay đổi).",
        "success"
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Lỗi khi lưu cài đặt",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="h-96 animate-pulse rounded-xl bg-muted" />;
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Cài đặt hệ thống</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Tùy chỉnh thông số thuật toán FSRS, trợ lý AI và sao lưu dữ liệu cá nhân.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Profile */}
        <section className="card-surface space-y-4 p-6">
          <h2 className="text-base font-semibold">Thông tin cá nhân</h2>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              Tên hiển thị trên thanh điều hướng
            </label>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="input-field max-w-md"
              required
            />
          </div>
        </section>

        {/* FSRS Settings */}
        <section className="card-surface space-y-5 p-6">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <Sliders className="h-4 w-4 text-primary" />
              Cấu hình thuật toán FSRS
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Thông số mới sẽ áp dụng cho các lượt ôn tiếp theo; toàn bộ lịch ôn tập đã lưu trước đó luôn được giữ nguyên an toàn.
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-muted-foreground">
                Desired Retention (Tỷ lệ ghi nhớ mục tiêu)
              </label>
              <span className="rounded bg-primary/10 px-2 py-0.5 text-sm font-bold text-primary">
                {Math.round(desiredRetention * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.75}
              max={0.97}
              step={0.01}
              value={desiredRetention}
              onChange={(e) => setDesiredRetention(Number(e.target.value))}
              className="mt-2 w-full accent-primary"
            />
            <div className="mt-1 flex justify-between text-[11px] text-muted-foreground">
              <span>75% (Ít thẻ ôn/ngày)</span>
              <span>90% (Khuyên dùng)</span>
              <span>97% (Nhớ rất kỹ, ôn dày hơn)</span>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                Số nội dung mới tối đa / ngày
              </label>
              <input
                type="number"
                min={0}
                max={500}
                value={maxNewPerDay}
                onChange={(e) => setMaxNewPerDay(Number(e.target.value))}
                className="input-field"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                Số nội dung ôn tối đa / ngày
              </label>
              <input
                type="number"
                min={1}
                max={2000}
                value={maxReviewsPerDay}
                onChange={(e) => setMaxReviewsPerDay(Number(e.target.value))}
                className="input-field"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                Giới hạn giây tính/lượt (chống treo tab)
              </label>
              <input
                type="number"
                min={30}
                max={600}
                value={maxAnswerSeconds}
                onChange={(e) => setMaxAnswerSeconds(Number(e.target.value))}
                className="input-field"
              />
            </div>
          </div>

          {/* 14-day Forecast */}
          <div className="pt-2">
            <p className="mb-2 text-xs font-medium text-muted-foreground">
              Dự báo khối lượng thẻ đến hạn trong 14 ngày tới
            </p>
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={forecast}
                  margin={{ top: 4, right: 4, left: -20, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="hsl(var(--border))"
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "hsl(var(--card))",
                      borderColor: "hsl(var(--border))",
                      borderRadius: "0.5rem",
                      fontSize: "12px",
                    }}
                  />
                  <Bar
                    dataKey="count"
                    name="Thẻ cần ôn"
                    fill="#2563eb"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>

        {/* AI Grader Configuration */}
        <section className="card-surface space-y-4 p-6">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <Sparkles className="h-4 w-4 text-primary" />
              Trợ lý AI nhận xét câu trả lời tự luận
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              API Key được lưu bảo mật ở biến môi trường máy chủ (<code>.env.local</code> hoặc Vercel Environment Variables), tuyệt đối không lộ ở trình duyệt.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex items-center justify-between rounded-lg border border-border px-4 py-3 text-xs">
              <div>
                <p className="font-semibold">Google Gemini API (Miễn phí)</p>
                <p className="text-muted-foreground">Biến: GEMINI_API_KEY</p>
              </div>
              {aiProviders.gemini ? (
                <span className="inline-flex items-center gap-1 font-medium text-emerald-600">
                  <CheckCircle2 className="h-4 w-4" />
                  Đã kết nối
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-muted-foreground">
                  <XCircle className="h-4 w-4" />
                  Chưa cấu hình
                </span>
              )}
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border px-4 py-3 text-xs">
              <div>
                <p className="font-semibold">OpenAI API (Tùy chọn)</p>
                <p className="text-muted-foreground">Biến: OPENAI_API_KEY</p>
              </div>
              {aiProviders.openai ? (
                <span className="inline-flex items-center gap-1 font-medium text-emerald-600">
                  <CheckCircle2 className="h-4 w-4" />
                  Đã kết nối
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-muted-foreground">
                  <XCircle className="h-4 w-4" />
                  Chưa cấu hình
                </span>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                Nhà cung cấp AI ưu tiên
              </label>
              <select
                value={aiProvider}
                onChange={(e) => {
                  const p = e.target.value as "gemini" | "openai";
                  setAiProvider(p);
                  setAiModel(p === "gemini" ? "gemini-2.5-flash" : "gpt-4o-mini");
                }}
                className="input-field"
              >
                <option value="gemini">Google Gemini (Khuyên dùng - Miễn phí)</option>
                <option value="openai">OpenAI</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                Tên Model
              </label>
              <input
                value={aiModel}
                onChange={(e) => setAiModel(e.target.value)}
                placeholder="gemini-2.5-flash"
                className="input-field"
              />
            </div>
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => window.open("/api/export", "_blank")}
            className="btn-secondary"
          >
            <Download className="h-4 w-4" />
            Tải bản sao lưu toàn bộ dữ liệu (JSON)
          </button>

          <button type="submit" disabled={saving} className="btn-primary">
            <Save className="h-4 w-4" />
            {saving ? "Đang lưu..." : "Lưu tất cả cài đặt"}
          </button>
        </div>
      </form>
    </div>
  );
}
