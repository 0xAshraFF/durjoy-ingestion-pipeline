import { requireAuth } from '@/lib/auth/get-user'
import { runQAOnBatch } from '@/lib/pipeline/qa-validator'
import { NextRequest, NextResponse } from 'next/server'

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ batchId: string }> }
) {
  const { user, response } = await requireAuth()
  if (response || !user) return response!

  const { batchId } = await params

  try {
    const report = await runQAOnBatch(batchId)
    return NextResponse.json({ success: true, report })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
