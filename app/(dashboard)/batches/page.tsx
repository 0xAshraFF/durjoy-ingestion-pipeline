'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Plus, RefreshCw, FileText, CheckCircle, AlertCircle, Clock, XCircle } from 'lucide-react'
import type { IngestionBatch } from '@/types'

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
  pending:    { label: 'Pending',    color: 'text-gray-400',   icon: <Clock size={14} /> },
  splitting:  { label: 'Splitting',  color: 'text-blue-400',   icon: <RefreshCw size={14} className="animate-spin" /> },
  extracting: { label: 'Extracting', color: 'text-blue-400',   icon: <RefreshCw size={14} className="animate-spin" /> },
  qa:         { label: 'QA',         color: 'text-yellow-400', icon: <AlertCircle size={14} /> },
  layer2:     { label: 'Layer 2',    color: 'text-purple-400', icon: <RefreshCw size={14} /> },
  done:       { label: 'Done',       color: 'text-green-400',  icon: <CheckCircle size={14} /> },
  failed:     { label: 'Failed',     color: 'text-red-400',    icon: <XCircle size={14} /> },
}

export default function BatchesPage() {
  const [batches, setBatches] = useState<IngestionBatch[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function load() {
    setLoading(true)
    const res = await fetch('/api/batches')
    const data = await res.json()
    if (res.ok) setBatches(data.batches ?? [])
    else setError(data.error)
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-semibold text-gray-100">Batches</h1>
          <p className="text-sm text-gray-500 mt-1">{batches.length} ingestion batch{batches.length !== 1 ? 'es' : ''}</p>
        </div>
        <div className="flex gap-3">
          <button onClick={load} className="flex items-center gap-2 px-3 py-2 text-sm text-gray-400 hover:text-gray-100 hover:bg-gray-800 rounded-md transition-colors">
            <RefreshCw size={14} />
            Refresh
          </button>
          <Link href="/upload" className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium rounded-md transition-colors">
            <Plus size={14} />
            New Batch
          </Link>
        </div>
      </div>

      {error && <div className="mb-4 px-4 py-3 bg-red-900/30 border border-red-800 rounded-lg text-sm text-red-400">{error}</div>}

      {loading ? (
        <div className="flex items-center justify-center py-20 text-gray-500">Loading…</div>
      ) : batches.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-gray-500">
          <FileText size={40} className="mb-4 opacity-30" />
          <p className="text-lg">No batches yet</p>
          <p className="text-sm mt-1">Upload a PDF to create your first batch</p>
          <Link href="/upload" className="mt-6 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-sm rounded-md transition-colors">
            Upload PDF
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {batches.map(batch => {
            const cfg = STATUS_CONFIG[batch.status] ?? STATUS_CONFIG.pending
            const qaTotal = (batch.qa_pass_count ?? 0) + (batch.qa_review_count ?? 0) + (batch.qa_fail_count ?? 0)
            const passRate = qaTotal > 0 ? Math.round((batch.qa_pass_count / qaTotal) * 100) : null

            return (
              <Link key={batch.id} href={`/batches/${batch.id}`}
                className="block p-5 bg-gray-900 border border-gray-800 rounded-xl hover:border-gray-700 transition-colors">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-3">
                      <h2 className="font-medium text-gray-100">{batch.name}</h2>
                      <span className="px-2 py-0.5 text-xs rounded-full bg-gray-800 text-gray-400 capitalize">
                        {batch.exam_track}
                      </span>
                      <span className="px-2 py-0.5 text-xs rounded-full bg-gray-800 text-gray-400 capitalize">
                        {batch.mode}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 mt-1">
                      Created {new Date(batch.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <div className={`flex items-center gap-1.5 text-sm ${cfg.color}`}>
                    {cfg.icon}
                    {cfg.label}
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-4 mt-4 pt-4 border-t border-gray-800">
                  <div>
                    <p className="text-xs text-gray-500">Pages</p>
                    <p className="text-sm font-medium text-gray-300 mt-0.5">
                      {batch.processed_pages}/{batch.total_pages}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500">Questions</p>
                    <p className="text-sm font-medium text-gray-300 mt-0.5">{batch.total_questions}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500">Approved</p>
                    <p className="text-sm font-medium text-green-400 mt-0.5">{batch.approved_questions}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500">QA Pass Rate</p>
                    <p className="text-sm font-medium text-gray-300 mt-0.5">
                      {passRate !== null ? `${passRate}%` : '—'}
                    </p>
                  </div>
                </div>

                {batch.total_pages > 0 && (
                  <div className="mt-3">
                    <div className="h-1.5 bg-gray-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-500 rounded-full transition-all"
                        style={{ width: `${Math.round((batch.processed_pages / batch.total_pages) * 100)}%` }}
                      />
                    </div>
                  </div>
                )}
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
