import { requireAuth } from '@/lib/auth/get-user'
import { createAdminClient } from '@/lib/supabase/admin'
import { NextRequest, NextResponse } from 'next/server'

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
    .select('*, extracted_questions!inner(batch_id, question_number, question_text, question_id)')
    .eq('extracted_questions.batch_id', batchId)
    .order('created_at', { ascending: true })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Reshape so extracted_questions is a flat nested object
  const enrichments = (data ?? []).map(e => ({
    ...e,
    extracted_questions: Array.isArray(e.extracted_questions)
      ? e.extracted_questions[0] ?? null
      : e.extracted_questions,
  }))

  return NextResponse.json({ enrichments })
}
