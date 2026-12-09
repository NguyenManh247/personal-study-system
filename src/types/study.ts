export type ExamFormat = "multiple_choice" | "essay" | "mixed";
export type ItemType = "multiple_choice" | "cloze" | "short_answer";
export type FsrsRatingValue = 1 | 2 | 3 | 4; // 1=Again, 2=Hard, 3=Good, 4=Easy

export interface Subject {
  id: string;
  code: string;
  name: string;
  exam_format: ExamFormat;
  description: string;
  color: string;
  exam_date: string | null;
  exam_notes: string;
  created_at: string;
  updated_at: string;
}

export interface Chapter {
  id: string;
  subject_id: string;
  name: string;
  sort_order: number;
  created_at: string;
}

export interface ClozeBlank {
  index: number;
  answer: string;
  hint?: string;
}

export interface StudyItem {
  id: string;
  external_id: string;
  subject_id: string;
  chapter_id: string | null;
  item_type: ItemType;
  question: string;
  options: Record<string, string> | null;
  correct_answer: string | null;
  key_points: string[];
  cloze_answers: ClozeBlank[];
  explanation: string;
  tags: string[];
  mcq_attempts: number;
  mcq_correct: number;
  mcq_wrong: number;
  last_mcq_correct: boolean | null;
  created_at: string;
  updated_at: string;
  // Joined optional fields
  subject?: Pick<Subject, "id" | "code" | "name" | "color" | "exam_format">;
  chapter?: Pick<Chapter, "id" | "name"> | null;
  fsrs_cards?: FsrsCardRow[];
}

export interface FsrsCardRow {
  id: string;
  item_id: string;
  subject_id: string;
  cloze_index: number;
  enrolled: boolean;
  state: number; // 0=New, 1=Learning, 2=Review, 3=Relearning
  due: string;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  first_learned_at: string | null;
  last_review: string | null;
  created_at: string;
  updated_at: string;
  item?: StudyItem;
  subject?: Pick<Subject, "id" | "code" | "name" | "color">;
}

export interface MockExam {
  id: string;
  external_id: string;
  subject_id: string;
  title: string;
  description: string;
  duration_minutes: number;
  created_at: string;
  updated_at: string;
  question_count?: number;
  last_attempt?: MockExamAttempt | null;
  subject?: Pick<Subject, "id" | "code" | "name" | "color">;
}

export interface MockExamAttempt {
  id: string;
  exam_id: string | null;
  subject_id: string;
  title: string;
  total_questions: number;
  correct_count: number;
  wrong_count: number;
  unanswered_count: number;
  score_percent: number;
  duration_seconds: number;
  answers_json: Record<string, string>;
  completed_at: string;
}

export interface ReviewLogRow {
  id: string;
  card_id: string | null;
  item_id: string;
  subject_id: string;
  rating: FsrsRatingValue;
  state: number;
  due: string;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  last_elapsed_days: number;
  scheduled_days: number;
  duration_ms: number;
  source: "fsrs" | "quiz" | "mock_exam";
  reviewed_at: string;
}

export interface UserSettings {
  id: number;
  display_name: string;
  desired_retention: number;
  max_new_per_day: number;
  max_reviews_per_day: number;
  max_answer_seconds: number;
  theme: "light" | "dark";
  ai_provider: "gemini" | "openai";
  ai_model: string;
  updated_at: string;
}

export interface SubjectSummary extends Subject {
  total_items: number;
  total_cards: number;
  new_cards: number;
  due_cards: number;
  stable_cards: number;
  reviewed_cards: number;
  mcq_count: number;
  cloze_count: number;
  short_answer_count: number;
  mock_exam_count: number;
  mastery_percent: number;
  days_until_exam: number | null;
  chapters_count: number;
}

export interface AiGradeResult {
  covered_points: string[];
  missing_points: string[];
  inaccuracies: string[];
  completeness_score: number; // 0-100
  suggested_rating: "Again" | "Hard" | "Good" | "Easy";
  feedback: string;
  provider: string;
}

export interface RatingPreview {
  rating: FsrsRatingValue;
  label: string;
  intervalText: string;
  due: string;
}
