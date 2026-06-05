import { createAdminClient } from '@/lib/supabase/admin'

const BUCKET_UPLOADS = process.env.SUPABASE_STORAGE_BUCKET_UPLOADS ?? 'uploads'
const BUCKET_PAGES = process.env.SUPABASE_STORAGE_BUCKET_PAGES ?? 'pages'
const BUCKET_EXPORTS = process.env.SUPABASE_STORAGE_BUCKET_EXPORTS ?? 'exports'

export async function ensureBucketsExist() {
  const supabase = createAdminClient()
  const buckets = [BUCKET_UPLOADS, BUCKET_PAGES, BUCKET_EXPORTS]

  for (const bucket of buckets) {
    const { data: existing } = await supabase.storage.getBucket(bucket)
    if (!existing) {
      await supabase.storage.createBucket(bucket, { public: false })
    }
  }
}

export async function uploadFile(params: {
  bucket?: string
  path: string
  file: Buffer | Uint8Array
  contentType: string
}): Promise<string> {
  const supabase = createAdminClient()
  const bucket = params.bucket ?? BUCKET_UPLOADS
  const { error } = await supabase.storage.from(bucket).upload(params.path, params.file, {
    contentType: params.contentType,
    upsert: false,
  })
  if (error) throw new Error(`Storage upload failed: ${error.message}`)
  return params.path
}

export async function getSignedUrl(bucket: string, path: string, expiresIn = 3600): Promise<string> {
  const supabase = createAdminClient()
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, expiresIn)
  if (error || !data) throw new Error(`Failed to get signed URL: ${error?.message}`)
  return data.signedUrl
}

export async function deleteFile(bucket: string, path: string): Promise<void> {
  const supabase = createAdminClient()
  await supabase.storage.from(bucket).remove([path])
}
