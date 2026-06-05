'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import {
  Loader2, RefreshCw, Play, CheckCircle, AlertCircle,
  XCircle, Clock, ChevronRight, FileQuestion, Tags, Download
} from 'lucide-react'

interface BatchDetail {
  id: string
  name: string
  exam_track: string
  mode: string
  status: string
  total_pages: number
  processed_pages: number
  total_questions: number
  approved_questions: number
  qa_pass_count: number
  qa_review_count: number
  qa_fail_count: number
  error_message: string | null
  uploaded_files: Array<{ id: string; original_filename: string; file_type: string; status: string; page_count: number | null }>
}

type PipelineStep = 'split-pages' | 'extract-layer1' | 'run-qa' | 'generate-layer2'

export default function BatchDetailPage() {
  const params = useParams()
  const batchId = params.batchId as string

  const [batch, setBatch] = useState<BatchDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [running, setRunning] = useState<PipelineStep | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function load() {
    const res = await fetch(`/api/batches/${batchId}`)
    const data = await res.json()
    if (res.ok) setBatch(data.batch)
    setLoading(false)
  }

  useEffect(() => { load() }, [batchId])

  async function runStep(step: PipelineStep) {
    setRunning(step)
    setMessage('')
    setError('')
    try {
      const res = await fetch(`/api/batches/${batchId}/${step}`, { method: 'POST' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setMessage(
        step === 'split-pages' ? `Created ${data.pages_created} page images` :
        step === 'extract-layer1' ? `Extracted ${data.total_questions_extracted} questions` :
        step === 'run-qa' ? `QA complete: ${data.report?.pass} pass / ${data.report?.review} review / ${data.report?.fail} fail` :
        step === 'generate-layer2' ? `Classified ${data.classified} questions` : 'Done'
      )
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Step failed')
    }
    setRunning(null)
  }

  if (loading) return <div className="p-8 flex items-center gap-3 text-gray-500"><Loader2 size={18} className="animate-spin" /> Loading…</div>
  if (!batch) return <div className="p-8 text-red-400">Batch not found</div>

  const qaTotal = batch.qa_pass_count + batch.qa_review_count + batch.qa_fail_count

  return (
    <div className="p-8 max-w-4xl">
      <div className="flex items-center gap-2 text-sm text-gray-500 mb-6">
        <Link href="/batches" className="hover:text-gray-300">Batches</Link>
        <ChevronRight size={14} />
        <span className="text-gray-300">{batch.name}</span>
      </div>

      <div className="flex items-start justify-between mb-8">
        <div>
          <h1 className="text-2xl font-semibold text-gray-100">{batch.name}</h1>
          <div className="flex items-center gap-2 mt-2">
            <span className="px-2 py-0.5 text-xs rounded-full bg-gray-800 text-gray-400 capitalize">{batch.exam_track}</span>
            <span className="px-2 py-0.5 text-xs rounded-full bg-gray-800 text-gray-400 capitalize">{batch.mode}</span>
            <span className="px-2 py-0.5 text-xs rounded-full bg-gray-800 text-gray-400 capitalize">{batch.status}</span>
          </div>
        </div>
        <button onClick={load} className="flex items-center gap-2 px-3 py-2 text-sm text-gray-400 hover:text-gray-100 hover:bg-gray-800 rounded-md">
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {message && <div className="mb-4 px-4 py-3 bg-green-900/30 border border-green-800 rounded-lg text-sm text-green-400">{message}</div>}
      {error && <div className="mb-4 px-4 py-3 bg-red-900/30 border border-red-800 rounded-lg text-sm text-red-400">{error}</div>}

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
        {[
          { label: 'Pages', value: `${batch.processed_pages}/${batch.total_pages}` },
          { label: 'Questions', value: batch.total_questions },
          { label: 'Approved', value: batch.approved_questions, color: 'text-green-400' },
          { label: 'QA Pass Rate', value: qaTotal > 0 ? `${Math.round((batch.qa_pass_count / qaTotal) * 100)}%` : '—' },
        ].map(stat => (
          <div key={stat.label} className="p-4 bg-gray-900 border border-gray-800 rounded-xl">
            <p className="text-xs text-gray-500">{stat.label}</p>
            <p className={`text-2xl font-semibold mt-1 ${stat.color ?? 'text-gray-100'}`}>{stat.value}</p>
          </div>
        ))}
      </div>

      {/* Pipeline steps */}
      <div className="mb-8">
        <h2 className="text-sm font-medium text-gray-400 mb-3 uppercase tracking-wider">Pipeline</h2>
        <div className="space-y-2">
          {([
            { step: 'split-pages' as const, label: '1. Split PDF into pages', icon: <RefreshCw size={16} /> },
            { step: 'extract-layer1' as const, label: '2. Extract Layer 1 questions', icon: <FileQuestion size={16} /> },
            { step: 'run-qa' as const, label: '3. Run QA validation', icon: <CheckCircle size={16} /> },
            { step: 'generate-layer2' as const, label: '4. Generate Layer 2 classification', icon: <Tags size={16} /> },
          ]).map(({ step, label, icon }) => (
            <div key={step} className="flex items-center justify-between p-4 bg-gray-900 border border-gray-800 rounded-xl">
              <div className="flex items-center gap-3 text-gray-300">
                <span className="text-gray-500">{icon}</span>
                <span className="text-sm">{label}</span>
              </div>
              <button
                onClick={() => runStep(step)}
                disabled={running !== null}
                className="flex items-center gap-2 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-medium rounded-md transition-colors"
              >
                {running === step ? <Loader2 size={12} className="animate-spin" /> : <Play size={12} />}
                {running === step ? 'Running…' : 'Run'}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Navigation links */}
      <div className="grid grid-cols-2 gap-3 mb-8">
        {[
          { href: `/batches/${batchId}/questions`, label: 'Review Questions', icon: <FileQuestion size={16} />, count: batch.total_questions },
          { href: `/batches/${batchId}/qa`, label: 'QA Issues', icon: <AlertCircle size={16} />, count: batch.qa_review_count + batch.qa_fail_count },
          { href: `/batches/${batchId}/layer2`, label: 'Layer 2 Review', icon: <Tags size={16} /> },
          { href: `/batches/${batchId}/export`, label: 'Export JSON', icon: <Download size={16} /> },
        ].map(item => (
          <Link key={item.href} href={item.href}
            className="flex items-center justify-between p-4 bg-gray-900 border border-gray-800 hover:border-gray-700 rounded-xl transition-colors">
            <div className="flex items-center gap-3 text-gray-300">
              <span className="text-gray-500">{item.icon}</span>
              <span className="text-sm">{item.label}</span>
            </div>
            {item.count !== undefined && (
              <span className="px-2 py-0.5 bg-gray-800 text-gray-400 text-xs rounded-full">{item.count}</span>
            )}
          </Link>
        ))}
      </div>

      {/* Files */}
      {batch.uploaded_files?.length > 0 && (
        <div>
          <h2 className="text-sm font-medium text-gray-400 mb-3 uppercase tracking-wider">Files</h2>
          <div className="space-y-2">
            {batch.uploaded_files.map(f => (
              <div key={f.id} className="flex items-center justify-between p-3 bg-gray-900 border border-gray-800 rounded-lg">
                <span className="text-sm text-gray-300">{f.original_filename}</span>
                <div className="flex items-center gap-3">
                  {f.page_count && <span className="text-xs text-gray-500">{f.page_count} pages</span>}
                  <span className={`text-xs px-2 py-0.5 rounded-full ${
                    f.status === 'done' ? 'bg-green-900/30 text-green-400' :
                    f.status === 'failed' ? 'bg-red-900/30 text-red-400' :
                    'bg-gray-800 text-gray-400'
                  }`}>{f.status}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
