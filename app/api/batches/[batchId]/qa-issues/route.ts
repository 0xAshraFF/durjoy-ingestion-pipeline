import { requireAuth } from '@/lib/auth/get-user'
import { createAdminClient } from '@/lib/supabase/admin'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(req: NextRequest, { params }: { params: Promise<{ batchId: string }> }) {
  const { response } = await requireAuth()
  if (response) return response

  const { batchId } = await params
  const { searchParams } = new URL(req.url)
  const resolved = searchParams.get('resolved')
  const supabase = createAdminClient()

  let query = supabase
    .from('qa_issues')
    .select('*, extracted_questions(question_id, question_text, question_number)')
    .eq('batch_id', batchId)
    .order('created_at', { ascending: false })

  if (resolved !== null) query = query.eq('resolved', resolved === 'true')

  const { data, error } = await query
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ issues: data })
}
