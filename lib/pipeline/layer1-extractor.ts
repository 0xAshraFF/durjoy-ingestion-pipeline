import { runWithFallback } from '@/lib/providers/run-with-fallback'
import { createAdminClient } from '@/lib/supabase/admin'
import { v4 as uuidv4 } from 'uuid'
import type { Layer1Question, ExamTrack, Language } from '@/types'
import type { AIModelSelection } from '@/lib/providers'

export interface ExtractLayer1Params {
  batchId: string
  pageId: string
  imageBase64: string
  imageMimeType: 'image/jpeg' | 'image/png' | 'image/webp'
  examTrack: ExamTrack
  setId: string
  pageNumber: number
  language?: Language
  defaultExamSession?: string | null
  modelSelection?: AIModelSelection
  /**
   * When true, `setId` is an operator-supplied stable identifier (e.g.
   * "med_2023_24_set01") and question_id is built as `${setId}_q{NNN}` verbatim.
   * When false (auto mode), the detected exam-session slug is appended to keep
   * multi-session batches unique. (PL-1)
   */
  setIdExplicit?: boolean
}

export interface ExtractLayer1Result {
  questions: Layer1Question[]
  rawResponse: string
  confidence: number
  examSession: string | null
}

const SYSTEM_PROMPT = `You are a precise OCR and data extraction assistant for Bengali and English admission exam question papers.

RULES (non-negotiable):
1. Extract ONLY what is printed on the page. Do not add, infer, or correct anything.
2. Do NOT classify questions by subject or topic.
3. Do NOT use outside knowledge to judge if answers are correct.
4. If the printed answer seems wrong, keep it exactly as printed and set possible_source_error=true.
5. Preserve Bengali text exactly as written (বাংলা).
6. Extract every MCQ question visible on the page.
7. If any option text is unclear or missing, set the option to "" and flag needs_review=true.
8. Set confidence_score between 0.0 and 1.0 based on image quality and text clarity.
9. Detect the full printed exam/session title when visible, for example "Medical Admission test 2023-24".

OUTPUT: Valid JSON object only. No markdown, no explanation.`

function buildExtractionPrompt(params: ExtractLayer1Params): string {
  return `Extract all MCQ questions from this exam page image.

Page number: ${params.pageNumber}
Set ID: ${params.setId}
Exam track: ${params.examTrack}
Current session from previous pages: ${params.defaultExamSession ?? ''}

For each question, return a JSON object with this exact schema:
{
  "question_id": "${params.setId}_q{NNN}",
  "set_id": "${params.setId}",
  "exam_track": "${params.examTrack}",
  "source_type": "pdf",
  "exam_session": "<full printed exam/session title if visible on this page, otherwise use the current session above, otherwise empty string>",
  "source_page": ${params.pageNumber},
  "source_question_number": <number as printed>,
  "question_number": <sequential number>,
  "language": "${params.language ?? 'bn'}",
  "question_text": "<exact text from image>",
  "options": {
    "A": "<exact option A text>",
    "B": "<exact option B text>",
    "C": "<exact option C text>",
    "D": "<exact option D text>"
  },
  "correct_answer": "<A, B, C, or D — exactly as printed>",
  "answer_text": "<full text of the correct option>",
  "explanation": "<explanation if printed, else empty string>",
  "confidence_score": <0.0-1.0>,
  "needs_review": <true if any field is uncertain>,
  "review_reasons": ["<reason1>", "<reason2>"],
  "possible_source_error": <true if printed answer seems incorrect>,
  "version": 1
}

Return a JSON object: { "questions": [ {...}, {...} ] }
If no questions are found on this page, return { "questions": [] }`
}

