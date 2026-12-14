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
  duplicateStrategy: z.enum(["block", "skip", "overwrite"]).optional(),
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
      duplicateStrategy,
      mockExamOverride,
    } = parsedReq.data;

    const strategy: "block" | "skip" | "overwrite" =
      duplicateStrategy ?? (skipDuplicates ? "skip" : "block");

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

    for (const item of bundle.items) {
      if (!subjectByCode.has(item.subject_code.toUpperCase())) {
        issues.push({
          rowNumber: item.rowNumber,
          external_id: item.external_id,
          severity: "error",
          message: `Mã môn '${item.subject_code}' chưa tồn tại trong hệ thống.`,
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
    const existingByExternalId = new Map<
      string,
      { id: string; external_id: string; subject_id: string; item_type: string }
    >();
    if (candidateIds.length > 0) {
      const { data: existingRows, error: exErr } = await sb
        .from("study_items")
        .select("id, external_id, subject_id, item_type")
        .in("external_id", candidateIds);
      if (exErr) throw exErr;
      for (const r of existingRows || []) {
        existingByExternalId.set(r.external_id, r);
      }
    }

    for (const item of bundle.items) {
      if (existingByExternalId.has(item.external_id)) {
        issues.push({
          rowNumber: item.rowNumber,
          external_id: item.external_id,
          severity: "duplicate_in_db",
          message: `Mã ID '${item.external_id}' đã tồn tại trong kho.`,
        });
      }
    }

    // Check duplicate mock exam ID
    let existingMockExam: { id: string; external_id: string } | null = null;
    if (mockExamMeta) {
      const { data: exExam } = await sb
        .from("mock_exams")
        .select("id, external_id")
        .eq("external_id", mockExamMeta.external_id)
        .maybeSingle();
      if (exExam) {
        existingMockExam = exExam;
        issues.push({
          rowNumber: 0,
          external_id: mockExamMeta.external_id,
          severity: "duplicate_in_db",
          message: `Mã đề thi thử '${mockExamMeta.external_id}' đã tồn tại.`,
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
      (i) =>
        !errorRowNums.has(i.rowNumber) &&
        !existingByExternalId.has(i.external_id)
    );
    const duplicateDbItems = bundle.items.filter(
      (i) =>
        !errorRowNums.has(i.rowNumber) &&
        existingByExternalId.has(i.external_id)
    );

    if (mode === "preview") {
      return NextResponse.json({
        summary: {
          totalParsed: bundle.items.length,
          validNewCount: validNewItems.length,
          errorCount: hardErrors.length,
          duplicateInFileCount: dupesInFile.length,
          duplicateInDbCount: dupesInDb.length,
          duplicateItemsCount: duplicateDbItems.length,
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
        mockExamExists: Boolean(existingMockExam),
        previewItems: bundle.items.slice(0, 100).map((item) => ({
          ...item,
          status: existingByExternalId.has(item.external_id)
            ? "duplicate_in_db"
            : errorRowNums.has(item.rowNumber)
            ? "error"
            : "ready",
        })),
        issues,
      });
    }

    // COMMIT MODE — never silently ignore errors or overwrite without explicit strategy!
    if (hardErrors.length > 0 || dupesInFile.length > 0) {
      return NextResponse.json(
        {
          error:
            "Tệp import còn lỗi cú pháp hoặc trùng ID ngay trong file. Vui lòng sửa trước khi import.",
          issues,
        },
        { status: 400 }
      );
    }

    if (existingMockExam && strategy !== "overwrite") {
      return NextResponse.json(
        {
          error: `Mã đề thi thử '${mockExamMeta?.external_id}' đã tồn tại. Chọn "Ghi đè câu trùng" hoặc đổi mã đề.`,
          issues,
        },
        { status: 409 }
      );
    }

    if (duplicateDbItems.length > 0 && strategy === "block") {
      return NextResponse.json(
        {
          error: `Có ${duplicateDbItems.length} câu trùng ID trong hệ thống. Hãy chọn "Bỏ qua câu trùng" hoặc "Ghi đè câu trùng" để tiếp tục.`,
          issues,
        },
        { status: 409 }
      );
    }

    const itemsToWrite =
      strategy === "overwrite"
        ? [...validNewItems, ...duplicateDbItems]
        : validNewItems;

    if (itemsToWrite.length === 0 && !mockExamMeta) {
      return NextResponse.json(
        { error: "Không có câu hỏi nào để import." },
        { status: 400 }
      );
    }

    // 1. Ensure chapters exist for all items being inserted or overwritten
    const { data: existingChapters } = await sb
      .from("chapters")
      .select("id, subject_id, name");
    const chapterMap = new Map<string, string>();
    for (const ch of existingChapters || []) {
      chapterMap.set(`${ch.subject_id}::${ch.name.toLowerCase()}`, ch.id);
    }

    const chaptersToCreate: Array<{ subject_id: string; name: string }> = [];
    const seenNewChapters = new Set<string>();
    for (const item of itemsToWrite) {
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

      // Create FSRS cards for newly inserted items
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

    // 3. Overwrite duplicate study_items when explicitly confirmed (preserves FSRS history!)
    let overwrittenCount = 0;
    if (strategy === "overwrite" && duplicateDbItems.length > 0) {
      const nowIso = new Date().toISOString();
      const dupIds = duplicateDbItems.map(
        (item) => existingByExternalId.get(item.external_id)!.id
      );

      const { data: existingCards } = await sb
        .from("fsrs_cards")
        .select("item_id, cloze_index")
        .in("item_id", dupIds);

      const existingCardIndexesByItem = new Map<string, Set<number>>();
      for (const c of existingCards || []) {
        const set = existingCardIndexesByItem.get(c.item_id) || new Set<number>();
        set.add(c.cloze_index);
        existingCardIndexesByItem.set(c.item_id, set);
      }

      const newClozeCardsToInsert: Array<{
        item_id: string;
        subject_id: string;
        cloze_index: number;
        enrolled: boolean;
      }> = [];

      for (const item of duplicateDbItems) {
        const existing = existingByExternalId.get(item.external_id)!;
        const subj = subjectByCode.get(item.subject_code.toUpperCase())!;
        const chapterId = item.chapter_name
          ? chapterMap.get(
              `${subj.id}::${item.chapter_name.toLowerCase()}`
            ) || null
          : null;

        const { error: upErr } = await sb
          .from("study_items")
          .update({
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
            updated_at: nowIso,
          })
          .eq("id", existing.id);

        if (upErr) throw upErr;
        overwrittenCount += 1;

        if (existing.subject_id !== subj.id) {
          await sb
            .from("fsrs_cards")
            .update({ subject_id: subj.id, updated_at: nowIso })
            .eq("item_id", existing.id);
        }

        // Ensure any newly added cloze blanks also get FSRS cards without touching existing ones
        if (item.item_type === "cloze") {
          const existingSet =
            existingCardIndexesByItem.get(existing.id) || new Set<number>();
          for (const b of item.cloze_answers) {
            if (!existingSet.has(b.index)) {
              newClozeCardsToInsert.push({
                item_id: existing.id,
                subject_id: subj.id,
                cloze_index: b.index,
                enrolled: true,
              });
            }
          }
        }
      }

      if (newClozeCardsToInsert.length > 0) {
        const { error: ncErr } = await sb
          .from("fsrs_cards")
          .insert(newClozeCardsToInsert);
        if (ncErr) throw ncErr;
      }
    }

    // 4. Create or overwrite Mock Exam + question links
    let createdMockExam = null;
    if (mockExamMeta) {
      const subj = subjectByCode.get(mockExamMeta.subject_code.toUpperCase())!;
      let examId: string;

      if (existingMockExam && strategy === "overwrite") {
        const { data: updatedExam, error: upExErr } = await sb
          .from("mock_exams")
          .update({
            subject_id: subj.id,
            title: mockExamMeta.title,
            description: mockExamMeta.description,
            duration_minutes: mockExamMeta.duration_minutes,
            updated_at: new Date().toISOString(),
          })
          .eq("id", existingMockExam.id)
          .select("*")
          .single();
        if (upExErr) throw upExErr;
        createdMockExam = updatedExam;
        examId = updatedExam.id;

        await sb.from("mock_exam_questions").delete().eq("exam_id", examId);
      } else {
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
        examId = examRow.id;
      }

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
            exam_id: examId,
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
      overwrittenCount,
      skippedDuplicatesCount:
        strategy === "skip" ? duplicateDbItems.length : 0,
      createdMockExam,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
