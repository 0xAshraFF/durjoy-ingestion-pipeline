'use client'

import { useEffect, useState } from 'react'
import { RefreshCw, DollarSign, Zap, Clock, AlertCircle } from 'lucide-react'

interface ProviderSummary {
  provider: string
  model: string
  runs: number
  input_tokens: number
  output_tokens: number
  total_cost: number
  avg_latency_ms: number
}

interface AIRun {
  id: string
  provider: string
  model: string
  task: string
  input_tokens: number
  output_tokens: number
  estimated_cost: number
  latency_ms: number
  status: string
  created_at: string
  batch_id: string | null
}

const PROVIDER_COLOR: Record<string, string> = {
  gemini: 'text-blue-400',
  openai: 'text-green-400',
  deepseek: 'text-purple-400',
  claude: 'text-orange-400',
}

const STATUS_COLOR: Record<string, string> = {
  success: 'text-green-400',
  failed: 'text-red-400',
  retried: 'text-yellow-400',
  pending: 'text-gray-400',
}

export default function CostsPage() {
  const [summary, setSummary] = useState<ProviderSummary[]>([])
  const [runs, setRuns] = useState<AIRun[]>([])
  const [grandTotal, setGrandTotal] = useState(0)
  const [loading, setLoading] = useState(true)

  async function load() {
    setLoading(true)
    const res = await fetch('/api/costs')
    const data = await res.json()
    if (res.ok) {
      setSummary(data.summary ?? [])
      setRuns(data.runs ?? [])
      setGrandTotal(data.grand_total_cost ?? 0)
    }
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  const totalRuns = summary.reduce((s, p) => s + p.runs, 0)
  const totalTokens = summary.reduce((s, p) => s + p.input_tokens + p.output_tokens, 0)

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-semibold text-gray-100">Provider &amp; Cost Dashboard</h1>
          <p className="text-sm text-gray-500 mt-1">All AI provider runs and costs</p>
        </div>
        <button onClick={load} className="flex items-center gap-2 px-3 py-2 text-sm text-gray-400 hover:text-gray-100 hover:bg-gray-800 rounded-md">
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {/* Top stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
        {[
          { label: 'Total Cost', value: `$${grandTotal.toFixed(4)}`, icon: <DollarSign size={18} />, color: 'text-green-400' },
          { label: 'Total Runs', value: totalRuns.toLocaleString(), icon: <Zap size={18} />, color: 'text-blue-400' },
          { label: 'Total Tokens', value: totalTokens > 1000000 ? `${(totalTokens / 1000000).toFixed(1)}M` : `${(totalTokens / 1000).toFixed(0)}K`, icon: <Clock size={18} />, color: 'text-purple-400' },
          { label: 'Providers', value: summary.length, icon: <AlertCircle size={18} />, color: 'text-orange-400' },
        ].map(stat => (
          <div key={stat.label} className="p-4 bg-gray-900 border border-gray-800 rounded-xl">
            <div className={`${stat.color} mb-2`}>{stat.icon}</div>
            <p className={`text-2xl font-semibold ${stat.color}`}>{stat.value}</p>
            <p className="text-xs text-gray-500 mt-1">{stat.label}</p>
          </div>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20 text-gray-500">Loading…</div>
      ) : (
        <>
          {/* Per-provider breakdown */}
          {summary.length > 0 && (
            <div className="mb-8">
              <h2 className="text-sm font-medium text-gray-400 uppercase tracking-wider mb-3">By Provider</h2>
              <div className="space-y-3">
                {summary.sort((a, b) => b.total_cost - a.total_cost).map(p => (
                  <div key={`${p.provider}/${p.model}`} className="p-4 bg-gray-900 border border-gray-800 rounded-xl">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-3">
                        <span className={`text-sm font-medium ${PROVIDER_COLOR[p.provider] ?? 'text-gray-300'}`}>{p.provider}</span>
                        <span className="text-xs text-gray-500 font-mono">{p.model}</span>
                      </div>
                      <span className="text-sm font-medium text-gray-200">${p.total_cost.toFixed(6)}</span>
                    </div>
                    <div className="grid grid-cols-4 gap-3 text-xs text-gray-500">
                      <div><span className="text-gray-300">{p.runs}</span> runs</div>
                      <div><span className="text-gray-300">{(p.input_tokens / 1000).toFixed(0)}K</span> in tokens</div>
                      <div><span className="text-gray-300">{(p.output_tokens / 1000).toFixed(0)}K</span> out tokens</div>
                      <div><span className="text-gray-300">{p.avg_latency_ms.toFixed(0)}ms</span> avg latency</div>
                    </div>
                    {/* Cost bar relative to grand total */}
                    {grandTotal > 0 && (
                      <div className="mt-3 h-1 bg-gray-800 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${PROVIDER_COLOR[p.provider]?.replace('text-', 'bg-') ?? 'bg-gray-500'}`}
                          style={{ width: `${(p.total_cost / grandTotal) * 100}%` }}
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Recent runs table */}
          <div>
            <h2 className="text-sm font-medium text-gray-400 uppercase tracking-wider mb-3">Recent Runs (last 50)</h2>
            {runs.length === 0 ? (
              <div className="text-center py-12 text-gray-500 bg-gray-900 border border-gray-800 rounded-xl">
                No AI runs yet. Process a batch to see cost data here.
              </div>
            ) : (
              <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-800">
                      {['Provider', 'Model', 'Task', 'Tokens', 'Cost', 'Latency', 'Status', 'Time'].map(h => (
                        <th key={h} className="px-4 py-3 text-left text-xs text-gray-500 font-medium">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {runs.slice(0, 50).map((run, index) => (
                      <tr key={run.id ?? `${run.created_at}-${run.provider}-${run.model}-${index}`} className="border-b border-gray-800/50 hover:bg-gray-800/30">
                        <td className={`px-4 py-3 text-xs font-medium ${PROVIDER_COLOR[run.provider] ?? 'text-gray-300'}`}>{run.provider}</td>
                        <td className="px-4 py-3 text-xs text-gray-400 font-mono">{run.model}</td>
                        <td className="px-4 py-3 text-xs text-gray-400">{run.task?.replace(/_/g, ' ')}</td>
                        <td className="px-4 py-3 text-xs text-gray-400">{((run.input_tokens ?? 0) + (run.output_tokens ?? 0)).toLocaleString()}</td>
                        <td className="px-4 py-3 text-xs text-gray-300">${(run.estimated_cost ?? 0).toFixed(6)}</td>
                        <td className="px-4 py-3 text-xs text-gray-400">{run.latency_ms}ms</td>
                        <td className={`px-4 py-3 text-xs ${STATUS_COLOR[run.status] ?? 'text-gray-400'}`}>{run.status}</td>
                        <td className="px-4 py-3 text-xs text-gray-500">{new Date(run.created_at).toLocaleTimeString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
