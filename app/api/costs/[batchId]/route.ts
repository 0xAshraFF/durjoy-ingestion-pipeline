import { requireAuth } from '@/lib/auth/get-user'
import { createAdminClient } from '@/lib/supabase/admin'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(_req: NextRequest, { params }: { params: Promise<{ batchId: string }> }) {
  const { response } = await requireAuth()
  if (response) return response

  const { batchId } = await params
  const supabase = createAdminClient()

  const { data, error } = await supabase
    .from('ai_provider_runs')
    .select('*')
    .eq('batch_id', batchId)
    .order('created_at', { ascending: true })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const totalCost = (data ?? []).reduce((sum, r) => sum + parseFloat(String(r.estimated_cost ?? 0)), 0)

  return NextResponse.json({ runs: data, total_cost: totalCost, run_count: data?.length ?? 0 })
}
