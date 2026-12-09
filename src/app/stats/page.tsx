"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Flame,
  Clock,
  CheckCircle2,
  CalendarClock,
  AlertCircle,
  TrendingUp,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { formatDateVN, formatDuration } from "@/lib/utils";
import { useToast } from "@/components/ui/ToastProvider";

interface StatsResponse {
  range: string;
  summary: {
    totalLearned: number;
    totalRetaining: number;
    totalDue: number;
    totalReviewsInRange: number;
    totalStudySeconds: number;
    studyStreak: number;
    overallRetention: number;
  };
  ratingBreakdown: Array<{
    rating: number;
    name: string;
    count: number;
    percent: number;
    color: string;
  }>;
  dailySeries: Array<{
    date: string;
    label: string;
    reviews: number;
    retained: number;
    retentionRate: number;
  }>;
  subjectProgress: Array<{
    id: string;
    code: string;
    name: string;
    color: string;
    exam_date: string | null;
    days_until_exam: number | null;
    totalCards: number;
    learnedCards: number;
    newCards: number;
    dueCards: number;
    stableCards: number;
    progressPercent: number;
    retentionRate: number;
  }>;
  frequentlyForgotten: Array<{
    cardId: string;
    itemId: string;
    externalId: string;
    question: string;
    itemType: string;
    clozeIndex: number;
    subjectCode: string;
    subjectName: string;
    subjectColor: string;
    lapses: number;
    reps: number;
    stability: number;
    difficulty: number;
    due: string;
  }>;
  forecast14d: Array<{ date: string; label: string; count: number }>;
}

const RANGES = [
  { id: "7d", label: "7N" },
  { id: "30d", label: "30N" },
  { id: "90d", label: "90N" },
  { id: "all", label: "Tất cả" },
];

const RATING_PALETTE: Record<number, string> = {
  1: "#964734",
  2: "#D98A4E",
  3: "#0FA4AF",
  4: "#024950",
};

export default function StatsPage() {
  const { showToast } = useToast();
  const [range, setRange] = useState("30d");
  const [data, setData] = useState<StatsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/stats?range=${range}`, { cache: "no-store" })
      .then((r) => r.json().then((j) => ({ ok: r.ok, j })))
      .then(({ ok, j }) => {
        if (!ok) throw new Error(j.error);
        setData(j);
      })
      .catch((err) => showToast(err instanceof Error ? err.message : "Lỗi", "error"))
      .finally(() => setLoading(false));
  }, [range]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Thống kê</h1>
        <div className="inline-flex rounded-xl border border-border bg-card p-1 text-xs">
          {RANGES.map((r) => (
            <button
              key={r.id}
              onClick={() => setRange(r.id)}
              className={`rounded-lg px-3 py-1 font-medium transition-colors ${
                range === r.id
                  ? "bg-brand-teal text-white dark:bg-brand-cyan dark:text-brand-deep"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {loading || !data ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-20 animate-pulse rounded-2xl bg-muted" />
            ))}
          </div>
          <div className="h-64 animate-pulse rounded-2xl bg-muted" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <StatTile
              icon={<CheckCircle2 className="h-4 w-4 text-brand-cyan" />}
              label="Đã học"
              value={data.summary.totalLearned}
            />
            <StatTile
              icon={<CalendarClock className="h-4 w-4 text-brand-teal dark:text-brand-ice" />}
              label="Đến hạn"
              value={data.summary.totalDue}
            />
            <StatTile
              icon={<TrendingUp className="h-4 w-4 text-brand-cyan" />}
              label="Ghi nhớ"
              value={`${data.summary.overallRetention}%`}
            />
            <StatTile
              icon={<Clock className="h-4 w-4 text-muted-foreground" />}
              label="Thời gian"
              value={formatDuration(data.summary.totalStudySeconds)}
            />
            <StatTile
              icon={<Flame className="h-4 w-4 text-brand-rust" />}
              label="Chuỗi ngày"
              value={`${data.summary.studyStreak}d`}
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="card-surface p-5">
              <h2 className="text-sm font-semibold">Lượt ôn theo ngày</h2>
              <div className="mt-4 h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.dailySeries}
                    margin={{ top: 8, right: 4, left: -24, bottom: 0 }}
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
                        borderRadius: "0.75rem",
                        fontSize: "12px",
                      }}
                    />
                    <Bar
                      dataKey="reviews"
                      name="Lượt"
                      fill="#0FA4AF"
                      radius={[5, 5, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="card-surface p-5">
              <h2 className="text-sm font-semibold">Tỷ lệ ghi nhớ (%)</h2>
              <div className="mt-4 h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={data.dailySeries}
                    margin={{ top: 8, right: 4, left: -24, bottom: 0 }}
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
                      domain={[0, 100]}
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
                    <Line
                      type="monotone"
                      dataKey="retentionRate"
                      name="Ghi nhớ %"
                      stroke="#024950"
                      strokeWidth={2}
                      dot={{ r: 2.5, fill: "#0FA4AF" }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="card-surface p-5">
              <h2 className="text-sm font-semibold">Phân bố đánh giá</h2>
              <div className="mt-4 space-y-3">
                {data.ratingBreakdown.map((rb) => (
                  <div key={rb.rating} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span>{rb.name}</span>
                      <span className="text-muted-foreground">
                        {rb.count} ({rb.percent}%)
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${rb.percent}%`,
                          backgroundColor: RATING_PALETTE[rb.rating] || rb.color,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="card-surface p-5">
              <h2 className="text-sm font-semibold">Dự báo 14 ngày tới</h2>
              <div className="mt-4 h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.forecast14d}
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
                      name="Thẻ"
                      fill="#024950"
                      radius={[5, 5, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          <section className="card-surface p-5">
            <h2 className="text-sm font-semibold">Tiến độ môn học</h2>
            <div className="mt-4 space-y-3.5">
              {data.subjectProgress.map((sp) => (
                <div key={sp.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <Link
                      href={`/subjects/${sp.id}`}
                      className="font-semibold hover:text-brand-cyan"
                    >
                      {sp.code} · {sp.name}
                    </Link>
                    <span className="text-muted-foreground">
                      {sp.learnedCards}/{sp.totalCards} · {sp.retentionRate}% nhớ
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-brand-cyan"
                      style={{ width: `${sp.progressPercent}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {data.frequentlyForgotten.length > 0 && (
            <section className="card-surface p-5">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-1.5 text-sm font-semibold">
                  <AlertCircle className="h-4 w-4 text-brand-rust" />
                  Nội dung hay quên
                </h2>
                <Link
                  href="/review?mode=weak"
                  className="text-xs font-medium text-brand-cyan hover:underline"
                >
                  Ôn ngay
                </Link>
              </div>
              <div className="mt-3 space-y-2">
                {data.frequentlyForgotten.map((f) => (
                  <div
                    key={f.cardId}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="mr-2 rounded bg-brand-deep px-1.5 py-0.5 text-[10px] font-semibold text-brand-ice">
                        {f.subjectCode}
                      </span>
                      <span className="font-medium">{f.question}</span>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-semibold text-brand-rust">
                        {f.lapses} lần
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {formatDateVN(f.due)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function StatTile({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string | number;
}) {
  return (
    <div className="card-surface p-4">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{label}</span>
        {icon}
      </div>
      <p className="mt-2 text-xl font-bold">{value}</p>
    </div>
  );
}
