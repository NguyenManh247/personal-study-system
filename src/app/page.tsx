"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Layers,
  CalendarClock,
  Sparkles,
  CheckCircle2,
  Clock,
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
    const load = async () => {
      try {
        const res = await fetch("/api/dashboard", { cache: "no-store" });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Không thể tải Dashboard");
        setData(json);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Lỗi tải dữ liệu");
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-56 animate-pulse rounded-lg bg-muted" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
        <div className="h-64 animate-pulse rounded-xl bg-muted" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="card-surface p-6 text-sm text-red-600">
        {error || "Không có dữ liệu Dashboard."}
      </div>
    );
  }

  const { overview, subjects, dailyProgress } = data;
  const totalTodayActionable = overview.dueToday + overview.newCards;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Tổng quan ôn thi</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Theo dõi tiến độ Active Recall và lịch lặp lại ngắt quãng FSRS theo dữ liệu thực tế.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link href="/library?tab=import" className="btn-secondary">
            <Upload className="h-4 w-4" />
            Import dữ liệu
          </Link>
          <Link href="/review" className="btn-primary">
            <CalendarClock className="h-4 w-4" />
            Ôn tập ngay ({overview.dueToday})
          </Link>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Cần ôn hôm nay"
          value={overview.dueToday}
          subtitle={`${overview.newCards} nội dung mới chưa học`}
          icon={<CalendarClock className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
          highlight={overview.dueToday > 0}
        />
        <KpiCard
          title="Tổng nội dung"
          value={overview.totalItems}
          subtitle={`${overview.totalSubjects} môn học • ${overview.totalCards} thẻ FSRS`}
          icon={<Layers className="h-5 w-5 text-slate-600 dark:text-slate-300" />}
        />
        <KpiCard
          title="Ghi nhớ ổn định"
          value={overview.stableCards}
          subtitle={`Tỷ lệ ghi nhớ chung: ${overview.overallRetention}%`}
          icon={<CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />}
        />
        <KpiCard
          title="Chuỗi ngày học"
          value={`${overview.studyStreak} ngày`}
          subtitle={`Tổng thời gian: ${formatDuration(overview.totalStudySeconds)}`}
          icon={<Flame className="h-5 w-5 text-amber-500" />}
        />
      </div>

      {/* Secondary Mini Metrics */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="card-surface flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
            <BookOpen className="h-4 w-4" />
            <span>Tổng số môn học</span>
          </div>
          <span className="text-base font-semibold">{overview.totalSubjects}</span>
        </div>
        <div className="card-surface flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
            <Sparkles className="h-4 w-4" />
            <span>Thẻ mới chưa học</span>
          </div>
          <span className="text-base font-semibold">{overview.newCards}</span>
        </div>
        <div className="card-surface flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
            <Clock className="h-4 w-4" />
            <span>Tổng thời gian học</span>
          </div>
          <span className="text-base font-semibold">
            {formatDuration(overview.totalStudySeconds)}
          </span>
        </div>
      </div>

      {/* B. Today Review Queue + C. Progress Chart */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Today Review Queue */}
        <section className="card-surface flex flex-col p-5 lg:col-span-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold">Ôn tập hôm nay</h2>
              <p className="text-xs text-muted-foreground">
                Thẻ đến hạn FSRS và nội dung mới theo từng môn
              </p>
            </div>
            <Link
              href="/review"
              className="shrink-0 whitespace-nowrap text-xs font-medium text-primary hover:underline"
            >
              Mở tất cả
            </Link>
          </div>

          <div className="mt-4 flex-1 space-y-2.5">
            {subjects.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Chưa có môn học nào.
              </p>
            ) : (
              subjects.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-border px-3.5 py-2.5 transition-colors hover:bg-muted/40"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: s.color }}
                      />
                      <span className="truncate text-sm font-medium">
                        {s.name}
                      </span>
                      <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                        {s.code}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Đến hạn: <strong className="text-foreground">{s.due_cards}</strong> • Mới:{" "}
                      <strong className="text-foreground">{s.new_cards}</strong>
                    </p>
                  </div>
                  <Link
                    href={`/review?subjectId=${s.id}`}
                    className="btn-secondary shrink-0 whitespace-nowrap px-3 py-1.5 text-xs"
                  >
                    Ôn ngay
                  </Link>
                </div>
              ))
            )}
          </div>

          <div className="mt-4 border-t border-border pt-4">
            <Link
              href="/review"
              className="btn-primary w-full justify-center"
            >
              Ôn tập tổng hợp hôm nay ({totalTodayActionable} thẻ)
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>

        {/* Progress Chart */}
        <section className="card-surface flex flex-col p-5 lg:col-span-7">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold">
                Tiến độ ôn tập 14 ngày gần nhất
              </h2>
              <p className="text-xs text-muted-foreground">
                Số lượt ôn tập mỗi ngày (dữ liệu thực tế từ hệ thống)
              </p>
            </div>
            <Link
              href="/stats"
              className="text-xs font-medium text-primary hover:underline"
            >
              Xem thống kê chi tiết
            </Link>
          </div>

          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={dailyProgress}
                margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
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
                    borderRadius: "0.5rem",
                    fontSize: "12px",
                  }}
                  formatter={(value: number, name: string) => [
                    value,
                    name === "reviewed" ? "Lượt ôn" : "Ghi nhớ",
                  ]}
                />
                <Bar
                  dataKey="reviewed"
                  fill="#2563eb"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={28}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* A. Subject Cards */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold">Danh sách môn học</h2>
            <p className="text-xs text-muted-foreground">
              Chọn một môn để xem chương học, luyện trắc nghiệm, thi thử hoặc học Active Recall
            </p>
          </div>
          <Link
            href="/subjects"
            className="text-xs font-medium text-primary hover:underline"
          >
            Quản lý môn học
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {subjects.map((s) => (
            <Link
              key={s.id}
              href={`/subjects/${s.id}`}
              className="card-surface group flex flex-col justify-between p-5 transition-all hover:border-primary/40 hover:shadow-md"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-3 w-3 rounded-full"
                      style={{ backgroundColor: s.color }}
                    />
                    <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-semibold">
                      {s.code}
                    </span>
                  </div>
                  <span className="rounded-full border border-border px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                    {FORMAT_LABELS[s.exam_format] || s.exam_format}
                  </span>
                </div>

                <h3 className="mt-3 text-base font-semibold group-hover:text-primary">
                  {s.name}
                </h3>

                <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg bg-muted/50 px-2 py-1.5">
                    <p className="text-sm font-semibold">{s.total_items}</p>
                    <p className="text-[11px] text-muted-foreground">Nội dung</p>
                  </div>
                  <div className="rounded-lg bg-muted/50 px-2 py-1.5">
                    <p className="text-sm font-semibold text-blue-600 dark:text-blue-400">
                      {s.due_cards}
                    </p>
                    <p className="text-[11px] text-muted-foreground">Đến hạn</p>
                  </div>
                  <div className="rounded-lg bg-muted/50 px-2 py-1.5">
                    <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                      {s.stable_cards}
                    </p>
                    <p className="text-[11px] text-muted-foreground">Ổn định</p>
                  </div>
                </div>
              </div>

              <div className="mt-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Tiến độ đã học</span>
                  <span className="font-medium">{s.mastery_percent}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${s.mastery_percent}%`,
                      backgroundColor: s.color,
                    }}
                  />
                </div>

                {s.days_until_exam !== null && (
                  <div className="flex items-center gap-1.5 pt-1 text-xs text-amber-600 dark:text-amber-400">
                    <Calendar className="h-3.5 w-3.5" />
                    <span>
                      {s.days_until_exam > 0
                        ? `Còn ${s.days_until_exam} ngày đến kỳ thi`
                        : s.days_until_exam === 0
                        ? "Ngày thi là hôm nay!"
                        : `Đã qua ngày thi ${Math.abs(s.days_until_exam)} ngày`}
                    </span>
                  </div>
                )}
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

function KpiCard({
  title,
  value,
  subtitle,
  icon,
  highlight = false,
}: {
  title: string;
  value: string | number;
  subtitle: string;
  icon: React.ReactNode;
  highlight?: boolean;
}) {
  return (
    <div
      className={`card-surface p-5 ${
        highlight ? "border-primary/40 ring-1 ring-primary/10" : ""
      }`}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-muted-foreground">
          {title}
        </span>
        {icon}
      </div>
      <p className="mt-2.5 text-2xl font-bold tracking-tight">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>
    </div>
  );
}
