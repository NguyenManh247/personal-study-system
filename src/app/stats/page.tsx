"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Flame,
  Clock,
  CheckCircle2,
  CalendarClock,
  BookOpen,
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
  { id: "7d", label: "7 ngày" },
  { id: "30d", label: "30 ngày" },
  { id: "90d", label: "90 ngày" },
  { id: "all", label: "Toàn bộ thời gian" },
];

export default function StatsPage() {
  const { showToast } = useToast();
  const [range, setRange] = useState("30d");
  const [data, setData] = useState<StatsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/stats?range=${range}`, {
          cache: "no-store",
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Không tải được thống kê");
        setData(json);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : "Lỗi tải thống kê",
          "error"
        );
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [range]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Thống kê học tập</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Phân tích hiệu quả ghi nhớ FSRS, thời gian học và các nội dung cần ưu tiên ôn lại.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-border bg-card p-1 text-xs">
          {RANGES.map((r) => (
            <button
              key={r.id}
              onClick={() => setRange(r.id)}
              className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
                range === r.id
                  ? "bg-primary text-primary-foreground"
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
          <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-24 animate-pulse rounded-xl bg-muted" />
            ))}
          </div>
          <div className="h-72 animate-pulse rounded-xl bg-muted" />
        </div>
      ) : (
        <>
          {/* Summary KPIs */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
            <StatTile
              icon={<BookOpen className="h-4 w-4 text-slate-500" />}
              label="Đã học"
              value={data.summary.totalLearned}
            />
            <StatTile
              icon={<CheckCircle2 className="h-4 w-4 text-emerald-600" />}
              label="Đang ghi nhớ"
              value={data.summary.totalRetaining}
            />
            <StatTile
              icon={<CalendarClock className="h-4 w-4 text-blue-600" />}
              label="Đến hạn"
              value={data.summary.totalDue}
            />
            <StatTile
              icon={<TrendingUp className="h-4 w-4 text-indigo-600" />}
              label="Tỷ lệ ghi nhớ"
              value={`${data.summary.overallRetention}%`}
            />
            <StatTile
              icon={<Clock className="h-4 w-4 text-slate-500" />}
              label="Thời gian học"
              value={formatDuration(data.summary.totalStudySeconds)}
            />
            <StatTile
              icon={<Flame className="h-4 w-4 text-amber-500" />}
              label="Chuỗi ngày học"
              value={`${data.summary.studyStreak} ngày`}
            />
          </div>

          {/* Daily Reviews & Retention Charts */}
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="card-surface p-5">
              <h2 className="text-base font-semibold">
                Số câu đã ôn theo ngày
              </h2>
              <p className="text-xs text-muted-foreground">
                Tổng lượt trong kỳ: {data.summary.totalReviewsInRange}
              </p>
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.dailySeries}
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
                    />
                    <Bar
                      dataKey="reviews"
                      name="Lượt ôn"
                      fill="#2563eb"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="card-surface p-5">
              <h2 className="text-base font-semibold">
                Tỷ lệ ghi nhớ theo thời gian (%)
              </h2>
              <p className="text-xs text-muted-foreground">
                Phần trăm lượt đánh giá Hard / Good / Easy trên tổng lượt mỗi ngày
              </p>
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={data.dailySeries}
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
                      domain={[0, 100]}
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
                      formatter={(val: number) => [`${val}%`, "Tỷ lệ ghi nhớ"]}
                    />
                    <Line
                      type="monotone"
                      dataKey="retentionRate"
                      stroke="#10b981"
                      strokeWidth={2}
                      dot={{ r: 2.5 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          {/* Rating Breakdown + 14-day Forecast */}
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="card-surface p-5">
              <h2 className="text-base font-semibold">
                Tỷ lệ đánh giá Again / Hard / Good / Easy
              </h2>
              <div className="mt-4 space-y-3.5">
                {data.ratingBreakdown.map((rb) => (
                  <div key={rb.rating} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium">{rb.name}</span>
                      <span className="text-muted-foreground">
                        <strong className="text-foreground">{rb.count}</strong> lượt ({rb.percent}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${rb.percent}%`,
                          backgroundColor: rb.color,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="card-surface p-5">
              <h2 className="text-base font-semibold">
                Dự báo khối lượng ôn tập 14 ngày tới (FSRS)
              </h2>
              <div className="mt-4 h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.forecast14d}
                    margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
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
                      fill="#6366f1"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          {/* Subject Progress */}
          <section className="card-surface p-5">
            <h2 className="text-base font-semibold">Tiến độ theo từng môn học</h2>
            <div className="mt-4 space-y-4">
              {data.subjectProgress.map((sp) => (
                <div key={sp.id} className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <Link
                      href={`/subjects/${sp.id}`}
                      className="flex items-center gap-2 font-semibold hover:text-primary"
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: sp.color }}
                      />
                      <span>
                        {sp.code} — {sp.name}
                      </span>
                    </Link>
                    <div className="flex flex-wrap items-center gap-3 text-muted-foreground">
                      <span>
                        Đã học: <strong className="text-foreground">{sp.learnedCards}/{sp.totalCards}</strong>
                      </span>
                      <span>
                        Ổn định: <strong className="text-emerald-600">{sp.stableCards}</strong>
                      </span>
                      <span>
                        Ghi nhớ: <strong className="text-foreground">{sp.retentionRate}%</strong>
                      </span>
                      {sp.days_until_exam !== null && (
                        <span className="text-amber-600 dark:text-amber-400">
                          {sp.days_until_exam > 0
                            ? `Còn ${sp.days_until_exam} ngày thi`
                            : "Đã đến/qua ngày thi"}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${sp.progressPercent}%`,
                        backgroundColor: sp.color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Frequently Forgotten Cards */}
          <section className="card-surface p-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="flex items-center gap-2 text-base font-semibold">
                  <AlertCircle className="h-4 w-4 text-red-500" />
                  Nội dung thường xuyên bị quên
                </h2>
                <p className="text-xs text-muted-foreground">
                  Danh sách các thẻ có số lần quên (Lapses) cao nhất để bạn ưu tiên ôn tập
                </p>
              </div>
              {data.frequentlyForgotten.length > 0 && (
                <Link href="/review?mode=weak" className="btn-secondary text-xs">
                  Ôn ngay các thẻ hay quên
                </Link>
              )}
            </div>

            {data.frequentlyForgotten.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Chưa có nội dung nào bị đánh dấu quên.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border text-muted-foreground">
                    <tr>
                      <th className="pb-2 pr-3">Môn</th>
                      <th className="pb-2 pr-3">Nội dung</th>
                      <th className="pb-2 pr-3">Quên</th>
                      <th className="pb-2 pr-3">Stability</th>
                      <th className="pb-2">Ôn tiếp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {data.frequentlyForgotten.map((f) => (
                      <tr key={f.cardId}>
                        <td className="whitespace-nowrap py-2.5 pr-3">
                          <span
                            className="rounded px-2 py-0.5 font-semibold text-white"
                            style={{ backgroundColor: f.subjectColor }}
                          >
                            {f.subjectCode}
                          </span>
                        </td>
                        <td className="max-w-md py-2.5 pr-3">
                          <p className="line-clamp-2 font-medium">{f.question}</p>
                        </td>
                        <td className="whitespace-nowrap py-2.5 pr-3 font-semibold text-red-600 dark:text-red-400">
                          {f.lapses} lần
                        </td>
                        <td className="whitespace-nowrap py-2.5 pr-3 text-muted-foreground">
                          {f.stability} ngày
                        </td>
                        <td className="whitespace-nowrap py-2.5 text-muted-foreground">
                          {formatDateVN(f.due)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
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
