import { requireAuth } from '@/lib/auth/get-user'
import { createAdminClient } from '@/lib/supabase/admin'
import { NextResponse } from 'next/server'

export async function GET() {
  const { response } = await requireAuth()
  if (response) return response

  const supabase = createAdminClient()

  const { data, error } = await supabase
    .from('ai_provider_runs')
    .select('id, provider, model, task, input_tokens, output_tokens, estimated_cost, latency_ms, status, created_at, batch_id')
    .order('created_at', { ascending: false })
    .limit(1000)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Aggregate stats
  const totals = (data ?? []).reduce((acc, run) => {
    const key = `${run.provider}/${run.model}`
    if (!acc[key]) acc[key] = { provider: run.provider, model: run.model, runs: 0, input_tokens: 0, output_tokens: 0, total_cost: 0, avg_latency_ms: 0 }
    acc[key].runs++
    acc[key].input_tokens += run.input_tokens ?? 0
    acc[key].output_tokens += run.output_tokens ?? 0
    acc[key].total_cost += parseFloat(String(run.estimated_cost ?? 0))
    acc[key].avg_latency_ms = Math.round((acc[key].avg_latency_ms * (acc[key].runs - 1) + (run.latency_ms ?? 0)) / acc[key].runs)
    return acc
  }, {} as Record<string, { provider: string; model: string; runs: number; input_tokens: number; output_tokens: number; total_cost: number; avg_latency_ms: number }>)

  return NextResponse.json({
    runs: data,
    summary: Object.values(totals),
    grand_total_cost: Object.values(totals).reduce((sum, t) => sum + t.total_cost, 0),
  })
}