function cleanExamSession(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const cleaned = value.replace(/\s+/g, ' ').trim()
  return cleaned.length > 0 ? cleaned : null
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

/**
 * Build the canonical question_id (PL-1). With an operator-supplied set_id we emit
 * exactly `${setId}_q{NNN}` (CLAUDE.md schema: "med_2023_24_set01_q001"). In auto
 * mode (no explicit set_id) we append the detected exam-session slug so a batch
 * that spans multiple sessions still yields unique ids.
 */
function buildQuestionId(
  setId: string,
  examSession: string | null,
  questionNumber: number | null | undefined,
  setIdExplicit: boolean,
): string {
  const sessionPart = setIdExplicit || !examSession ? '' : `_${slugify(examSession)}`
  const number = String(questionNumber ?? 0).padStart(3, '0')
  return `${setId}${sessionPart}_q${number}`
}

export async function extractLayer1(params: ExtractLayer1Params): Promise<ExtractLayer1Result> {
  const supabase = createAdminClient()

  // Mark page as extracting
  await supabase.from('source_pages').update({ status: 'extracting' }).eq('id', params.pageId)

  let rawResponse = ''
  const questions: Layer1Question[] = []
  let overallConfidence = 0
  let pageExamSession = cleanExamSession(params.defaultExamSession)

  try {
    const { response } = await runWithFallback({
      task: 'layer1_extraction',
      batchId: params.batchId,
      pageId: params.pageId,
      request: {
        systemPrompt: SYSTEM_PROMPT,
        messages: [{ role: 'user', content: buildExtractionPrompt(params) }],
        images: [{ base64: params.imageBase64, mimeType: params.imageMimeType }],
        responseFormat: 'json',
        temperature: 0.05,
        maxTokens: 8192,
      },
      modelSelection: params.modelSelection,
    })

    rawResponse = response.content

    // Parse response
    let parsed: Layer1Question[]
    try {
      const cleaned = rawResponse.trim().replace(/^```json\n?/, '').replace(/\n?```$/, '')
      const decoded = JSON.parse(cleaned)
      if (Array.isArray(decoded)) {
        parsed = decoded
      } else if (Array.isArray(decoded.questions)) {
        parsed = decoded.questions
      } else {
        parsed = [decoded]
      }
    } catch {
      await supabase.from('source_pages').update({
        status: 'failed',
        error_message: 'Failed to parse JSON response',
      }).eq('id', params.pageId)

      return { questions: [], rawResponse, confidence: 0, examSession: pageExamSession }
    }

    pageExamSession = parsed
      .map(q => cleanExamSession(q.exam_session))
      .find((session): session is string => Boolean(session)) ?? pageExamSession

    // Store each question
    const setIdExplicit = params.setIdExplicit ?? false
    for (const q of parsed) {
      const questionDbId = uuidv4()
      const examSession = cleanExamSession(q.exam_session) ?? pageExamSession
      const questionNumber = q.source_question_number ?? q.question_number
      // set_id is derived from the operator's stable id (PL-1) — never the model's
      // free-text q.set_id. In auto mode the detected session slug disambiguates.
      const sessionSlug = !setIdExplicit && examSession ? slugify(examSession) : ''
      const setId = sessionSlug ? `${params.setId}_${sessionSlug}` : params.setId

      // Question numbers restart per paper/session; keep the id canonical.
      const questionId = buildQuestionId(params.setId, examSession, questionNumber, setIdExplicit)

      const { error: qError } = await supabase.from('extracted_questions').insert({
        id: questionDbId,
        batch_id: params.batchId,
        page_id: params.pageId,
        question_id: questionId,
        set_id: setId,
        exam_track: q.exam_track,
        source_type: q.source_type,
        exam_session: examSession,
        source_page: q.source_page,
        source_question_number: q.source_question_number,
        question_number: q.question_number,
        language: q.language,
        question_text: q.question_text,
        correct_answer: q.correct_answer,
        answer_text: q.answer_text,
        explanation: q.explanation,
        confidence_score: q.confidence_score ?? 0,
        needs_review: q.needs_review ?? false,
        review_reasons: q.review_reasons ?? [],
        possible_source_error: q.possible_source_error ?? false,
        status: 'pending',
        version: 1,
      })

      if (qError) {
        // Skip duplicate question_id
        if (qError.code === '23505') continue
        throw new Error(`Failed to insert question: ${qError.message}`)
      }

      // Store options
      const options = q.options ?? {}
      for (const [key, text] of Object.entries(options)) {
        await supabase.from('question_options').insert({
          question_id: questionDbId,
          option_key: key,
          option_text: String(text),
        }).then(() => {})
      }

      questions.push(q)
    }

    overallConfidence = questions.length
      ? questions.reduce((sum, q) => sum + (q.confidence_score ?? 0), 0) / questions.length
      : 0

    // Update source_page status
    await supabase.from('source_pages').update({
      status: 'done',
      question_count: questions.length,
    }).eq('id', params.pageId)

    // Update batch question counts
    const currentBatch = await supabase
      .from('ingestion_batches')
      .select('total_questions, processed_pages')
      .eq('id', params.batchId)
      .single()

    if (currentBatch.data) {
      await supabase.from('ingestion_batches').update({
        total_questions: currentBatch.data.total_questions + questions.length,
        processed_pages: currentBatch.data.processed_pages + 1,
      }).eq('id', params.batchId)
    }

  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    await supabase.from('source_pages').update({
      status: 'failed',
      error_message: msg,
    }).eq('id', params.pageId)
    throw err
  }

  return { questions, rawResponse, confidence: overallConfidence, examSession: pageExamSession }
}
