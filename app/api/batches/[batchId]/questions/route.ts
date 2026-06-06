import { requireAuth } from '@/lib/auth/get-user'
import { createAdminClient } from '@/lib/supabase/admin'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ batchId: string }> }
) {
  const { response } = await requireAuth()
  if (response) return response

  const { batchId } = await params
  const { searchParams } = new URL(req.url)
  const page = parseInt(searchParams.get('page') ?? '1')
  const pageSize = parseInt(searchParams.get('pageSize') ?? '50')
  const status = searchParams.get('status')
  const needsReview = searchParams.get('needs_review')
  const grouped = searchParams.get('grouped') === 'true'

  const supabase = createAdminClient()
  const from = (page - 1) * pageSize
  const to = from + pageSize - 1

  let query = supabase
    .from('extracted_questions')
    .select('*, question_options(*)', { count: 'exact' })
    .eq('batch_id', batchId)
    .order('exam_session', { ascending: true, nullsFirst: false })
    .order('question_number', { ascending: true })

  if (!grouped) {
    query = query.range(from, to)
  }

  if (status) query = query.eq('status', status)
  if (needsReview === 'true') query = query.eq('needs_review', true)

  const { data, count, error } = await query
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ questions: data, total: count, page, pageSize })
}
