import { requireAuth } from '@/lib/auth/get-user'
import { createAdminClient } from '@/lib/supabase/admin'
import { NextRequest, NextResponse } from 'next/server'
import type { Layer2Enrichment } from '@/types'

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ batchId: string }> }
) {
  const { response } = await requireAuth()
  if (response) return response

  const { batchId } = await params
  const supabase = createAdminClient()

  const { data, error } = await supabase
    .from('question_enrichments')
    .select('*, extracted_questions!inner(batch_id, status, question_id)')
    .eq('extracted_questions.batch_id', batchId)
    .eq('extracted_questions.status', 'approved')
    .eq('status', 'approved')

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const layer2: Layer2Enrichment[] = (data ?? []).map(e => ({
    question_id: (e.extracted_questions as { question_id: string }).question_id,
    subject: e.subject ?? '',
    chapter: e.chapter ?? '',
    topic: e.topic ?? '',
    subtopic: e.subtopic ?? '',
    difficulty: (e.difficulty as 'Easy' | 'Medium' | 'Hard') ?? 'Medium',
    concept_id: e.concept_id ?? '',
    concept_name: e.concept_name ?? '',
    question_type: 'MCQ',
    is_calculation: e.is_calculation ?? false,
    is_theory: e.is_theory ?? true,
    has_formula: e.has_formula ?? false,
    has_diagram: e.has_diagram ?? false,
    bloom_level: (e.bloom_level as Layer2Enrichment['bloom_level']) ?? 'Remember',
    tags: e.tags ?? [],
    exam_relevance: (e.exam_relevance as 'Low' | 'Medium' | 'High') ?? 'Medium',
    frequency_score: e.frequency_score ?? 0,
    appeared_years: e.appeared_years ?? [],
    repeat_count: e.repeat_count ?? 0,
    classification_confidence: e.classification_confidence ?? 0,
    version: e.version ?? 1,
  }))

  await supabase.from('exports').insert({
    batch_id: batchId,
    export_type: 'layer2',
    status: 'done',
    question_count: layer2.length,
  })

  return new NextResponse(JSON.stringify(layer2, null, 2), {
    headers: {
      'Content-Type': 'application/json',
      'Content-Disposition': `attachment; filename="layer2_${batchId}.json"`,
    },
  })
}
