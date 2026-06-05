import { createAdminClient } from '@/lib/supabase/admin'
import { requireAuth } from '@/lib/auth/get-user'
import { uploadFile } from '@/lib/storage'
import { NextRequest, NextResponse } from 'next/server'
import { v4 as uuidv4 } from 'uuid'

export const maxDuration = 60

export async function POST(request: NextRequest) {
  const { user, response } = await requireAuth()
  if (response || !user) return response!

  const formData = await request.formData()
  const file = formData.get('file') as File | null
  const batchId = formData.get('batch_id') as string | null

  if (!file || !batchId) {
    return NextResponse.json({ error: 'file and batch_id are required' }, { status: 400 })
  }

  if (file.type !== 'application/pdf') {
    return NextResponse.json({ error: 'Only PDF files are allowed' }, { status: 400 })
  }

  const maxSize = 100 * 1024 * 1024 // 100MB
  if (file.size > maxSize) {
    return NextResponse.json({ error: 'File too large (max 100MB)' }, { status: 400 })
  }

  const fileId = uuidv4()
  const filename = `${fileId}.pdf`
  const storagePath = `${batchId}/${filename}`

  const buffer = Buffer.from(await file.arrayBuffer())

  try {
    await uploadFile({ path: storagePath, file: buffer, contentType: 'application/pdf' })
  } catch (storageErr) {
    const msg = storageErr instanceof Error ? storageErr.message : String(storageErr)
    console.error('[upload] storage error:', msg)
    return NextResponse.json({ error: `Storage failed: ${msg}` }, { status: 500 })
  }

  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('uploaded_files')
    .insert({
      id: fileId,
      batch_id: batchId,
      filename,
      original_filename: file.name,
      file_type: 'pdf',
      file_size: file.size,
      storage_path: storagePath,
      storage_bucket: process.env.SUPABASE_STORAGE_BUCKET_UPLOADS ?? 'uploads',
      mime_type: file.type,
    })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  await supabase.from('audit_logs').insert({
    user_id: user.id,
    action: 'file.uploaded',
    entity_type: 'uploaded_files',
    entity_id: fileId,
    new_value: { original_filename: file.name, batch_id: batchId },
  })

  return NextResponse.json({ file: data }, { status: 201 })
}
