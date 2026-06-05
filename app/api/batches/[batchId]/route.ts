import { createAdminClient } from '@/lib/supabase/admin'
import { requireAuth } from '@/lib/auth/get-user'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(_req: NextRequest, { params }: { params: Promise<{ batchId: string }> }) {
  const { response } = await requireAuth()
  if (response) return response

  const { batchId } = await params
  const supabase = createAdminClient()

  const { data, error } = await supabase
    .from('ingestion_batches')
    .select('*, uploaded_files(*)')
    .eq('id', batchId)
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 404 })
  return NextResponse.json({ batch: data })
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ batchId: string }> }) {
  const { user, response } = await requireAuth()
  if (response || !user) return response!

  const { batchId } = await params
  const supabase = createAdminClient()

  const { error } = await supabase.from('ingestion_batches').delete().eq('id', batchId)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  await supabase.from('audit_logs').insert({
    user_id: user.id,
    action: 'batch.deleted',
    entity_type: 'ingestion_batches',
    entity_id: batchId,
  })

  return NextResponse.json({ success: true })
}
