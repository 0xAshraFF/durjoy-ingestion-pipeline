import { requireAuth } from '@/lib/auth/get-user'
import { createAdminClient } from '@/lib/supabase/admin'
import { NextRequest, NextResponse } from 'next/server'

export async function POST(req: NextRequest, { params }: { params: Promise<{ issueId: string }> }) {
  const { user, response } = await requireAuth()
  if (response || !user) return response!

  const { issueId } = await params
  const body = await req.json().catch(() => ({}))
  const supabase = createAdminClient()

  const { data, error } = await supabase
    .from('qa_issues')
    .update({
      resolved: true,
      resolved_by: user.id,
      resolved_at: new Date().toISOString(),
      resolution_note: body.note ?? null,
    })
    .eq('id', issueId)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ issue: data })
}
