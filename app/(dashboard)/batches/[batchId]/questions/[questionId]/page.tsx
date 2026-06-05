'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { ChevronRight, CheckCircle, XCircle, AlertCircle, Loader2 } from 'lucide-react'

interface QuestionDetail {
  id: string
  question_id: string
  question_number: number | null
  question_text: string | null
  correct_answer: string | null
  answer_text: string | null
  explanation: string | null
  confidence_score: number
  needs_review: boolean
  review_reasons: string[]
  possible_source_error: boolean
  status: string
  language: string
  source_page: number | null
  version: number
  question_options: Array<{ option_key: string; option_text: string | null }>
  question_enrichments?: Array<{
    subject: string | null; chapter: string | null; topic: string | null
    difficulty: string | null; bloom_level: string | null; classification_confidence: number
  }>
}

export default function QuestionDetailPage() {
  const params = useParams()
  const batchId = params.batchId as string
  const questionId = params.questionId as string

  const [question, setQuestion] = useState<QuestionDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [acting, setActing] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    fetch(`/api/questions/${questionId}`)
      .then(r => r.json())
      .then(d => { setQuestion(d.question); setLoading(false) })
  }, [questionId])

  async function act(action: 'approve' | 'reject') {
    setActing(true)
    const res = await fetch(`/api/questions/${questionId}/${action}`, { method: 'POST' })
    const data = await res.json()
    if (res.ok) {
      setMessage(`Question ${action}d`)
      setQuestion(data.question)
    }
    setActing(false)
  }

  if (loading) return <div className="p-8 flex items-center gap-3 text-gray-500"><Loader2 size={18} className="animate-spin" /> Loading…</div>
  if (!question) return <div className="p-8 text-red-400">Question not found</div>

  const opts: Record<string, string> = {}
  for (const o of question.question_options ?? []) opts[o.option_key] = o.option_text ?? ''
  const enrichment = question.question_enrichments?.[0]

  return (
    <div className="p-8 max-w-3xl">
      <div className="flex items-center gap-2 text-sm text-gray-500 mb-6">
        <Link href="/batches" className="hover:text-gray-300">Batches</Link>
        <ChevronRight size={14} />
        <Link href={`/batches/${batchId}`} className="hover:text-gray-300">Batch</Link>
        <ChevronRight size={14} />
        <Link href={`/batches/${batchId}/questions`} className="hover:text-gray-300">Questions</Link>
        <ChevronRight size={14} />
        <span className="text-gray-300">Q{question.question_number}</span>
      </div>

      {message && <div className="mb-4 px-4 py-3 bg-green-900/30 border border-green-800 rounded-lg text-sm text-green-400">{message}</div>}

      {/* QA flags */}
      {question.needs_review && question.review_reasons.length > 0 && (
        <div className="mb-6 p-4 bg-yellow-900/20 border border-yellow-800/50 rounded-xl">
          <div className="flex items-center gap-2 mb-2 text-yellow-400 text-sm font-medium">
            <AlertCircle size={16} /> Needs Review
          </div>
          <ul className="space-y-1">
            {question.review_reasons.map(r => (
              <li key={r} className="text-xs text-yellow-300/70">• {r.replace(/_/g, ' ')}</li>
            ))}
          </ul>
        </div>
      )}

      {question.possible_source_error && (
        <div className="mb-6 p-4 bg-orange-900/20 border border-orange-800/50 rounded-xl">
          <p className="text-sm text-orange-400">&#x26A0; Possible source error — answer may be incorrect in the original book</p>
        </div>
      )}

      {/* Question */}
      <div className="p-6 bg-gray-900 border border-gray-800 rounded-xl mb-6">
        <div className="flex items-center justify-between mb-4">
          <span className="text-xs text-gray-500">Q{question.question_number} · Page {question.source_page} · Confidence {(question.confidence_score * 100).toFixed(0)}%</span>
          <span className={`text-xs px-2 py-0.5 rounded-full ${
            question.status === 'approved' ? 'bg-green-900/30 text-green-400' :
            question.status === 'rejected' ? 'bg-red-900/30 text-red-400' :
            question.status === 'needs_review' ? 'bg-yellow-900/30 text-yellow-400' :
            'bg-gray-800 text-gray-400'
          }`}>{question.status}</span>
        </div>

        <p className="text-gray-100 mb-6 leading-relaxed">{question.question_text}</p>

        <div className="space-y-2">
          {(['A', 'B', 'C', 'D'] as const).map(key => (
            <div key={key} className={`flex items-start gap-3 p-3 rounded-lg ${
              question.correct_answer === key ? 'bg-green-900/20 border border-green-800/40' : 'bg-gray-800/50'
            }`}>
              <span className={`flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-xs font-medium ${
                question.correct_answer === key ? 'bg-green-700 text-white' : 'bg-gray-700 text-gray-400'
              }`}>{key}</span>
              <p className="text-sm text-gray-200">{opts[key] || <span className="text-red-400 italic">Empty</span>}</p>
            </div>
          ))}
        </div>

        {question.explanation && (
          <div className="mt-4 pt-4 border-t border-gray-800">
            <p className="text-xs text-gray-500 mb-1">Explanation</p>
            <p className="text-sm text-gray-300">{question.explanation}</p>
          </div>
        )}
      </div>

      {/* Layer 2 enrichment */}
      {enrichment && (
        <div className="p-4 bg-gray-900 border border-gray-800 rounded-xl mb-6">
          <p className="text-xs text-gray-500 uppercase tracking-wider mb-3">Layer 2 Classification</p>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div><span className="text-gray-500">Subject:</span> <span className="text-gray-200">{enrichment.subject}</span></div>
            <div><span className="text-gray-500">Chapter:</span> <span className="text-gray-200">{enrichment.chapter}</span></div>
            <div><span className="text-gray-500">Topic:</span> <span className="text-gray-200">{enrichment.topic}</span></div>
            <div><span className="text-gray-500">Difficulty:</span> <span className="text-gray-200">{enrichment.difficulty}</span></div>
            <div><span className="text-gray-500">Bloom:</span> <span className="text-gray-200">{enrichment.bloom_level}</span></div>
            <div><span className="text-gray-500">Confidence:</span> <span className="text-gray-200">{((enrichment.classification_confidence ?? 0) * 100).toFixed(0)}%</span></div>
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="flex gap-3">
        <button onClick={() => act('approve')} disabled={acting || question.status === 'approved'}
          className="flex items-center gap-2 px-4 py-2.5 bg-green-700 hover:bg-green-600 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-medium rounded-md transition-colors">
          {acting ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle size={14} />}
          Approve
        </button>
        <button onClick={() => act('reject')} disabled={acting || question.status === 'rejected'}
          className="flex items-center gap-2 px-4 py-2.5 bg-red-800 hover:bg-red-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-medium rounded-md transition-colors">
          {acting ? <Loader2 size={14} className="animate-spin" /> : <XCircle size={14} />}
          Reject
        </button>
        <Link href={`/batches/${batchId}/questions`}
          className="px-4 py-2.5 bg-gray-800 hover:bg-gray-700 text-gray-300 text-sm rounded-md transition-colors">
          Back to list
        </Link>
      </div>
    </div>
  )
}
