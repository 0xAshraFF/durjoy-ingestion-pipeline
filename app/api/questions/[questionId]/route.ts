import { requireAuth } from '@/lib/auth/get-user'
import { createAdminClient } from '@/lib/supabase/admin'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ questionId: string }> }
) {
  const { response } = await requireAuth()
  if (response) return response

  const { questionId } = await params
  const supabase = createAdminClient()

  const { data, error } = await supabase
    .from('extracted_questions')
    .select('*, question_options(*), question_enrichments(*)')
    .eq('id', questionId)
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 404 })
  return NextResponse.json({ question: data })
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ questionId: string }> }
) {
  const { user, response } = await requireAuth()
  if (response || !user) return response!

  const { questionId } = await params
  const body = await req.json()
  const supabase = createAdminClient()

  const { data: old } = await supabase.from('extracted_questions').select('*').eq('id', questionId).single()

  // PL-4: only the human-correctable factual fields may be edited here. Never let
  // the caller mass-assign identity/lifecycle columns (question_id, batch_id,
  // status, confidence_score, reviewed_by, …) — approval goes through its own route.
  const EDITABLE = [
    'question_text', 'correct_answer', 'answer_text', 'explanation',
    'language', 'source_question_number', 'question_number',
    'exam_session', 'possible_source_error',
  ] as const
  const patch: Record<string, unknown> = {}
  for (const key of EDITABLE) {
    if (Object.prototype.hasOwnProperty.call(body, key)) patch[key] = body[key]
  }

  const { data, error } = await supabase
    .from('extracted_questions')
    .update({ ...patch, version: (old?.version ?? 1) + 1, updated_at: new Date().toISOString() })
    .eq('id', questionId)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  await supabase.from('audit_logs').insert({
    user_id: user.id,
    action: 'question.edited',
    entity_type: 'extracted_questions',
    entity_id: questionId,
    old_value: old,
    new_value: data,
  })

  return NextResponse.json({ question: data })
}
