'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { ChevronRight, Download, Loader2, CheckCircle } from 'lucide-react'

interface BatchInfo {
  name: string
  approved_questions: number
  total_questions: number
  status: string
}

export default function ExportPage() {
  const params = useParams()
  const batchId = params.batchId as string

  const [batch, setBatch] = useState<BatchInfo | null>(null)
  const [downloading, setDownloading] = useState<string | null>(null)
  const [done, setDone] = useState<string[]>([])

  useEffect(() => {
    fetch(`/api/batches/${batchId}`)
      .then(r => r.json())
      .then(d => setBatch(d.batch))
  }, [batchId])

  async function download(type: 'layer1' | 'layer2') {
    setDownloading(type)
    const res = await fetch(`/api/batches/${batchId}/export/${type}`)
    if (!res.ok) { setDownloading(null); return }

    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${type}_${batchId}.json`
    a.click()
    URL.revokeObjectURL(url)
    setDone(prev => [...prev, type])
    setDownloading(null)
  }

  const exports = [
    {
      type: 'layer1' as const,
      label: 'Layer 1 JSON',
      description: 'Factual extracted MCQ data — question text, options, answers, confidence scores',
      icon: '📄',
    },
    {
      type: 'layer2' as const,
      label: 'Layer 2 JSON',
      description: 'Learning metadata — subject, chapter, topic, difficulty, bloom level, tags',
      icon: '🏷️',
    },
  ]

  return (
    <div className="p-8 max-w-2xl">
      <div className="flex items-center gap-2 text-sm text-gray-500 mb-6">
        <Link href="/batches" className="hover:text-gray-300">Batches</Link>
        <ChevronRight size={14} />
        <Link href={`/batches/${batchId}`} className="hover:text-gray-300">Batch</Link>
        <ChevronRight size={14} />
        <span className="text-gray-300">Export</span>
      </div>

      <h1 className="text-2xl font-semibold text-gray-100 mb-2">Export JSON</h1>
      {batch && (
        <p className="text-sm text-gray-500 mb-8">
          {batch.name} · {batch.approved_questions} approved of {batch.total_questions} questions
        </p>
      )}

      {batch && batch.approved_questions === 0 && (
        <div className="mb-6 p-4 bg-yellow-900/20 border border-yellow-800/50 rounded-xl text-sm text-yellow-400">
          No approved questions yet. Review and approve questions before exporting.
        </div>
      )}

      <div className="space-y-4">
        {exports.map(({ type, label, description, icon }) => (
          <div key={type} className="p-5 bg-gray-900 border border-gray-800 rounded-xl">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <span className="text-2xl">{icon}</span>
                <div>
                  <h2 className="text-gray-100 font-medium">{label}</h2>
                  <p className="text-sm text-gray-500 mt-1">{description}</p>
                </div>
              </div>
              <button
                onClick={() => download(type)}
                disabled={downloading !== null || (batch?.approved_questions ?? 0) === 0}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-medium rounded-md transition-colors flex-shrink-0"
              >
                {downloading === type
                  ? <><Loader2 size={14} className="animate-spin" /> Preparing…</>
                  : done.includes(type)
                  ? <><CheckCircle size={14} /> Downloaded</>
                  : <><Download size={14} /> Download</>
                }
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-8 p-4 bg-gray-900 border border-gray-800 rounded-xl">
        <p className="text-xs text-gray-500 font-medium uppercase tracking-wider mb-3">After Export</p>
        <ul className="space-y-2 text-sm text-gray-400">
          <li>• Layer 1 JSON is the source-of-truth for all question data</li>
          <li>• Layer 2 JSON contains the learning metadata for the student app</li>
          <li>• Both files are versioned — re-export after any edits</li>
          <li>• Import to your production Supabase via the API or CLI</li>
        </ul>
      </div>
    </div>
  )
}
