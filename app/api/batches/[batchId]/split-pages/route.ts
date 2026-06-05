import { requireAuth } from '@/lib/auth/get-user'
import { createAdminClient } from '@/lib/supabase/admin'
import { splitPdfToImages } from '@/lib/pipeline/pdf-splitter'
import { NextRequest, NextResponse } from 'next/server'

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ batchId: string }> },
) {
  const { user, response } = await requireAuth()
  if (response || !user) return response!

  const { batchId } = await params
  const supabase = createAdminClient()

  // Validate batch exists and belongs to this admin
  const { data: batch, error: batchError } = await supabase
    .from('ingestion_batches')
    .select('id, status')
    .eq('id', batchId)
    .single()

  if (batchError || !batch) {
    return NextResponse.json({ error: 'Batch not found' }, { status: 404 })
  }

  // Get all uploaded PDFs for this batch that haven't been processed yet
  const { data: files, error: filesError } = await supabase
    .from('uploaded_files')
    .select('*')
    .eq('batch_id', batchId)
    .eq('file_type', 'pdf')
    .eq('status', 'uploaded')

  if (filesError) {
    return NextResponse.json({ error: filesError.message }, { status: 500 })
  }

  if (!files?.length) {
    return NextResponse.json(
      { error: 'No unprocessed PDF files found for this batch' },
      { status: 404 },
    )
  }

  // Mark batch as splitting
  await supabase
    .from('ingestion_batches')
    .update({ status: 'splitting' })
    .eq('id', batchId)

  const allPages: Array<{ pageNumber: number; storagePath: string; pageId: string }> = []
  const errors: Array<{ fileId: string; filename: string; error: string }> = []

  for (const file of files) {
    try {
      // Mark file as processing
      await supabase
        .from('uploaded_files')
        .update({ status: 'processing' })
        .eq('id', file.id)

      // Download PDF from Supabase Storage
      const { data: fileData, error: dlError } = await supabase.storage
        .from(file.storage_bucket)
        .download(file.storage_path)

      if (dlError || !fileData) {
        throw new Error(dlError?.message ?? 'Failed to download file from storage')
      }

      const buffer = Buffer.from(await fileData.arrayBuffer())

      const pages = await splitPdfToImages({
        batchId,
        fileId: file.id,
        pdfBuffer: buffer,
      })

      allPages.push(...pages)
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      errors.push({ fileId: file.id, filename: file.original_filename, error: msg })

      await supabase
        .from('uploaded_files')
        .update({ status: 'failed' })
        .eq('id', file.id)

      await supabase.from('audit_logs').insert({
        user_id: user.id,
        action: 'batch.split_failed',
        entity_type: 'uploaded_files',
        entity_id: file.id,
        new_value: { error: msg },
      })
    }
  }

  // Advance batch status to extracting if any pages were created
  const nextStatus = allPages.length > 0 ? 'extracting' : 'failed'
  await supabase
    .from('ingestion_batches')
    .update({ status: nextStatus })
    .eq('id', batchId)

  await supabase.from('audit_logs').insert({
    user_id: user.id,
    action: 'batch.split_completed',
    entity_type: 'ingestion_batches',
    entity_id: batchId,
    new_value: {
      pages_created: allPages.length,
      files_processed: files.length - errors.length,
      files_failed: errors.length,
    },
  })

  return NextResponse.json({
    success: true,
    pages_created: allPages.length,
    files_processed: files.length - errors.length,
    files_failed: errors.length,
    pages: allPages,
    ...(errors.length > 0 && { errors }),
  })
}
