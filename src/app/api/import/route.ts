import { NextResponse } from "next/server";
import { z } from "zod";
import { guardApiRequest, handleApiError } from "@/lib/api-helpers";
import {
  ImportValidationIssue,
  parseImportPayload,
} from "@/lib/import-parser";
import { getSupabaseAdmin } from "@/lib/supabase";

const importRequestSchema = z.object({
  mode: z.enum(["preview", "commit"]),
  format: z.enum(["json", "csv"]),
  content: z.string(),
  fallbackSubject: z.string().optional(),
  fallbackChapter: z.string().optional(),
  fallbackType: z.string().optional(),
  skipDuplicates: z.boolean().optional().default(false),
  // Optional overrides when importing CSV as a Mock Exam directly
  mockExamOverride: z
    .object({
      external_id: z.string().trim().min(1),
      subject_code: z.string().trim().min(1),
      title: z.string().trim().min(1),
      description: z.string().optional().default(""),
      duration_minutes: z.number().int().min(5).max(300).default(60),
    })
    .nullable()
    .optional(),
});

export async function POST(req: Request) {
  const guard = await guardApiRequest();
  if (guard) return guard;

  try {
    const body = await req.json();
    const parsedReq = importRequestSchema.safeParse(body);
    if (!parsedReq.success) {
      return NextResponse.json(
        { error: "Yêu cầu import không hợp lệ.", details: parsedReq.error.flatten() },
        { status: 400 }
      );
    }

    const {
      mode,
      format,
      content,
      fallbackSubject,
      fallbackChapter,
      fallbackType,
      skipDuplicates,
      mockExamOverride,
    } = parsedReq.data;

    const bundle = parseImportPayload(
      content,
      format,
      fallbackSubject,
      fallbackChapter,
      fallbackType
    );

    const mockExamMeta = mockExamOverride || bundle.mockExam;

    const sb = getSupabaseAdmin();
    const { data: subjects, error: subjErr } = await sb
      .from("subjects")
      .select("id, code, name");
    if (subjErr) throw subjErr;

    const subjectByCode = new Map(
      (subjects || []).map((s) => [s.code.toUpperCase(), s])
    );

    const issues: ImportValidationIssue[] = [...bundle.issues];

    // Check unknown subject codes
    for (const item of bundle.items) {
      if (!subjectByCode.has(item.subject_code.toUpperCase())) {
        issues.push({
          rowNumber: item.rowNumber,
          external_id: item.external_id,
          severity: "error",
          message: `Mã môn '${item.subject_code}' chưa tồn tại trong hệ thống. Hãy tạo môn học trước hoặc sửa mã môn.`,
        });
      }
    }

    if (
      mockExamMeta &&
      !subjectByCode.has(mockExamMeta.subject_code.toUpperCase())
    ) {
      issues.push({
        rowNumber: 0,
        external_id: mockExamMeta.external_id,
        severity: "error",
        message: `Mã môn '${mockExamMeta.subject_code}' của đề thi thử chưa tồn tại.`,
      });
    }

    // Check duplicate external_ids already in DB
    const candidateIds = bundle.items.map((i) => i.external_id);
    const existingIdSet = new Set<string>();
    if (candidateIds.length > 0) {
      const { data: existingRows, error: exErr } = await sb
        .from("study_items")
        .select("external_id")
        .in("external_id", candidateIds);
      if (exErr) throw exErr;
      for (const r of existingRows || []) {
        existingIdSet.add(r.external_id);
      }
    }

    for (const item of bundle.items) {
      if (existingIdSet.has(item.external_id)) {
        issues.push({
          rowNumber: item.rowNumber,
          external_id: item.external_id,
          severity: "duplicate_in_db",
          message: `Mã ID '${item.external_id}' đã tồn tại trong kho dữ liệu (không tự ý ghi đè).`,
        });
      }
    }

    // Check duplicate mock exam ID
    let mockExamExists = false;
    if (mockExamMeta) {
      const { data: exExam } = await sb
        .from("mock_exams")
        .select("id, external_id")
        .eq("external_id", mockExamMeta.external_id)
        .maybeSingle();
      if (exExam) {
        mockExamExists = true;
        issues.push({
          rowNumber: 0,
          external_id: mockExamMeta.external_id,
          severity: "duplicate_in_db",
          message: `Mã đề thi thử '${mockExamMeta.external_id}' đã tồn tại trong hệ thống.`,
        });
      }
    }

    const hardErrors = issues.filter((i) => i.severity === "error");
    const dupesInFile = issues.filter((i) => i.severity === "duplicate_in_file");
    const dupesInDb = issues.filter((i) => i.severity === "duplicate_in_db");

    const errorRowNums = new Set(
      [...hardErrors, ...dupesInFile].map((i) => i.rowNumber)
    );
    const validNewItems = bundle.items.filter(
      (i) => !errorRowNums.has(i.rowNumber) && !existingIdSet.has(i.external_id)
    );

    if (mode === "preview") {
      return NextResponse.json({
        summary: {
          totalParsed: bundle.items.length,
          validNewCount: validNewItems.length,
          errorCount: hardErrors.length,
          duplicateInFileCount: dupesInFile.length,
          duplicateInDbCount: dupesInDb.length,
          totalFsrsCardsToCreate: validNewItems.reduce(
            (sum, i) =>
              sum +
              (i.item_type === "cloze"
                ? Math.max(1, i.cloze_answers.length)
                : i.item_type === "short_answer"
                ? 1
                : 0),
            0
          ),
        },
        mockExam: mockExamMeta,
        mockExamExists,
        previewItems: bundle.items.slice(0, 100).map((item) => ({
          ...item,
          status: existingIdSet.has(item.external_id)
            ? "duplicate_in_db"
            : errorRowNums.has(item.rowNumber)
            ? "error"
            : "ready",
        })),
        issues,
      });
    }

    // COMMIT MODE — never silently ignore errors or overwrite existing records!
    if (hardErrors.length > 0 || dupesInFile.length > 0) {
      return NextResponse.json(
        {
          error:
            "Tệp import vẫn còn lỗi cú pháp hoặc trùng ID trong file. Vui lòng sửa lỗi trước khi xác nhận import.",
          issues,
        },
        { status: 400 }
      );
    }

    if (mockExamExists) {
      return NextResponse.json(
        {
          error: `Mã đề thi thử '${mockExamMeta?.external_id}' đã tồn tại. Vui lòng đổi mã đề khác.`,
          issues,
        },
        { status: 409 }
      );
    }

    if (dupesInDb.length > 0 && !skipDuplicates) {
      return NextResponse.json(
        {
          error: `Có ${dupesInDb.length} câu hỏi bị trùng ID đã có trong hệ thống. Hệ thống không tự ý ghi đè — hãy bật tùy chọn "Bỏ qua câu trùng ID" hoặc đổi ID trước khi import.`,
          issues,
        },
        { status: 409 }
      );
    }

    if (validNewItems.length === 0 && !mockExamMeta) {
      return NextResponse.json(
        { error: "Không có câu hỏi mới hợp lệ nào để import." },
        { status: 400 }
      );
    }

    // 1. Ensure chapters exist for each (subject_id, chapter_name)
    const { data: existingChapters } = await sb
      .from("chapters")
      .select("id, subject_id, name");
    const chapterMap = new Map<string, string>();
    for (const ch of existingChapters || []) {
      chapterMap.set(`${ch.subject_id}::${ch.name.toLowerCase()}`, ch.id);
    }

    const chaptersToCreate: Array<{ subject_id: string; name: string }> = [];
    const seenNewChapters = new Set<string>();
    for (const item of validNewItems) {
      if (!item.chapter_name) continue;
      const subj = subjectByCode.get(item.subject_code.toUpperCase())!;
      const key = `${subj.id}::${item.chapter_name.toLowerCase()}`;
      if (!chapterMap.has(key) && !seenNewChapters.has(key)) {
        seenNewChapters.add(key);
        chaptersToCreate.push({ subject_id: subj.id, name: item.chapter_name });
      }
    }

    if (chaptersToCreate.length > 0) {
      const { data: createdChapters, error: chErr } = await sb
        .from("chapters")
        .insert(chaptersToCreate)
        .select("id, subject_id, name");
      if (chErr) throw chErr;
      for (const ch of createdChapters || []) {
        chapterMap.set(`${ch.subject_id}::${ch.name.toLowerCase()}`, ch.id);
      }
    }

    // 2. Insert new study_items
    let insertedItems: Array<{
      id: string;
      external_id: string;
      subject_id: string;
      item_type: string;
      cloze_answers: Array<{ index: number }>;
    }> = [];

    if (validNewItems.length > 0) {
      const rowsToInsert = validNewItems.map((item) => {
        const subj = subjectByCode.get(item.subject_code.toUpperCase())!;
        const chapterId = item.chapter_name
          ? chapterMap.get(
              `${subj.id}::${item.chapter_name.toLowerCase()}`
            ) || null
          : null;
        return {
          external_id: item.external_id,
          subject_id: subj.id,
          chapter_id: chapterId,
          item_type: item.item_type,
          question: item.question,
          options: item.options,
          correct_answer: item.correct_answer,
          key_points: item.key_points,
          cloze_answers: item.cloze_answers,
          explanation: item.explanation,
          tags: item.tags,
        };
      });

      const { data: ins, error: insErr } = await sb
        .from("study_items")
        .insert(rowsToInsert)
        .select("id, external_id, subject_id, item_type, cloze_answers");
      if (insErr) throw insErr;
      insertedItems = ins || [];

      // 3. Create FSRS cards for inserted items
      const fsrsCardsToInsert: Array<{
        item_id: string;
        subject_id: string;
        cloze_index: number;
        enrolled: boolean;
      }> = [];

      for (const it of insertedItems) {
        if (it.item_type === "cloze") {
          const blanks = Array.isArray(it.cloze_answers) ? it.cloze_answers : [];
          for (const b of blanks) {
            fsrsCardsToInsert.push({
              item_id: it.id,
              subject_id: it.subject_id,
              cloze_index: Number(b.index) || 1,
              enrolled: true,
            });
          }
        } else {
          fsrsCardsToInsert.push({
            item_id: it.id,
            subject_id: it.subject_id,
            cloze_index: 0,
            enrolled: it.item_type !== "multiple_choice",
          });
        }
      }

      if (fsrsCardsToInsert.length > 0) {
        const { error: cardsErr } = await sb
          .from("fsrs_cards")
          .insert(fsrsCardsToInsert);
        if (cardsErr) throw cardsErr;
      }
    }

    // 4. If Mock Exam import, create mock_exams + link all questions in order
    let createdMockExam = null;
    if (mockExamMeta) {
      const subj = subjectByCode.get(mockExamMeta.subject_code.toUpperCase())!;
      const { data: examRow, error: examErr } = await sb
        .from("mock_exams")
        .insert({
          external_id: mockExamMeta.external_id,
          subject_id: subj.id,
          title: mockExamMeta.title,
          description: mockExamMeta.description,
          duration_minutes: mockExamMeta.duration_minutes,
        })
        .select("*")
        .single();
      if (examErr) throw examErr;
      createdMockExam = examRow;

      // Map external_id -> item.id (both newly inserted and pre-existing if skipped)
      const allExternalIds = bundle.items.map((i) => i.external_id);
      const { data: linkedItems } = await sb
        .from("study_items")
        .select("id, external_id")
        .in("external_id", allExternalIds);
      const extToId = new Map(
        (linkedItems || []).map((r) => [r.external_id, r.id])
      );

      const joinRows = bundle.items
        .map((item, idx) => {
          const itemId = extToId.get(item.external_id);
          if (!itemId) return null;
          return {
            exam_id: examRow.id,
            item_id: itemId,
            sort_order: idx + 1,
          };
        })
        .filter((r): r is NonNullable<typeof r> => Boolean(r));

      if (joinRows.length > 0) {
        const { error: joinErr } = await sb
          .from("mock_exam_questions")
          .insert(joinRows);
        if (joinErr) throw joinErr;
      }
    }

    return NextResponse.json({
      ok: true,
      importedCount: insertedItems.length,
      skippedDuplicatesCount: existingIdSet.size,
      createdMockExam,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
