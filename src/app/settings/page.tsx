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
} from "recharts";
import { useToast } from "@/components/ui/ToastProvider";
import type { UserSettings } from "@/types/study";

export default function SettingsPage() {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [displayName, setDisplayName] = useState("Cá nhân");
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
    fetch("/api/settings", { cache: "no-store" })
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (!ok) throw new Error(d.error);
        const s: UserSettings = d.settings;
        if (s) {
          setDisplayName(s.display_name);
          setDesiredRetention(s.desired_retention);
          setMaxNewPerDay(s.max_new_per_day);
          setMaxReviewsPerDay(s.max_reviews_per_day);
          setMaxAnswerSeconds(s.max_answer_seconds);
          setAiProvider(s.ai_provider);
          setAiModel(s.ai_model);
        }
        setAiProviders(d.aiProviders || { gemini: false, openai: false });
        setForecast(d.forecast || []);
      })
      .catch((err) => showToast(err instanceof Error ? err.message : "Lỗi", "error"))
      .finally(() => setLoading(false));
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
      if (!res.ok) throw new Error("Lưu thất bại");
      showToast("Đã lưu cài đặt.", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Lỗi lưu", "error");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="h-80 animate-pulse rounded-2xl bg-muted" />;
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">Cài đặt</h1>

      <form onSubmit={handleSave} className="space-y-5">
        <section className="card-surface p-5">
          <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
            Tên hiển thị
          </label>
          <input
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="input-field max-w-sm"
            required
          />
        </section>

        <section className="card-surface space-y-5 p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Sliders className="h-4 w-4 text-brand-cyan" />
            Thuật toán FSRS
          </h2>

          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Desired Retention</span>
              <span className="font-bold text-brand-cyan">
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
              className="mt-2 w-full accent-[#0FA4AF]"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs text-muted-foreground">
                Thẻ mới / ngày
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
              <label className="mb-1 block text-xs text-muted-foreground">
                Thẻ ôn / ngày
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
              <label className="mb-1 block text-xs text-muted-foreground">
                Giới hạn giây / thẻ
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

          <div className="h-40 w-full pt-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={forecast}
                margin={{ top: 4, right: 4, left: -24, bottom: 0 }}
              >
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
                    borderRadius: "0.75rem",
                    fontSize: "12px",
                  }}
                />
                <Bar
                  dataKey="count"
                  name="Cần ôn"
                  fill="#0FA4AF"
                  radius={[5, 5, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="card-surface space-y-4 p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Sparkles className="h-4 w-4 text-brand-cyan" />
            Trợ lý AI
          </h2>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex items-center justify-between rounded-xl border border-border px-3.5 py-2.5 text-xs">
              <span className="font-medium">Gemini API</span>
              {aiProviders.gemini ? (
                <span className="inline-flex items-center gap-1 text-brand-cyan">
                  <CheckCircle2 className="h-4 w-4" />
                  Bật
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-muted-foreground">
                  <XCircle className="h-4 w-4" />
                  Chưa cài
                </span>
              )}
            </div>
            <div className="flex items-center justify-between rounded-xl border border-border px-3.5 py-2.5 text-xs">
              <span className="font-medium">OpenAI API</span>
              {aiProviders.openai ? (
                <span className="inline-flex items-center gap-1 text-brand-cyan">
                  <CheckCircle2 className="h-4 w-4" />
                  Bật
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-muted-foreground">
                  <XCircle className="h-4 w-4" />
                  Chưa cài
                </span>
              )}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <select
              value={aiProvider}
              onChange={(e) => {
                const p = e.target.value as "gemini" | "openai";
                setAiProvider(p);
                setAiModel(p === "gemini" ? "gemini-2.5-flash" : "gpt-4o-mini");
              }}
              className="input-field"
            >
              <option value="gemini">Google Gemini</option>
              <option value="openai">OpenAI</option>
            </select>
            <input
              value={aiModel}
              onChange={(e) => setAiModel(e.target.value)}
              placeholder="gemini-2.5-flash"
              className="input-field"
            />
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => window.open("/api/export", "_blank")}
            className="btn-secondary text-xs"
          >
            <Download className="h-3.5 w-3.5" />
            Sao lưu JSON
          </button>

          <button type="submit" disabled={saving} className="btn-primary text-xs">
            <Save className="h-3.5 w-3.5" />
            {saving ? "Đang lưu..." : "Lưu cài đặt"}
          </button>
        </div>
      </form>
    </div>
  );
}
