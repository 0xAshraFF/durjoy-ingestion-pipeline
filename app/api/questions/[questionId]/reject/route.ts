import { requireAuth } from '@/lib/auth/get-user'
import { createAdminClient } from '@/lib/supabase/admin'
import { NextRequest, NextResponse } from 'next/server'

export async function POST(_req: NextRequest, { params }: { params: Promise<{ questionId: string }> }) {
  const { user, response } = await requireAuth()
  if (response || !user) return response!

  const { questionId } = await params
  const supabase = createAdminClient()

  const { data, error } = await supabase
    .from('extracted_questions')
    .update({ status: 'rejected', reviewed_by: user.id, reviewed_at: new Date().toISOString() })
    .eq('id', questionId)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  await supabase.from('audit_logs').insert({
    user_id: user.id,
    action: 'question.rejected',
    entity_type: 'extracted_questions',
    entity_id: questionId,
  })

  return NextResponse.json({ question: data })
}
