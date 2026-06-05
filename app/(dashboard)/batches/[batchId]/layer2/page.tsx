'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { ChevronRight, CheckCircle, Loader2, RefreshCw } from 'lucide-react'

interface Enrichment {
  id: string
  question_id: string
  subject: string | null
  chapter: string | null
  topic: string | null
  subtopic: string | null
  difficulty: string | null
  bloom_level: string | null
  exam_relevance: string | null
  classification_confidence: number
  tags: string[]
  status: string
  extracted_questions: {
    question_number: number | null
    question_text: string | null
    question_id: string
  } | null
}

const DIFFICULTY_COLOR: Record<string, string> = {
  Easy: 'text-green-400', Medium: 'text-yellow-400', Hard: 'text-red-400',
}

export default function Layer2Page() {
  const params = useParams()
  const batchId = params.batchId as string

  const [enrichments, setEnrichments] = useState<Enrichment[]>([])
  const [loading, setLoading] = useState(true)
  const [acting, setActing] = useState<string | null>(null)
  const [message, setMessage] = useState('')

  async function load() {
    setLoading(true)
    const res = await fetch(`/api/batches/${batchId}/enrichments`)
    const data = await res.json()
    if (res.ok) {
      setEnrichments(data.enrichments ?? [])
    }
    setLoading(false)
  }

  useEffect(() => { load() }, [batchId])

  async function approveEnrichment(enrichmentId: string) {
    setActing(enrichmentId)
    await fetch(`/api/enrichments/${enrichmentId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'approved' }),
    })
    setMessage('Classification approved')
    await load()
    setActing(null)
  }

  const pending = enrichments.filter(e => e.status === 'pending').length
  const approved = enrichments.filter(e => e.status === 'approved').length

  return (
    <div className="p-8">
      <div className="flex items-center gap-2 text-sm text-gray-500 mb-6">
        <Link href="/batches" className="hover:text-gray-300">Batches</Link>
        <ChevronRight size={14} />
        <Link href={`/batches/${batchId}`} className="hover:text-gray-300">Batch</Link>
        <ChevronRight size={14} />
        <span className="text-gray-300">Layer 2 Review</span>
      </div>

      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-gray-100">Layer 2 Classification</h1>
          <p className="text-sm text-gray-500 mt-1">{approved} approved · {pending} pending</p>
        </div>
        <button onClick={load} className="flex items-center gap-2 px-3 py-2 text-sm text-gray-400 hover:text-gray-100 hover:bg-gray-800 rounded-md">
          <RefreshCw size={14} />
        </button>
      </div>

      {message && (
        <div className="mb-4 px-4 py-3 bg-green-900/30 border border-green-800 rounded-lg text-sm text-green-400">
          {message}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20 text-gray-500">
          <Loader2 size={20} className="animate-spin mr-2" /> Loading…
        </div>
      ) : enrichments.length === 0 ? (
        <div className="text-center py-16 text-gray-500">
          <p>No Layer 2 classifications yet.</p>
          <p className="text-sm mt-2">Run &quot;Generate Layer 2&quot; from the batch detail page first.</p>
          <Link href={`/batches/${batchId}`} className="mt-4 inline-block px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-sm rounded-md">
            Go to Batch
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {enrichments.map(e => (
            <div key={e.id} className="p-4 bg-gray-900 border border-gray-800 rounded-xl">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3 mb-2">
                    <span className="text-xs text-gray-500">Q{e.extracted_questions?.question_number}</span>
                    <span className="text-xs font-medium text-blue-400">{e.subject}</span>
                    <span className="text-xs text-gray-500">›</span>
                    <span className="text-xs text-gray-400">{e.chapter}</span>
                    <span className="text-xs text-gray-500">›</span>
                    <span className="text-xs text-gray-400">{e.topic}</span>
                  </div>
                  <p className="text-sm text-gray-300 line-clamp-1 mb-2">{e.extracted_questions?.question_text}</p>
                  <div className="flex items-center gap-3">
                    <span className={`text-xs font-medium ${DIFFICULTY_COLOR[e.difficulty ?? ''] ?? 'text-gray-400'}`}>
                      {e.difficulty}
                    </span>
                    <span className="text-xs text-gray-500">{e.bloom_level}</span>
                    <span className="text-xs text-gray-500">Relevance: {e.exam_relevance}</span>
                    <span className="text-xs text-gray-500">
                      Confidence: {((e.classification_confidence ?? 0) * 100).toFixed(0)}%
                    </span>
                  </div>
                  {e.tags?.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {e.tags.slice(0, 5).map(tag => (
                        <span key={tag} className="px-1.5 py-0.5 bg-gray-800 text-gray-400 text-xs rounded">{tag}</span>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <span className={`text-xs px-2 py-0.5 rounded-full ${
                    e.status === 'approved' ? 'bg-green-900/30 text-green-400' : 'bg-gray-800 text-gray-400'
                  }`}>{e.status}</span>
                  {e.status !== 'approved' && (
                    <button
                      onClick={() => approveEnrichment(e.id)}
                      disabled={acting === e.id}
                      className="flex items-center gap-1 px-2 py-1 text-xs bg-green-900/30 text-green-400 hover:bg-green-900/50 rounded-md transition-colors disabled:opacity-40"
                    >
                      {acting === e.id
                        ? <Loader2 size={10} className="animate-spin" />
                        : <CheckCircle size={10} />
                      }
                      Approve
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
