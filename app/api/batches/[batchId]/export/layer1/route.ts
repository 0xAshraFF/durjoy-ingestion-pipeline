import { requireAuth } from '@/lib/auth/get-user'
import { createAdminClient } from '@/lib/supabase/admin'
import { NextRequest, NextResponse } from 'next/server'
import type { Layer1Question } from '@/types'

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ batchId: string }> }
) {
  const { response } = await requireAuth()
  if (response) return response

  const { batchId } = await params
  const supabase = createAdminClient()

  const { data: questions, error } = await supabase
    .from('extracted_questions')
    .select('*, question_options(*)')
    .eq('batch_id', batchId)
    .eq('status', 'approved')
    .order('question_number', { ascending: true })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const layer1: Layer1Question[] = (questions ?? []).map(q => {
    const opts: Record<string, string> = { A: '', B: '', C: '', D: '' }
    for (const opt of (q.question_options ?? [])) {
      opts[opt.option_key] = opt.option_text ?? ''
    }
    return {
      question_id: q.question_id,
      set_id: q.set_id ?? '',
      exam_track: (q.exam_track as 'medical' | 'engineering' | 'varsity') ?? 'medical',
      source_type: 'pdf',
      source_page: q.source_page ?? 0,
      source_question_number: q.source_question_number ?? 0,
      question_number: q.question_number ?? 0,
      language: (q.language as 'bn' | 'en') ?? 'bn',
      question_text: q.question_text ?? '',
      options: { A: opts.A, B: opts.B, C: opts.C, D: opts.D },
      correct_answer: q.correct_answer ?? '',
      answer_text: q.answer_text ?? '',
      explanation: q.explanation ?? '',
      confidence_score: q.confidence_score ?? 0,
      needs_review: q.needs_review ?? false,
      review_reasons: q.review_reasons ?? [],
      possible_source_error: q.possible_source_error ?? false,
      version: q.version ?? 1,
    }
  })

  // Log export
  await supabase.from('exports').insert({
    batch_id: batchId,
    export_type: 'layer1',
    status: 'done',
    question_count: layer1.length,
  })

  return new NextResponse(JSON.stringify(layer1, null, 2), {
    headers: {
      'Content-Type': 'application/json',
      'Content-Disposition': `attachment; filename="layer1_${batchId}.json"`,
    },
  })
}
