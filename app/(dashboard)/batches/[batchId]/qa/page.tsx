'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { ChevronRight, CheckCircle, RefreshCw } from 'lucide-react'

interface QAIssue {
  id: string
  issue_type: string
  issue_description: string | null
  severity: 'PASS' | 'REVIEW' | 'FAIL'
  resolved: boolean
  resolved_at: string | null
  resolution_note: string | null
  extracted_questions: { question_id: string; question_text: string | null; question_number: number | null } | null
}

const SEVERITY_STYLE: Record<string, string> = {
  FAIL:   'bg-red-900/30 text-red-400 border-red-800/50',
  REVIEW: 'bg-yellow-900/30 text-yellow-400 border-yellow-800/50',
  PASS:   'bg-green-900/30 text-green-400 border-green-800/50',
}

export default function QAPage() {
  const params = useParams()
  const batchId = params.batchId as string

  const [issues, setIssues] = useState<QAIssue[]>([])
  const [loading, setLoading] = useState(true)
  const [showResolved, setShowResolved] = useState(false)
  const [resolving, setResolving] = useState<string | null>(null)

  async function load() {
    setLoading(true)
    const url = `/api/batches/${batchId}/qa-issues${showResolved ? '' : '?resolved=false'}`
    const res = await fetch(url)
    const data = await res.json()
    if (res.ok) setIssues(data.issues ?? [])
    setLoading(false)
  }

  useEffect(() => { load() }, [batchId, showResolved])

  async function resolve(issueId: string) {
    setResolving(issueId)
    await fetch(`/api/qa/${issueId}/resolve`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ note: 'Resolved via UI' }) })
    await load()
    setResolving(null)
  }

  const failCount = issues.filter(i => i.severity === 'FAIL').length
  const reviewCount = issues.filter(i => i.severity === 'REVIEW').length

  return (
    <div className="p-8">
      <div className="flex items-center gap-2 text-sm text-gray-500 mb-6">
        <Link href="/batches" className="hover:text-gray-300">Batches</Link>
        <ChevronRight size={14} />
        <Link href={`/batches/${batchId}`} className="hover:text-gray-300">Batch</Link>
        <ChevronRight size={14} />
        <span className="text-gray-300">QA Issues</span>
      </div>

      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-gray-100">QA Issues</h1>
          <div className="flex gap-4 mt-2 text-sm">
            <span className="text-red-400">{failCount} FAIL</span>
            <span className="text-yellow-400">{reviewCount} REVIEW</span>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button onClick={() => setShowResolved(v => !v)}
            className="px-3 py-1.5 text-xs bg-gray-800 text-gray-400 hover:text-gray-100 rounded-full transition-colors">
            {showResolved ? 'Hide resolved' : 'Show resolved'}
          </button>
          <button onClick={load} className="flex items-center gap-2 px-3 py-2 text-sm text-gray-400 hover:text-gray-100 hover:bg-gray-800 rounded-md">
            <RefreshCw size={14} />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20 text-gray-500">Loading…</div>
      ) : issues.length === 0 ? (
        <div className="text-center py-16">
          <CheckCircle size={40} className="mx-auto text-green-400 mb-4 opacity-50" />
          <p className="text-gray-400">No {showResolved ? '' : 'open '}issues</p>
        </div>
      ) : (
        <div className="space-y-3">
          {issues.map(issue => (
            <div key={issue.id} className={`p-4 border rounded-xl ${issue.resolved ? 'opacity-50' : ''} ${SEVERITY_STYLE[issue.severity] ?? 'bg-gray-900 border-gray-800'}`}>
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs font-mono font-medium">{issue.severity}</span>
                    <span className="text-xs text-gray-400">•</span>
                    <span className="text-xs text-gray-300">{issue.issue_type.replace(/_/g, ' ')}</span>
                  </div>
                  {issue.extracted_questions && (
                    <p className="text-xs text-gray-400 mb-1">
                      Q{issue.extracted_questions.question_number}: {issue.extracted_questions.question_text?.slice(0, 80)}…
                    </p>
                  )}
                  {issue.issue_description && (
                    <p className="text-xs text-gray-500">{issue.issue_description}</p>
                  )}
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  {issue.extracted_questions && (
                    <Link href={`/batches/${batchId}/questions/${issue.extracted_questions.question_id}`}
                      className="px-2 py-1 text-xs bg-gray-800 text-gray-300 hover:text-gray-100 rounded-md transition-colors">
                      View
                    </Link>
                  )}
                  {!issue.resolved && (
                    <button onClick={() => resolve(issue.id)} disabled={resolving === issue.id}
                      className="px-2 py-1 text-xs bg-gray-800 text-gray-300 hover:text-green-400 rounded-md transition-colors">
                      {resolving === issue.id ? '…' : 'Resolve'}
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
