-- ============================================================
-- PERSONAL STUDY SYSTEM — SUPABASE POSTGRESQL SCHEMA
-- Active Recall + FSRS Spaced Repetition + Mock Exam System
-- Safe to run multiple times (idempotent)
-- ============================================================

create extension if not exists "pgcrypto";

-- 1. Subjects (Môn học)
create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  exam_format text not null check (exam_format in ('multiple_choice', 'essay', 'mixed')),
  description text not null default '',
  color text not null default '#2563eb',
  exam_date date,
  exam_notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Chapters (Chương / Chủ đề)
create table if not exists public.chapters (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  name text not null,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  unique (subject_id, name)
);

-- 3. Study Items (Kho nội dung: Trắc nghiệm, Điền khuyết, Tự luận ngắn)
create table if not exists public.study_items (
  id uuid primary key default gen_random_uuid(),
  external_id text not null unique,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  chapter_id uuid references public.chapters(id) on delete set null,
  item_type text not null check (item_type in ('multiple_choice', 'cloze', 'short_answer')),
  question text not null,
  options jsonb,
  correct_answer text,
  key_points jsonb not null default '[]'::jsonb,
  cloze_answers jsonb not null default '[]'::jsonb,
  explanation text not null default '',
  tags jsonb not null default '[]'::jsonb,
  mcq_attempts int not null default 0,
  mcq_correct int not null default 0,
  mcq_wrong int not null default 0,
  last_mcq_correct boolean,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. FSRS Cards (Đơn vị lặp lại ngắt quãng — mỗi vị trí khuyết có 1 card độc lập)
create table if not exists public.fsrs_cards (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.study_items(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  cloze_index int not null default 0,
  enrolled boolean not null default true,
  state int not null default 0 check (state in (0, 1, 2, 3)),
  due timestamptz not null default now(),
  stability double precision not null default 0,
  difficulty double precision not null default 0,
  elapsed_days int not null default 0,
  scheduled_days int not null default 0,
  learning_steps int not null default 0,
  reps int not null default 0,
  lapses int not null default 0,
  first_learned_at timestamptz,
  last_review timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (item_id, cloze_index)
);

-- 5. Mock Exams (Đề thi thử — ví dụ bộ đề 50 câu)
create table if not exists public.mock_exams (
  id uuid primary key default gen_random_uuid(),
  external_id text not null unique,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  title text not null,
  description text not null default '',
  duration_minutes int not null default 60,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 6. Mock Exam Questions (Danh sách câu hỏi thuộc từng đề thi thử)
create table if not exists public.mock_exam_questions (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.mock_exams(id) on delete cascade,
  item_id uuid not null references public.study_items(id) on delete cascade,
  sort_order int not null default 0,
  unique (exam_id, item_id)
);

-- 7. Mock Exam Attempts (Lịch sử làm đề thi thử)
create table if not exists public.mock_exam_attempts (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid references public.mock_exams(id) on delete set null,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  title text not null,
  total_questions int not null,
  correct_count int not null,
  wrong_count int not null,
  unanswered_count int not null default 0,
  score_percent double precision not null,
  duration_seconds int not null default 0,
  answers_json jsonb not null default '{}'::jsonb,
  completed_at timestamptz not null default now()
);

-- 8. Review Logs (Lịch sử đánh giá FSRS & luyện tập)
create table if not exists public.review_logs (
  id uuid primary key default gen_random_uuid(),
  card_id uuid references public.fsrs_cards(id) on delete cascade,
  item_id uuid not null references public.study_items(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  rating int not null check (rating in (1, 2, 3, 4)),
  state int not null default 0,
  due timestamptz not null default now(),
  stability double precision not null default 0,
  difficulty double precision not null default 0,
  elapsed_days int not null default 0,
  last_elapsed_days int not null default 0,
  scheduled_days int not null default 0,
  duration_ms int not null default 0,
  source text not null default 'fsrs' check (source in ('fsrs', 'quiz', 'mock_exam')),
  reviewed_at timestamptz not null default now()
);

-- 9. Study Sessions (Các phiên học)
create table if not exists public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid references public.subjects(id) on delete set null,
  session_type text not null check (session_type in ('fsrs_review', 'new_cards', 'quiz', 'mock_exam')),
  total_items int not null default 0,
  correct_items int not null default 0,
  duration_seconds int not null default 0,
  started_at timestamptz not null default now(),
  ended_at timestamptz not null default now()
);

-- 10. User Settings (Cài đặt hệ thống & FSRS)
create table if not exists public.user_settings (
  id int primary key default 1 check (id = 1),
  display_name text not null default 'Học viên cá nhân',
  desired_retention double precision not null default 0.9 check (desired_retention >= 0.7 and desired_retention <= 0.97),
  max_new_per_day int not null default 20 check (max_new_per_day >= 0 and max_new_per_day <= 500),
  max_reviews_per_day int not null default 100 check (max_reviews_per_day >= 1 and max_reviews_per_day <= 2000),
  max_answer_seconds int not null default 180 check (max_answer_seconds >= 30 and max_answer_seconds <= 600),
  theme text not null default 'light' check (theme in ('light', 'dark')),
  ai_provider text not null default 'gemini' check (ai_provider in ('gemini', 'openai')),
  ai_model text not null default 'gemini-2.5-flash',
  updated_at timestamptz not null default now()
);

-- Indexes for performance
create index if not exists idx_chapters_subject on public.chapters(subject_id);
create index if not exists idx_study_items_subject on public.study_items(subject_id);
create index if not exists idx_study_items_chapter on public.study_items(chapter_id);
create index if not exists idx_study_items_type on public.study_items(item_type);
create index if not exists idx_fsrs_cards_subject_due on public.fsrs_cards(subject_id, enrolled, state, due);
create index if not exists idx_fsrs_cards_item on public.fsrs_cards(item_id);
create index if not exists idx_review_logs_reviewed_at on public.review_logs(reviewed_at desc);
create index if not exists idx_review_logs_subject on public.review_logs(subject_id);
create index if not exists idx_mock_exams_subject on public.mock_exams(subject_id);
create index if not exists idx_mock_exam_attempts_subject on public.mock_exam_attempts(subject_id, completed_at desc);

-- Enable Row Level Security (blocks anonymous direct client access; backend uses service_role key)
alter table public.subjects enable row level security;
alter table public.chapters enable row level security;
alter table public.study_items enable row level security;
alter table public.fsrs_cards enable row level security;
alter table public.mock_exams enable row level security;
alter table public.mock_exam_questions enable row level security;
alter table public.mock_exam_attempts enable row level security;
alter table public.review_logs enable row level security;
alter table public.study_sessions enable row level security;
alter table public.user_settings enable row level security;

-- Grant privileges to service_role (required on hardened Supabase PostgreSQL projects)
grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;

-- Seed default settings
insert into public.user_settings (id) values (1) on conflict (id) do nothing;

-- Seed 5 initial subjects (can be edited/deleted/added freely by the user)
insert into public.subjects (code, name, exam_format, description, color)
values
  ('MKTDL', 'Marketing du lịch', 'multiple_choice', 'Ôn tập trắc nghiệm theo chương, đề thi thử 50 câu và FSRS cho câu sai.', '#2563eb'),
  ('KTCT', 'Kinh tế chính trị', 'essay', 'Ôn tập tự luận bằng Active Recall (Điền khuyết & Trả lời ngắn) kết hợp FSRS.', '#059669'),
  ('HVKH', 'Hành vi khách hàng', 'essay', 'Ôn tập tự luận bằng Active Recall (Điền khuyết & Trả lời ngắn) kết hợp FSRS.', '#d97706'),
  ('QTTMĐT', 'Quản trị thương mại điện tử', 'essay', 'Ôn tập tự luận bằng Active Recall (Điền khuyết & Trả lời ngắn) kết hợp FSRS.', '#7c3aed'),
  ('QTMKT', 'Quản trị Marketing', 'essay', 'Ôn tập tự luận bằng Active Recall (Điền khuyết & Trả lời ngắn) kết hợp FSRS.', '#e11d48')
on conflict (code) do nothing;
