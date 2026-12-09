"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Layers,
  CalendarClock,
  CheckCircle2,
  Flame,
  ArrowRight,
  Upload,
  Calendar,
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
import { formatDuration } from "@/lib/utils";
import type { SubjectSummary } from "@/types/study";

interface DashboardData {
  overview: {
    totalSubjects: number;
    totalItems: number;
    totalCards: number;
    dueToday: number;
    newCards: number;
    stableCards: number;
    totalStudySeconds: number;
    studyStreak: number;
    overallRetention: number;
  };
  subjects: SubjectSummary[];
  dailyProgress: Array<{
    date: string;
    label: string;
    reviewed: number;
    retained: number;
    retentionRate: number;
  }>;
}

const FORMAT_LABELS: Record<string, string> = {
  multiple_choice: "Trắc nghiệm",
  essay: "Tự luận",
  mixed: "Kết hợp",
};

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/dashboard", { cache: "no-store" })
      .then((r) => r.json().then((j) => ({ ok: r.ok, j })))
      .then(({ ok, j }) => {
        if (!ok) throw new Error(j.error || "Lỗi tải dữ liệu");
        setData(j);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Lỗi"))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-40 animate-pulse rounded-xl bg-muted" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl bg-muted" />
          ))}
        </div>
        <div className="h-64 animate-pulse rounded-2xl bg-muted" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="card-surface p-6 text-sm text-brand-rust">
        {error || "Không có dữ liệu."}
      </div>
    );
  }

  const { overview, subjects, dailyProgress } = data;
  const totalToday = overview.dueToday + overview.newCards;

  return (
    <div className="space-y-7">
      {/* Minimal Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Tổng quan</h1>
        <div className="flex items-center gap-2">
          <Link href="/library?tab=import" className="btn-secondary">
            <Upload className="h-4 w-4" />
            Import
          </Link>
          <Link href="/review" className="btn-primary">
            <CalendarClock className="h-4 w-4" />
            Ôn ngay ({overview.dueToday})
          </Link>
        </div>
      </div>

      {/* 4 Clean KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Cần ôn hôm nay"
          value={overview.dueToday}
          meta={`${overview.newCards} mới`}
          icon={<CalendarClock className="h-4 w-4 text-brand-cyan" />}
          accent="cyan"
        />
        <KpiCard
          label="Kho câu hỏi"
          value={overview.totalItems}
          meta={`${overview.totalSubjects} môn`}
          icon={<Layers className="h-4 w-4 text-brand-teal dark:text-brand-ice" />}
        />
        <KpiCard
          label="Ghi nhớ ổn định"
          value={overview.stableCards}
          meta={`${overview.overallRetention}% nhớ`}
          icon={<CheckCircle2 className="h-4 w-4 text-brand-cyan" />}
        />
        <KpiCard
          label="Chuỗi ngày học"
          value={`${overview.studyStreak} ngày`}
          meta={formatDuration(overview.totalStudySeconds)}
          icon={<Flame className="h-4 w-4 text-brand-rust" />}
          accent="rust"
        />
      </div>

      {/* Today Queue + 14-day Activity */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="card-surface flex flex-col p-5 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Ôn tập hôm nay</h2>
            <Link
              href="/review"
              className="shrink-0 whitespace-nowrap text-xs font-medium text-brand-cyan hover:underline"
            >
              Tất cả
            </Link>
          </div>

          <div className="mt-4 flex-1 space-y-2">
            {subjects.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-border px-3.5 py-2.5 transition-colors hover:bg-muted/40"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: s.color }}
                    />
                    <span className="truncate text-sm font-medium">
                      {s.name}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {s.due_cards} đến hạn · {s.new_cards} mới
                  </p>
                </div>
                <Link
                  href={`/review?subjectId=${s.id}`}
                  className="btn-secondary shrink-0 whitespace-nowrap px-3 py-1 text-xs"
                >
                  Ôn
                </Link>
              </div>
            ))}
          </div>

          <Link href="/review" className="btn-primary mt-4 w-full">
            Ôn tổng hợp ({totalToday})
            <ArrowRight className="h-4 w-4" />
          </Link>
        </section>

        <section className="card-surface flex flex-col p-5 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">14 ngày gần nhất</h2>
            <Link
              href="/stats"
              className="text-xs font-medium text-brand-cyan hover:underline"
            >
              Thống kê
            </Link>
          </div>

          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={dailyProgress}
                margin={{ top: 8, right: 4, left: -24, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="hsl(var(--border))"
                />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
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
                  formatter={(value: number) => [value, "Lượt ôn"]}
                />
                <Bar
                  dataKey="reviewed"
                  fill="#0FA4AF"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={26}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Subject Cards — Ultra Clean */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Môn học</h2>
          <Link
            href="/subjects"
            className="text-xs font-medium text-brand-cyan hover:underline"
          >
            Quản lý
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {subjects.map((s) => (
            <Link
              key={s.id}
              href={`/subjects/${s.id}`}
              className="card-surface group flex flex-col justify-between p-5 transition-all hover:border-brand-cyan/60 hover:shadow-md"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-brand-ice/40 px-2 py-0.5 text-xs font-semibold text-brand-deep dark:bg-brand-teal dark:text-brand-ice">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: s.color }}
                    />
                    {s.code}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {FORMAT_LABELS[s.exam_format] || s.exam_format}
                  </span>
                </div>

                <h3 className="mt-3 text-base font-semibold group-hover:text-brand-cyan">
                  {s.name}
                </h3>

                <div className="mt-2 flex items-center gap-3 text-xs text-muted-foreground">
                  <span>{s.total_items} câu</span>
                  <span>·</span>
                  <span className="font-medium text-brand-cyan">
                    {s.due_cards} đến hạn
                  </span>
                  {s.days_until_exam !== null && s.days_until_exam >= 0 && (
                    <>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1 font-medium text-brand-rust">
                        <Calendar className="h-3 w-3" />
                        {s.days_until_exam}d
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="mt-4 flex items-center gap-3">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-brand-cyan transition-all"
                    style={{ width: `${s.mastery_percent}%` }}
                  />
                </div>
                <span className="text-xs font-medium text-muted-foreground">
                  {s.mastery_percent}%
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

function KpiCard({
  label,
  value,
  meta,
  icon,
  accent,
}: {
  label: string;
  value: string | number;
  meta: string;
  icon: React.ReactNode;
  accent?: "cyan" | "rust";
}) {
  return (
    <div
      className={`card-surface p-5 ${
        accent === "cyan"
          ? "border-brand-cyan/40"
          : accent === "rust"
          ? "border-brand-rust/30"
          : ""
      }`}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-muted-foreground">
          {label}
        </span>
        {icon}
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-2">
        <p className="text-2xl font-bold tracking-tight">{value}</p>
        <span className="text-xs text-muted-foreground">{meta}</span>
      </div>
    </div>
  );
}
