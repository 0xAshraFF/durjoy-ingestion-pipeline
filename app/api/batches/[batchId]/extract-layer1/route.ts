import { requireAuth } from '@/lib/auth/get-user'
import { createAdminClient } from '@/lib/supabase/admin'
import { extractLayer1, slugify } from '@/lib/pipeline/layer1-extractor'
import { NextRequest, NextResponse } from 'next/server'
import { normalizeAIModelConfig } from '@/lib/providers'

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ batchId: string }> }
) {
  const { user, response } = await requireAuth()
  if (response || !user) return response!

  const { batchId } = await params
  const body = await req.json().catch(() => ({}))

  // Optional: process specific page IDs, or all pending pages
  const { page_ids } = body as { page_ids?: string[] }

  const supabase = createAdminClient()

  // Get batch info
  const { data: batchData, error: batchError } = await supabase
    .from('ingestion_batches')
    .select('exam_track, mode, ai_model_config, set_id, name')
    .eq('id', batchId)
    .single()

  if (batchError) return NextResponse.json({ error: 'Batch not found' }, { status: 404 })

  // PL-1: build stable set_id/question_id from the operator's set_id (or a slug of
  // the batch name) — NEVER from the batch UUID.
  const explicitSetId = (batchData?.set_id as string | null)?.trim() || null
  const resolvedSetId = explicitSetId || slugify(batchData?.name ?? batchId)

  // Get pending pages
  let query = supabase
    .from('source_pages')
    .select('*')
    .eq('batch_id', batchId)
    .eq('status', 'pending')
    .order('page_number', { ascending: true })

  if (page_ids?.length) {
    query = query.in('id', page_ids)
  }

  const { data: pages, error: pagesError } = await query
  if (pagesError) return NextResponse.json({ error: pagesError.message }, { status: 500 })
  if (!pages?.length) return NextResponse.json({ error: 'No pending pages found' }, { status: 404 })

  const results = []
  let totalExtracted = 0
  let currentExamSession: string | null = null
  const aiModelConfig = normalizeAIModelConfig(batchData?.ai_model_config)

  for (const page of pages) {
    try {
      if (!page.image_path) continue

      // Download page image from storage
      const { data: imageData, error: imgError } = await supabase.storage
        .from(page.storage_bucket ?? 'pages')
        .download(page.image_path)

      if (imgError || !imageData) {
        results.push({ page_id: page.id, status: 'failed', error: 'Could not download image' })
        continue
      }

      const buffer = Buffer.from(await imageData.arrayBuffer())
      const base64 = buffer.toString('base64')

      const result = await extractLayer1({
        batchId,
        pageId: page.id,
        imageBase64: base64,
        imageMimeType: 'image/jpeg',
        examTrack: (batchData?.exam_track as 'medical' | 'engineering' | 'varsity') ?? 'medical',
        setId: resolvedSetId,
        setIdExplicit: Boolean(explicitSetId),
        pageNumber: page.page_number,
        language: 'bn',
        defaultExamSession: currentExamSession,
        modelSelection: aiModelConfig.layer1_extraction,
      })

      if (result.examSession) currentExamSession = result.examSession
      totalExtracted += result.questions.length
      results.push({
        page_id: page.id,
        page_number: page.page_number,
        status: 'done',
        exam_session: result.examSession,
        questions_extracted: result.questions.length,
        avg_confidence: result.confidence,
      })
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      results.push({ page_id: page.id, status: 'failed', error: msg })
    }
  }

  return NextResponse.json({
    success: true,
    pages_processed: results.length,
    total_questions_extracted: totalExtracted,
    results,
  })
}
