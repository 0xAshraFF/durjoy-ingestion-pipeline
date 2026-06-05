import { exec } from 'child_process'
import { promisify } from 'util'
import { readdir, readFile, rm, mkdir, writeFile } from 'fs/promises'
import { join } from 'path'
import { tmpdir } from 'os'
import { v4 as uuidv4 } from 'uuid'
import { createAdminClient } from '@/lib/supabase/admin'
import { uploadFile } from '@/lib/storage'

const execAsync = promisify(exec)

const BUCKET_PAGES = process.env.SUPABASE_STORAGE_BUCKET_PAGES ?? 'pages'

export interface SplitResult {
  pageNumber: number
  storagePath: string
  pageId: string
}

// ─── Tool detection ────────────────────────────────────────────────────────────

async function hasCommand(cmd: string): Promise<boolean> {
  try {
    await execAsync(`which ${cmd}`)
    return true
  } catch {
    return false
  }
}

// ─── pdfjs-dist + canvas renderer (Node.js fallback) ─────────────────────────

async function renderPdfWithPdfjs(
  pdfPath: string,
  workDir: string,
  startPage: number,
  endPage: number,
): Promise<string[]> {
  // Dynamic import of ESM-only pdfjs-dist legacy build
  const pdfjsLib = await import(
    /* webpackIgnore: true */ 'pdfjs-dist/legacy/build/pdf.mjs'
  )
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createCanvas } = require('canvas') as typeof import('canvas')

  const data = new Uint8Array(await readFile(pdfPath))
  const loadingTask = pdfjsLib.getDocument({ data, disableFontFace: true })
  const pdfDoc = await loadingTask.promise

  const totalPages = pdfDoc.numPages
  const last = Math.min(endPage, totalPages)

  const imageFiles: string[] = []

  for (let pageNum = startPage; pageNum <= last; pageNum++) {
    const page = await pdfDoc.getPage(pageNum)

    // 150 DPI: PDF unit = 1/72 inch → scale = 150/72
    const scale = 150 / 72
    const viewport = page.getViewport({ scale })

    const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height))
    // Pass canvas as null and supply canvasContext separately (pdfjs-dist >= 4.x API)
    const ctx = canvas.getContext('2d') as unknown as CanvasRenderingContext2D

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await page.render({ canvasContext: ctx, viewport } as any).promise

    const outPath = join(workDir, `page-${String(pageNum).padStart(4, '0')}.jpg`)
    const jpegBuffer = (canvas as unknown as { toBuffer: (mime: string, opts: { quality: number }) => Buffer }).toBuffer(
      'image/jpeg',
      { quality: 85 },
    )
    await writeFile(outPath, jpegBuffer)
    imageFiles.push(outPath)
  }

  return imageFiles
}

// ─── Main splitter ────────────────────────────────────────────────────────────

