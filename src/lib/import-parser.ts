import Papa from "papaparse";
import { extractClozeBlanks } from "@/lib/cloze";
import type { ClozeBlank, ItemType } from "@/types/study";

export interface NormalizedImportItem {
  rowNumber: number;
  external_id: string;
  subject_code: string;
  chapter_name: string;
  item_type: ItemType;
  question: string;
  options: Record<string, string> | null;
  correct_answer: string | null;
  key_points: string[];
  cloze_answers: ClozeBlank[];
  explanation: string;
  tags: string[];
}

export interface NormalizedMockExamMeta {
  external_id: string;
  subject_code: string;
  title: string;
  description: string;
  duration_minutes: number;
}

export interface ImportValidationIssue {
  rowNumber: number;
  external_id?: string;
  severity: "error" | "duplicate_in_file" | "duplicate_in_db";
  message: string;
}

export interface ParsedImportBundle {
  items: NormalizedImportItem[];
  mockExam: NormalizedMockExamMeta | null;
  issues: ImportValidationIssue[];
}

function cleanStr(val: unknown): string {
  if (val === null || val === undefined) return "";
  return String(val).trim();
}

function parseStringList(val: unknown): string[] {
  if (!val) return [];
  if (Array.isArray(val)) {
    return val.map((v) => cleanStr(v)).filter(Boolean);
  }
  const str = cleanStr(val);
  if (!str) return [];
  // Support | or ; or newline separators in CSV
  const sep = str.includes("|") ? "|" : str.includes("\n") ? "\n" : ";";
  return str
    .split(sep)
    .map((s) => s.trim())
    .filter(Boolean);
}

