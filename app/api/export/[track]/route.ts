import { requireAuth } from '@/lib/auth/get-user'
import { createAdminClient } from '@/lib/supabase/admin'
import { NextRequest, NextResponse } from 'next/server'

/**
 * XR-1 — Export-contract generator. Emits the EXACT `ExportFile` the student app's
 * importer consumes (its `lib/contract/export.ts` + `validate.ts`, mirrored from
 * docs/EXPORT_CONTRACT.md). This is the one bridge between the two repos:
 *
 *   GET /api/export/medical   → medical_vN.json
 *
 * Shape (student contract):
 *   { track, version, generated_at, papers[], questions[] }
 * where each question carries paper_id, options (map), the nullable Layer-2 fields,
 * `appeared_years` as STRINGS, `is_active`, and `version`.
 *
 * Grouping: the pipeline has no `papers` table — a "paper" is a `set_id` (one exam
 * set). Papers are synthesized from the distinct set_ids of the exported questions.
 * Only `status='approved'` questions are exported (same gate as the layer1/2 routes).
 * Layer-2 fields come from question_enrichments when present, else null.
 */

// Local mirror of the student ExportFile contract (kept dependency-free on purpose).
interface ExportPaper {
  paper_id: string
  title: string
  year: string | null
}
interface ExportQuestion {
  question_id: string
  paper_id: string
  source_question_number: number | null
  language: 'bn' | 'en'
  question_text: string
  options: Record<string, string>
  correct_answer: string
  answer_text: string | null
  explanation: string | null
  trick_method: string | null
  concept_recap: string | null
  subject: string | null
  chapter: string | null
  topic: string | null
  subtopic: string | null
  difficulty: 'Easy' | 'Medium' | 'Hard' | null
  bloom_level: string | null
  tags: string[]
  repeat_count: number
  appeared_years: string[]
  exam_relevance: string | null
  is_active: boolean
  version: number
}
interface ExportFile {
  track: 'medical' | 'engineering'
  version: number
  generated_at: string
  papers: ExportPaper[]
  questions: ExportQuestion[]
}

/** Best-effort year like "2023-24" parsed from a set_id/session (e.g. med_2023_24_...). */
function parseYear(...sources: (string | null | undefined)[]): string | null {
  for (const s of sources) {
    if (!s) continue
    const m = s.match(/(\d{4})[_\-/]?(\d{2,4})?/)
    if (m) return m[2] ? `${m[1]}-${m[2]}` : m[1]
  }
  return null
}

/** Humanize a set_id into a readable paper title as a fallback. */
function humanizeSetId(setId: string): string {
  return setId.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()).trim()
}

type OptionRow = { option_key: string; option_text: string | null }
type EnrichmentRow = {
  subject: string | null
  chapter: string | null
  topic: string | null
  subtopic: string | null
  difficulty: 'Easy' | 'Medium' | 'Hard' | null
  bloom_level: string | null
  tags: string[] | null
  repeat_count: number | null
  appeared_years: (string | number)[] | null
  exam_relevance: string | null
}
// Shape of the joined select below (supabase-js can't infer aliased/nested embeds).
type QuestionRow = {
  question_id: string
  set_id: string | null
  exam_session: string | null
  source_question_number: number | null
  language: string | null
  question_text: string | null
  options: OptionRow[] | null
  correct_answer: string | null
  answer_text: string | null
  explanation: string | null
  version: number | null
  question_enrichments: EnrichmentRow | EnrichmentRow[] | null
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ track: string }> }) {
  const { response } = await requireAuth()
  if (response) return response

  const { track } = await params
  if (track !== 'medical' && track !== 'engineering') {
    return NextResponse.json(
      { error: "track must be 'medical' or 'engineering' (student contract)" },
      { status: 400 },
    )
  }

  const supabase = createAdminClient()
  const { data: rows, error } = await supabase
    .from('extracted_questions')
    .select(
      'question_id, set_id, exam_session, source_question_number, language, question_text, ' +
        'options:question_options(option_key, option_text), correct_answer, answer_text, ' +
        'explanation, version, question_enrichments(subject, chapter, topic, subtopic, ' +
        'difficulty, bloom_level, tags, repeat_count, appeared_years, exam_relevance)',
    )
    .eq('exam_track', track)
    .eq('status', 'approved')
    .order('set_id', { ascending: true })
    .order('source_question_number', { ascending: true, nullsFirst: false })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const papers = new Map<string, ExportPaper>()
  const questions: ExportQuestion[] = []

  for (const r of (rows ?? []) as unknown as QuestionRow[]) {
    // A paper == a set. Skip rows without a stable set_id (can't be grouped/imported).
    const paperId = (r.set_id as string | null)?.trim()
    if (!paperId) continue

    if (!papers.has(paperId)) {
      const session = r.exam_session as string | null
      papers.set(paperId, {
        paper_id: paperId,
        title: session?.trim() || humanizeSetId(paperId),
        year: parseYear(session, paperId),
      })
    }

    const options: Record<string, string> = {}
    for (const o of r.options ?? []) options[o.option_key] = o.option_text ?? ''

    const enrichmentRel = r.question_enrichments
    const e = Array.isArray(enrichmentRel) ? (enrichmentRel[0] ?? null) : enrichmentRel

    questions.push({
      question_id: r.question_id as string,
      paper_id: paperId,
      source_question_number: (r.source_question_number as number | null) ?? null,
      language: (r.language as 'bn' | 'en') ?? 'bn',
      question_text: (r.question_text as string | null) ?? '',
      options,
      correct_answer: (r.correct_answer as string | null) ?? '',
      answer_text: (r.answer_text as string | null) ?? null,
      explanation: (r.explanation as string | null) ?? null,
      // Layer-2 fields the pipeline does not (yet) produce — null per contract.
      trick_method: null,
      concept_recap: null,
      subject: e?.subject ?? null,
      chapter: e?.chapter ?? null,
      topic: e?.topic ?? null,
      subtopic: e?.subtopic ?? null,
      difficulty: e?.difficulty ?? null,
      bloom_level: e?.bloom_level ?? null,
      tags: e?.tags ?? [],
      repeat_count: e?.repeat_count ?? 0,
      // Contract requires strings (student app uses string[]); pipeline stores numbers.
      appeared_years: (e?.appeared_years ?? []).map((y) => String(y)),
      exam_relevance: e?.exam_relevance ?? null,
      is_active: true, // approved + exported = active; the app hides via is_active later
      version: (r.version as number | null) ?? 1,
    })
  }

  const payload: ExportFile = {
    track,
    version: 1,
    generated_at: new Date().toISOString(),
    papers: [...papers.values()],
    questions,
  }

  await supabase.from('exports').insert({
    export_type: 'full',
    status: 'done',
    question_count: questions.length,
  })

  return new NextResponse(JSON.stringify(payload, null, 2), {
    headers: {
      'Content-Type': 'application/json',
      'Content-Disposition': `attachment; filename="${track}_v${payload.version}.json"`,
    },
  })
}
