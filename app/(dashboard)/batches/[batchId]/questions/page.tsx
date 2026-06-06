'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { ChevronRight, CheckCircle, XCircle, AlertCircle, Clock, RefreshCw, Folder } from 'lucide-react'

interface Question {
  id: string
  question_id: string
  exam_session: string | null
  question_number: number | null
  question_text: string | null
  correct_answer: string | null
  confidence_score: number
  needs_review: boolean
  possible_source_error: boolean
  status: string
  language: string
  question_options: Array<{ option_key: string; option_text: string | null }>
}

const STATUS_ICON: Record<string, React.ReactNode> = {
  approved:     <CheckCircle size={14} className="text-green-400" />,
  rejected:     <XCircle size={14} className="text-red-400" />,
  needs_review: <AlertCircle size={14} className="text-yellow-400" />,
  pending:      <Clock size={14} className="text-gray-500" />,
}

export default function QuestionsPage() {
  const params = useParams()
  const batchId = params.batchId as string

  const [questions, setQuestions] = useState<Question[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<'all' | 'needs_review' | 'approved' | 'rejected' | 'pending'>('all')

  async function load(f = filter) {
    setLoading(true)
    const searchParams = new URLSearchParams({ grouped: 'true' })
    if (f === 'needs_review') searchParams.set('needs_review', 'true')
    else if (f !== 'all') searchParams.set('status', f)

    const res = await fetch(`/api/batches/${batchId}/questions?${searchParams}`)
    const data = await res.json()
    if (res.ok) {
      setQuestions(data.questions ?? [])
      setTotal(data.total ?? 0)
    }
    setLoading(false)
  }

  // Existing dashboard pages use this client fetch pattern; keep it local to this view.
  // eslint-disable-next-line react-hooks/set-state-in-effect, react-hooks/exhaustive-deps
  useEffect(() => { load(filter) }, [batchId, filter])

  function handleFilterChange(f: typeof filter) {
    setFilter(f)
  }

  const groupedQuestions = new Map<string, Question[]>()
  for (const question of questions) {
    const session = question.exam_session || 'Unsorted session'
    const group = groupedQuestions.get(session) ?? []
    group.push(question)
    groupedQuestions.set(session, group)
  }

  return (
    <div className="p-8">
      <div className="flex items-center gap-2 text-sm text-gray-500 mb-6">
        <Link href="/batches" className="hover:text-gray-300">Batches</Link>
        <ChevronRight size={14} />
        <Link href={`/batches/${batchId}`} className="hover:text-gray-300">Batch</Link>
        <ChevronRight size={14} />
        <span className="text-gray-300">Questions</span>
      </div>

      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-semibold text-gray-100">Questions <span className="text-gray-500 text-lg font-normal">({total})</span></h1>
        <button onClick={() => load(filter)} className="flex items-center gap-2 px-3 py-2 text-sm text-gray-400 hover:text-gray-100 hover:bg-gray-800 rounded-md">
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="flex gap-2 mb-6">
        {(['all', 'needs_review', 'pending', 'approved', 'rejected'] as const).map(f => (
          <button key={f} onClick={() => handleFilterChange(f)}
            className={`px-3 py-1.5 text-xs rounded-full transition-colors ${
              filter === f ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-400 hover:text-gray-100'
            }`}>
            {f === 'needs_review' ? 'Needs Review' : f.charAt(0).toUpperCase() + f.slice(1)}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20 text-gray-500">Loading…</div>
      ) : (
        <div className="space-y-6">
          {[...groupedQuestions.entries()].map(([session, sessionQuestions]) => {
            const complete = sessionQuestions.length === 100

            return (
              <section key={session}>
                <div className="flex items-center justify-between mb-2 px-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <Folder size={16} className="text-blue-400 flex-shrink-0" />
                    <h2 className="text-sm font-medium text-gray-200 truncate">{session}</h2>
                  </div>
                  <span className={`text-xs px-2 py-0.5 rounded-full ${
                    complete ? 'bg-green-900/30 text-green-400' : 'bg-yellow-900/30 text-yellow-400'
                  }`}>
                    {sessionQuestions.length}/100
                  </span>
                </div>
                <div className="space-y-2">
                  {sessionQuestions.map(q => (
                    <Link key={q.id} href={`/batches/${batchId}/questions/${q.id}`}
                      className="block p-4 bg-gray-900 border border-gray-800 hover:border-gray-700 rounded-xl transition-colors">
                      <div className="flex items-start gap-4">
                        <div className="flex-shrink-0 w-8 h-8 rounded-lg bg-gray-800 flex items-center justify-center text-xs text-gray-400 font-mono">
                          {q.question_number ?? '?'}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm text-gray-200 line-clamp-2">{q.question_text || <span className="text-red-400 italic">No question text</span>}</p>
                          <div className="flex items-center gap-4 mt-2">
                            <span className="text-xs text-gray-500">Answer: <span className="text-gray-300">{q.correct_answer ?? '—'}</span></span>
                            <span className="text-xs text-gray-500">Confidence: <span className={q.confidence_score >= 0.9 ? 'text-green-400' : q.confidence_score >= 0.7 ? 'text-yellow-400' : 'text-red-400'}>{(q.confidence_score * 100).toFixed(0)}%</span></span>
                            {q.possible_source_error && <span className="text-xs px-1.5 py-0.5 bg-orange-900/30 text-orange-400 rounded">Source Error?</span>}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {STATUS_ICON[q.status] ?? STATUS_ICON.pending}
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            )
          })}

          {questions.length === 0 && (
            <div className="text-center py-16 text-gray-500">No questions found</div>
          )}
        </div>
      )}
    </div>
  )
}