function validateAndBuildItem(
  raw: Record<string, unknown>,
  rowNumber: number,
  defaults: {
    subject?: string;
    chapter?: string;
    type?: string;
  }
): { item?: NormalizedImportItem; errors: ImportValidationIssue[] } {
  const errors: ImportValidationIssue[] = [];
  const external_id = cleanStr(raw.id || raw.external_id);
  const subject_code = cleanStr(
    raw.subject || raw.subject_code || defaults.subject
  );
  const chapter_name = cleanStr(raw.chapter || raw.chapter_name || defaults.chapter);
  const rawType = cleanStr(raw.type || raw.item_type || defaults.type).toLowerCase();
  const question = cleanStr(raw.question || raw.prompt || raw.content);
  const explanation = cleanStr(raw.explanation || raw.note || raw.notes);
  const tags = parseStringList(raw.tags);

  let item_type: ItemType = "multiple_choice";
  if (
    rawType === "multiple_choice" ||
    rawType === "mcq" ||
    rawType === "trac_nghiem" ||
    rawType === "mock_exam"
  ) {
    item_type = "multiple_choice";
  } else if (rawType === "cloze" || rawType === "dien_khuyet") {
    item_type = "cloze";
  } else if (
    rawType === "short_answer" ||
    rawType === "essay" ||
    rawType === "tu_luan"
  ) {
    item_type = "short_answer";
  } else if (raw.options || raw.option_a || raw.A) {
    item_type = "multiple_choice";
  } else if (raw.cloze_answers || raw.answers || /\{\{c\d+::|\[\.\.\.\]/.test(question)) {
    item_type = "cloze";
  } else if (raw.model_answer || raw.key_points) {
    item_type = "short_answer";
  } else {
    errors.push({
      rowNumber,
      external_id,
      severity: "error",
      message: "Không xác định được dạng câu hỏi (multiple_choice / cloze / short_answer).",
    });
  }

  if (!external_id) {
    errors.push({
      rowNumber,
      severity: "error",
      message: "Thiếu mã ID câu hỏi (trường 'id').",
    });
  }
  if (!subject_code) {
    errors.push({
      rowNumber,
      external_id,
      severity: "error",
      message: "Thiếu mã môn học (trường 'subject', ví dụ: MKTDL, KTCT...).",
    });
  }
  if (!question) {
    errors.push({
      rowNumber,
      external_id,
      severity: "error",
      message: "Thiếu nội dung câu hỏi (trường 'question').",
    });
  }

  let options: Record<string, string> | null = null;
  let correct_answer: string | null = null;
  let key_points: string[] = [];
  let cloze_answers: ClozeBlank[] = [];

  if (item_type === "multiple_choice") {
    if (raw.options && typeof raw.options === "object" && !Array.isArray(raw.options)) {
      const optObj = raw.options as Record<string, unknown>;
      options = {};
      for (const [k, v] of Object.entries(optObj)) {
        const key = k.trim().toUpperCase();
        const val = cleanStr(v);
        if (key && val) options[key] = val;
      }
    } else {
      const built: Record<string, string> = {};
      const mapKeys: Array<[string, string[]]> = [
        ["A", ["option_a", "a", "A"]],
        ["B", ["option_b", "b", "B"]],
        ["C", ["option_c", "c", "C"]],
        ["D", ["option_d", "d", "D"]],
      ];
      for (const [letter, aliases] of mapKeys) {
        for (const a of aliases) {
          const val = cleanStr(raw[a]);
          if (val) {
            built[letter] = val;
            break;
          }
        }
      }
      if (Object.keys(built).length > 0) options = built;
    }

    correct_answer = cleanStr(raw.correct_answer || raw.answer).toUpperCase();

    if (!options || Object.keys(options).length < 2) {
      errors.push({
        rowNumber,
        external_id,
        severity: "error",
        message: "Câu trắc nghiệm cần ít nhất 2 phương án trả lời (A, B, C, D).",
      });
    }
    if (!correct_answer) {
      errors.push({
        rowNumber,
        external_id,
        severity: "error",
        message: "Thiếu đáp án đúng (trường 'correct_answer', ví dụ: A, B, C hoặc D).",
      });
    } else if (options && !options[correct_answer]) {
      errors.push({
        rowNumber,
        external_id,
        severity: "error",
        message: `Đáp án đúng '${correct_answer}' không khớp với các phương án (${Object.keys(options).join(", ")}).`,
      });
    }
  } else if (item_type === "cloze") {
    const rawAnswers = raw.cloze_answers || raw.answers;
    let normalizedRawAnswers: Array<string | ClozeBlank> | undefined;
    if (Array.isArray(rawAnswers)) {
      normalizedRawAnswers = rawAnswers as Array<string | ClozeBlank>;
    } else if (typeof rawAnswers === "string" && rawAnswers.trim()) {
      normalizedRawAnswers = parseStringList(rawAnswers);
    }
    cloze_answers = extractClozeBlanks(question, normalizedRawAnswers);
    if (cloze_answers.length === 0) {
      errors.push({
        rowNumber,
        external_id,
        severity: "error",
        message:
          "Câu điền khuyết cần có cú pháp {{c1::đáp án}} hoặc dấu [...] kèm danh sách 'answers'.",
      });
    }
  } else if (item_type === "short_answer") {
    correct_answer = cleanStr(
      raw.model_answer || raw.correct_answer || raw.answer
    );
    key_points = parseStringList(raw.key_points);
    if (!correct_answer) {
      errors.push({
        rowNumber,
        external_id,
        severity: "error",
        message: "Câu tự luận ngắn cần có đáp án mẫu (trường 'model_answer' hoặc 'correct_answer').",
      });
    }
  }

  if (errors.length > 0) {
    return { errors };
  }

  return {
    item: {
      rowNumber,
      external_id,
      subject_code,
      chapter_name,
      item_type,
      question,
      options,
      correct_answer,
      key_points,
      cloze_answers,
      explanation,
      tags,
    },
    errors: [],
  };
}

export function parseImportPayload(
  rawText: string,
  format: "json" | "csv",
  fallbackSubject?: string,
  fallbackChapter?: string,
  fallbackType?: string
): ParsedImportBundle {
  const issues: ImportValidationIssue[] = [];
  const items: NormalizedImportItem[] = [];
  let mockExam: NormalizedMockExamMeta | null = null;

  if (!rawText || !rawText.trim()) {
    return {
      items: [],
      mockExam: null,
      issues: [
        {
          rowNumber: 0,
          severity: "error",
          message: "Tệp dữ liệu trống. Vui lòng chọn tệp JSON hoặc CSV hợp lệ.",
        },
      ],
    };
  }

  let rawRows: Array<Record<string, unknown>> = [];
  let defaults = {
    subject: fallbackSubject || "",
    chapter: fallbackChapter || "",
    type: fallbackType || "",
  };

  if (format === "json") {
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch (err) {
      return {
        items: [],
        mockExam: null,
        issues: [
          {
            rowNumber: 0,
            severity: "error",
            message: `Lỗi cú pháp JSON: ${err instanceof Error ? err.message : "Không thể đọc JSON"}`,
          },
        ],
      };
    }

    if (Array.isArray(parsed)) {
      rawRows = parsed.filter(
        (r): r is Record<string, unknown> => Boolean(r && typeof r === "object")
      );
    } else if (parsed && typeof parsed === "object") {
      const obj = parsed as Record<string, unknown>;
      defaults = {
        subject: cleanStr(obj.subject || obj.subject_code) || defaults.subject,
        chapter: cleanStr(obj.chapter || obj.chapter_name) || defaults.chapter,
        type: cleanStr(obj.type || obj.item_type) || defaults.type,
      };

      // Check if Mock Exam import
      if (defaults.type.toLowerCase() === "mock_exam" || obj.exam_id || obj.mock_exam) {
        const examMetaObj =
          (obj.mock_exam && typeof obj.mock_exam === "object"
            ? (obj.mock_exam as Record<string, unknown>)
            : obj) || {};
        const examExternalId = cleanStr(
          examMetaObj.exam_id || examMetaObj.id || `EXAM_${Date.now()}`
        );
        const title = cleanStr(examMetaObj.title || examMetaObj.name);
        const duration = Number(examMetaObj.duration_minutes || 60);
        if (!title) {
          issues.push({
            rowNumber: 0,
            severity: "error",
            message: "Import đề thi thử cần có tiêu đề đề (trường 'title').",
          });
        } else if (!defaults.subject) {
          issues.push({
            rowNumber: 0,
            severity: "error",
            message: "Import đề thi thử cần có mã môn học (trường 'subject', ví dụ: MKTDL).",
          });
        } else {
          mockExam = {
            external_id: examExternalId,
            subject_code: defaults.subject,
            title,
            description: cleanStr(examMetaObj.description),
            duration_minutes: Number.isFinite(duration) && duration > 0 ? Math.round(duration) : 60,
          };
        }
        defaults.type = "multiple_choice";
      }

      const list = obj.questions || obj.items || obj.cards;
      if (Array.isArray(list)) {
        rawRows = list.filter(
          (r): r is Record<string, unknown> => Boolean(r && typeof r === "object")
        );
      } else {
        issues.push({
          rowNumber: 0,
          severity: "error",
          message:
            "JSON cần là một mảng hoặc chứa trường 'questions' / 'items' dạng danh sách.",
        });
      }
    } else {
      issues.push({
        rowNumber: 0,
        severity: "error",
        message: "Định dạng JSON không hợp lệ.",
      });
    }
  } else {
    // CSV
    const csvResult = Papa.parse<Record<string, unknown>>(rawText, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (h) => h.trim(),
    });
    if (csvResult.errors.length > 0) {
      for (const e of csvResult.errors.slice(0, 10)) {
        issues.push({
          rowNumber: (e.row ?? 0) + 2,
          severity: "error",
          message: `Lỗi CSV dòng ${(e.row ?? 0) + 2}: ${e.message}`,
        });
      }
    }
    rawRows = csvResult.data;
  }

  const seenIds = new Set<string>();
  rawRows.forEach((raw, idx) => {
    const rowNumber = format === "csv" ? idx + 2 : idx + 1;
    const { item, errors } = validateAndBuildItem(raw, rowNumber, defaults);
    if (errors.length > 0) {
      issues.push(...errors);
      return;
    }
    if (item) {
      if (seenIds.has(item.external_id)) {
        issues.push({
          rowNumber,
          external_id: item.external_id,
          severity: "duplicate_in_file",
          message: `Mã ID '${item.external_id}' bị trùng lặp ngay trong file tải lên.`,
        });
        return;
      }
      seenIds.add(item.external_id);
      items.push(item);
    }
  });

  return { items, mockExam, issues };
}

export const IMPORT_TEMPLATES = {
  multiple_choice_json: JSON.stringify(
    {
      subject: "MKTDL",
      chapter: "Chương 1: Tổng quan Marketing du lịch",
      type: "multiple_choice",
      questions: [
        {
          id: "MKTDL_C1_001",
          question: "Nội dung câu hỏi trắc nghiệm số 1?",
          options: {
            A: "Phương án A",
            B: "Phương án B",
            C: "Phương án C",
            D: "Phương án D",
          },
          correct_answer: "B",
          explanation: "Giải thích lý do chọn phương án B.",
          tags: ["chuong-1", "khai-niem"],
        },
      ],
    },
    null,
    2
  ),
  mock_exam_json: JSON.stringify(
    {
      type: "mock_exam",
      exam_id: "MKTDL_DE_01",
      subject: "MKTDL",
      title: "Đề thi thử số 1 - Marketing du lịch (50 câu)",
      description: "Đề tổng hợp toàn bộ các chương, thời gian 60 phút.",
      duration_minutes: 60,
      questions: [
        {
          id: "MKTDL_DE01_001",
          chapter: "Chương 1",
          question: "Nội dung câu 1 trong đề thi thử?",
          options: {
            A: "Phương án A",
            B: "Phương án B",
            C: "Phương án C",
            D: "Phương án D",
          },
          correct_answer: "A",
          explanation: "Giải thích đáp án câu 1.",
        },
      ],
    },
    null,
    2
  ),
  cloze_json: JSON.stringify(
    {
      subject: "KTCT",
      chapter: "Chương 2: Hàng hóa và thị trường",
      type: "cloze",
      items: [
        {
          id: "KTCT_CLOZE_001",
          question:
            "Hàng hóa có hai thuộc tính cơ bản là [...] và [...].",
          answers: ["Giá trị sử dụng", "Giá trị"],
          explanation:
            "Mỗi vị trí khuyết trong câu này sẽ tự động có một lịch ôn tập FSRS độc lập.",
          tags: ["hang-hoa"],
        },
        {
          id: "KTCT_CLOZE_002",
          question:
            "Bạn cũng có thể dùng cú pháp Anki: {{c1::Lao động cụ thể}} tạo ra giá trị sử dụng, còn {{c2::Lao động trừu tượng}} tạo ra giá trị.",
          explanation: "Ghi chú thêm về tính hai mặt của lao động sản xuất hàng hóa.",
          tags: ["lao-dong"],
        },
      ],
    },
    null,
    2
  ),
  short_answer_json: JSON.stringify(
    {
      subject: "HVKH",
      chapter: "Chương 4: Thái độ người tiêu dùng",
      type: "short_answer",
      items: [
        {
          id: "HVKH_SA_001",
          question:
            "Trình bày ba thành phần cơ bản trong mô hình thái độ của người tiêu dùng.",
          model_answer:
            "Mô hình thái độ ba thành phần gồm: (1) Thành phần nhận thức (kiến thức, niềm tin về sản phẩm), (2) Thành phần cảm xúc (cảm giác thích hay không thích), và (3) Thành phần hành vi (xu hướng hành động, dự định mua).",
          key_points: [
            "Thành phần nhận thức (Cognitive)",
            "Thành phần cảm xúc (Affective)",
            "Thành phần hành vi (Conative)",
          ],
          explanation: "Nêu rõ ví dụ minh họa cho từng thành phần sẽ được điểm tối đa.",
          tags: ["thai-do"],
        },
      ],
    },
    null,
    2
  ),
  multiple_choice_csv: `id,subject,chapter,type,question,option_a,option_b,option_c,option_d,correct_answer,explanation,tags
MKTDL_CSV_001,MKTDL,Chương 1,multiple_choice,"Nội dung câu hỏi trắc nghiệm mẫu?","Đáp án A","Đáp án B","Đáp án C","Đáp án D",B,"Giải thích đáp án B","chuong-1;mau"`,
};
