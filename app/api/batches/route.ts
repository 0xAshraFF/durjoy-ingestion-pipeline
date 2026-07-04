import { createAdminClient } from '@/lib/supabase/admin'
import { requireAuth } from '@/lib/auth/get-user'
import { NextRequest, NextResponse } from 'next/server'
import type { CreateBatchRequest } from '@/types'
import { normalizeAIModelConfig } from '@/lib/providers'

export async function GET() {
  const { response } = await requireAuth()
  if (response) return response

  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('ingestion_batches')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ batches: data })
}

export async function POST(request: NextRequest) {
  const { user, response } = await requireAuth()
  if (response || !user) return response!

  const body: CreateBatchRequest = await request.json()

  if (!body.name || !body.exam_track || !body.mode) {
    return NextResponse.json({ error: 'name, exam_track, and mode are required' }, { status: 400 })
  }

  const supabase = createAdminClient()
  const aiModelConfig = normalizeAIModelConfig(body.ai_model_config)
  const setId = body.set_id?.trim() || null
  const { data, error } = await supabase
    .from('ingestion_batches')
    .insert({
      name: body.name,
      set_id: setId,
      exam_track: body.exam_track,
      mode: body.mode,
      ai_model_config: aiModelConfig,
      created_by: user.id,
    })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  await supabase.from('audit_logs').insert({
    user_id: user.id,
    action: 'batch.created',
    entity_type: 'ingestion_batches',
    entity_id: data.id,
    new_value: { name: body.name, set_id: setId, exam_track: body.exam_track, mode: body.mode, ai_model_config: aiModelConfig },
  })

  return NextResponse.json({ batch: data }, { status: 201 })
}