export async function splitPdfToImages(params: {
  batchId: string
  fileId: string
  pdfBuffer: Buffer
  startPage?: number
  endPage?: number
}): Promise<SplitResult[]> {
  const { batchId, fileId, pdfBuffer, startPage = 1, endPage = 9999 } = params

  const workDir = join(tmpdir(), `durjoy-${uuidv4()}`)
  await mkdir(workDir, { recursive: true })

  try {
    const pdfPath = join(workDir, 'input.pdf')
    await writeFile(pdfPath, pdfBuffer)

    let imageFiles: string[] = []
    const outputPrefix = join(workDir, 'page')

    // Try pdftoppm first
    if (await hasCommand('pdftoppm')) {
      const pageRange =
        endPage < 9999 ? `-f ${startPage} -l ${endPage}` : startPage > 1 ? `-f ${startPage}` : ''
      await execAsync(
        `pdftoppm -r 150 -jpeg ${pageRange} "${pdfPath}" "${outputPrefix}"`,
      )
      const files = await readdir(workDir)
      imageFiles = files
        .filter((f) => f.startsWith('page') && f.endsWith('.jpg'))
        .sort()
        .map((f) => join(workDir, f))
    }

    // Try ImageMagick convert
    if (!imageFiles.length && (await hasCommand('convert'))) {
      await execAsync(
        `convert -density 150 "${pdfPath}" -quality 85 "${outputPrefix}-%04d.jpg"`,
      )
      const files = await readdir(workDir)
      imageFiles = files
        .filter((f) => f.startsWith('page-') && f.endsWith('.jpg'))
        .sort()
        .map((f) => join(workDir, f))
    }

    // Fallback: pdfjs-dist + canvas (pure Node.js)
    if (!imageFiles.length) {
      imageFiles = await renderPdfWithPdfjs(pdfPath, workDir, startPage, endPage)
    }

    if (!imageFiles.length) {
      throw new Error(
        'PDF split produced no images (tried pdftoppm, ImageMagick, and pdfjs-dist)',
      )
    }

    const supabase = createAdminClient()
    const results: SplitResult[] = []

    for (let i = 0; i < imageFiles.length; i++) {
      const pageNumber = startPage + i
      const imageBuffer = await readFile(imageFiles[i])
      const pageId = uuidv4()
      const storagePath = `${batchId}/${fileId}/page-${String(pageNumber).padStart(4, '0')}.jpg`

      await uploadFile({
        bucket: BUCKET_PAGES,
        path: storagePath,
        file: imageBuffer,
        contentType: 'image/jpeg',
      })

      const { error } = await supabase.from('source_pages').insert({
        id: pageId,
        batch_id: batchId,
        file_id: fileId,
        page_number: pageNumber,
        image_path: storagePath,
        storage_bucket: BUCKET_PAGES,
        status: 'pending',
      })

      if (error) throw new Error(`Failed to insert source_page: ${error.message}`)

      results.push({ pageNumber, storagePath, pageId })
    }

    // Update uploaded_file page_count and status
    await supabase
      .from('uploaded_files')
      .update({ page_count: imageFiles.length, status: 'done' })
      .eq('id', fileId)

    // Update batch total_pages — try RPC first, fall back to direct update
    const { error: rpcError } = await supabase.rpc('increment_batch_pages', {
      p_batch_id: batchId,
      p_count: imageFiles.length,
    })

    if (rpcError) {
      const { data: batchData } = await supabase
        .from('ingestion_batches')
        .select('total_pages')
        .eq('id', batchId)
        .single()

      await supabase
        .from('ingestion_batches')
        .update({ total_pages: (batchData?.total_pages ?? 0) + imageFiles.length })
        .eq('id', batchId)
    }

    return results
  } finally {
    await rm(workDir, { recursive: true, force: true })
  }
}

// ─── Page count helper ────────────────────────────────────────────────────────

export async function getPdfPageCount(pdfBuffer: Buffer): Promise<number> {
  const workDir = join(tmpdir(), `durjoy-count-${uuidv4()}`)
  await mkdir(workDir, { recursive: true })

  try {
    const pdfPath = join(workDir, 'input.pdf')
    await writeFile(pdfPath, pdfBuffer)

    // Try pdfinfo (poppler-utils)
    if (await hasCommand('pdfinfo')) {
      try {
        const { stdout } = await execAsync(`pdfinfo "${pdfPath}"`)
        const match = stdout.match(/Pages:\s+(\d+)/)
        if (match) return parseInt(match[1], 10)
      } catch {
        // fall through
      }
    }

    // Fallback: pdfjs-dist
    const pdfjsLib = await import(
      /* webpackIgnore: true */ 'pdfjs-dist/legacy/build/pdf.mjs'
    )
    const data = new Uint8Array(pdfBuffer)
    const loadingTask = pdfjsLib.getDocument({ data, disableFontFace: true })
    const pdfDoc = await loadingTask.promise
    return pdfDoc.numPages
  } catch {
    return 0
  } finally {
    await rm(workDir, { recursive: true, force: true })
  }
}
