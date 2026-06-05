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

  const { data, error } = await supabase
    .from('extracted_questions')
    .update({ ...body, version: (old?.version ?? 1) + 1, updated_at: new Date().toISOString() })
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
