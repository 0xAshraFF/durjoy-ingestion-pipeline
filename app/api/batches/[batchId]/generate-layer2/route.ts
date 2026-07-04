import { requireAuth } from '@/lib/auth/get-user'
import { createAdminClient } from '@/lib/supabase/admin'
import { classifyLayer2 } from '@/lib/pipeline/layer2-classifier'
import { NextRequest, NextResponse } from 'next/server'
import { normalizeAIModelConfig } from '@/lib/providers'

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ batchId: string }> }
) {
  const { user, response } = await requireAuth()
  if (response || !user) return response!

  const { batchId } = await params
  const supabase = createAdminClient()

  const { data: batchData } = await supabase
    .from('ingestion_batches')
    .select('exam_track, ai_model_config')
    .eq('id', batchId)
    .single()
  const aiModelConfig = normalizeAIModelConfig(batchData?.ai_model_config)

  // Get approved questions without enrichment
  const { data: questions, error } = await supabase
    .from('extracted_questions')
    .select('*, question_options(*)')
    .eq('batch_id', batchId)
    .in('status', ['approved', 'pending'])
    .order('question_number', { ascending: true })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!questions?.length) return NextResponse.json({ error: 'No questions ready for Layer 2' }, { status: 404 })

  // PL-2: skip questions that already have an enrichment. The previous
  // `.is('question_enrichments', null)` filtered a relationship as if it were a
  // column (invalid) — fetch the enriched ids and exclude them in code instead.
  const { data: enrichedRows, error: enrichedError } = await supabase
    .from('question_enrichments')
    .select('question_id, extracted_questions!inner(batch_id)')
    .eq('extracted_questions.batch_id', batchId)
  if (enrichedError) return NextResponse.json({ error: enrichedError.message }, { status: 500 })
  const enrichedIds = new Set((enrichedRows ?? []).map(r => r.question_id))

  const pending = questions.filter(q => !enrichedIds.has(q.id))
  if (!pending.length) return NextResponse.json({ error: 'No questions ready for Layer 2' }, { status: 404 })

  const results = []
  let success = 0, failed = 0

  for (const q of pending) {
    const opts: Record<string, string> = {}
    for (const opt of (q.question_options ?? [])) {
      opts[opt.option_key] = opt.option_text ?? ''
    }

    const enrichment = await classifyLayer2({
      batchId,
      questionDbId: q.id,
      questionId: q.question_id,
      questionText: q.question_text ?? '',
      options: opts,
      correctAnswer: q.correct_answer ?? '',
      answerText: q.answer_text ?? '',
      explanation: q.explanation ?? '',
      examTrack: batchData?.exam_track ?? 'medical',
      modelSelection: aiModelConfig.layer2_classification,
    })

    if (enrichment) {
      success++
      results.push({ question_id: q.question_id, status: 'classified', subject: enrichment.subject })
    } else {
      failed++
      results.push({ question_id: q.question_id, status: 'failed' })
    }
  }

  await supabase.from('ingestion_batches').update({ status: 'done' }).eq('id', batchId)

  return NextResponse.json({ success: true, classified: success, failed, results })
}
