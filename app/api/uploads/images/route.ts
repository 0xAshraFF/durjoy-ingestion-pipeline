import { createAdminClient } from '@/lib/supabase/admin'
import { requireAuth } from '@/lib/auth/get-user'
import { uploadFile } from '@/lib/storage'
import { NextRequest, NextResponse } from 'next/server'
import { v4 as uuidv4 } from 'uuid'

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/tiff']

export async function POST(request: NextRequest) {
  const { user, response } = await requireAuth()
  if (response || !user) return response!

  const formData = await request.formData()
  const files = formData.getAll('files') as File[]
  const batchId = formData.get('batch_id') as string | null

  if (!files.length || !batchId) {
    return NextResponse.json({ error: 'files and batch_id are required' }, { status: 400 })
  }

  const invalid = files.find(f => !ALLOWED_IMAGE_TYPES.includes(f.type))
  if (invalid) {
    return NextResponse.json({ error: `Invalid file type: ${invalid.type}` }, { status: 400 })
  }

  const supabase = createAdminClient()
  const uploaded = []

  for (const file of files) {
    const fileId = uuidv4()
    const ext = file.type.split('/')[1].replace('jpeg', 'jpg')
    const filename = `${fileId}.${ext}`
    const storagePath = `${batchId}/${filename}`
    const buffer = Buffer.from(await file.arrayBuffer())

    await uploadFile({ path: storagePath, file: buffer, contentType: file.type })

    const { data, error } = await supabase
      .from('uploaded_files')
      .insert({
        id: fileId,
        batch_id: batchId,
        filename,
        original_filename: file.name,
        file_type: 'image',
        file_size: file.size,
        storage_path: storagePath,
        storage_bucket: process.env.SUPABASE_STORAGE_BUCKET_UPLOADS ?? 'uploads',
        mime_type: file.type,
      })
      .select()
      .single()

    if (!error) uploaded.push(data)
  }

  await supabase.from('audit_logs').insert({
    user_id: user.id,
    action: 'images.uploaded',
    entity_type: 'uploaded_files',
    new_value: { batch_id: batchId, count: uploaded.length },
  })

  return NextResponse.json({ files: uploaded, count: uploaded.length }, { status: 201 })
}
