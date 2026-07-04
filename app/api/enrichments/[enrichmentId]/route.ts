import { requireAuth } from '@/lib/auth/get-user'
import { createAdminClient } from '@/lib/supabase/admin'
import { NextRequest, NextResponse } from 'next/server'

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ enrichmentId: string }> }
) {
  const { user, response } = await requireAuth()
  if (response || !user) return response!

  const { enrichmentId } = await params
  const body = await req.json()
  const supabase = createAdminClient()

  const { data: old } = await supabase
    .from('question_enrichments')
    .select('*')
    .eq('id', enrichmentId)
    .single()

  // PL-4: whitelist editable classification fields — never mass-assign
  // question_id / version / reviewed_by from the client body.
  const EDITABLE = [
    'subject', 'chapter', 'topic', 'subtopic', 'difficulty',
    'concept_id', 'concept_name', 'is_calculation', 'is_theory',
    'has_formula', 'has_diagram', 'bloom_level', 'tags',
    'exam_relevance', 'status',
  ] as const
  const updatePayload: Record<string, unknown> = { updated_at: new Date().toISOString() }
  for (const key of EDITABLE) {
    if (Object.prototype.hasOwnProperty.call(body, key)) updatePayload[key] = body[key]
  }
  if (body.status === 'approved') {
    updatePayload.reviewed_by = user.id
    updatePayload.reviewed_at = new Date().toISOString()
  }

  const { data, error } = await supabase
    .from('question_enrichments')
    .update(updatePayload)
    .eq('id', enrichmentId)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  await supabase.from('audit_logs').insert({
    user_id: user.id,
    action: 'enrichment.updated',
    entity_type: 'question_enrichments',
    entity_id: enrichmentId,
    old_value: old,
    new_value: data,
  })

  return NextResponse.json({ enrichment: data })
}
