'use client'

import { useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { Upload, FileText, X, Loader2 } from 'lucide-react'
import type { ExamTrack, BatchMode } from '@/types'
import {
  DEFAULT_AI_MODEL_CONFIG,
  MODEL_OPTIONS,
  type AIModelConfig,
  type ConfigurableAITask,
} from '@/lib/providers/model-catalog'

const TASK_LABEL: Record<ConfigurableAITask, string> = {
  layer1_extraction: 'Layer 1 OCR model',
  layer2_classification: 'Layer 2 classification model',
}

const PROVIDER_LABEL: Record<AIModelConfig[ConfigurableAITask]['provider'], string> = {
  gemini: 'Gemini',
  openai: 'OpenAI',
  deepseek: 'DeepSeek',
}

export default function UploadPage() {
  const router = useRouter()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [name, setName] = useState('')
  const [setId, setSetId] = useState('')
  const [examTrack, setExamTrack] = useState<ExamTrack>('medical')
  const [mode, setMode] = useState<BatchMode>('mcq')
  const [aiModelConfig, setAiModelConfig] = useState<AIModelConfig>(DEFAULT_AI_MODEL_CONFIG)
  const [file, setFile] = useState<File | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const [step, setStep] = useState<'form' | 'uploading' | 'done'>('form')
  const [error, setError] = useState('')
  const [progress, setProgress] = useState('')

  function handleDrop(e: React.DragEvent) {
    e.preventDefault()
    setDragOver(false)
    const dropped = e.dataTransfer.files[0]
    if (dropped?.type === 'application/pdf') setFile(dropped)
    else setError('Only PDF files are supported')
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!file || !name) return

    setStep('uploading')
    setError('')

    try {
      // Step 1: Create batch
      setProgress('Creating batch…')
      const batchRes = await fetch('/api/batches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, set_id: setId.trim() || undefined, exam_track: examTrack, mode, ai_model_config: aiModelConfig }),
      })
      const batchData = await batchRes.json()
      if (!batchRes.ok) throw new Error(batchData.error)
      const batchId: string = batchData.batch.id

      // Step 2: Upload PDF
      setProgress('Uploading PDF…')
      const formData = new FormData()
      formData.append('file', file)
      formData.append('batch_id', batchId)

      const uploadRes = await fetch('/api/uploads/pdf', { method: 'POST', body: formData })
      const uploadData = await uploadRes.json()
      if (!uploadRes.ok) throw new Error(uploadData.error)

      setStep('done')
      setTimeout(() => router.push(`/batches/${batchId}`), 1000)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed')
      setStep('form')
    }
  }

  function setProvider(task: ConfigurableAITask, provider: AIModelConfig[ConfigurableAITask]['provider']) {
    const firstModel = MODEL_OPTIONS[task].find(option => option.provider === provider)
    if (!firstModel) return
    setAiModelConfig(current => ({
      ...current,
      [task]: {
        provider,
        model: firstModel.model,
      },
    }))
  }

  function setModel(task: ConfigurableAITask, model: string) {
    setAiModelConfig(current => ({
      ...current,
      [task]: {
        ...current[task],
        model,
      },
    }))
  }

  if (step === 'uploading') {
    return (
      <div className="p-8 flex flex-col items-center justify-center min-h-[60vh]">
        <Loader2 size={40} className="animate-spin text-blue-400 mb-4" />
        <p className="text-gray-300 text-lg font-medium">{progress}</p>
        <p className="text-gray-500 text-sm mt-2">Do not close this page</p>
      </div>
    )
  }

  if (step === 'done') {
    return (
      <div className="p-8 flex flex-col items-center justify-center min-h-[60vh]">
        <div className="w-12 h-12 rounded-full bg-green-900/40 border border-green-700 flex items-center justify-center mb-4">
          <span className="text-green-400 text-xl">✓</span>
        </div>
        <p className="text-gray-100 text-lg font-medium">Upload complete</p>
        <p className="text-gray-500 text-sm mt-2">Redirecting to batch…</p>
      </div>
    )
  }

  return (
    <div className="p-8 max-w-2xl">
      <h1 className="text-2xl font-semibold text-gray-100 mb-2">Upload PDF</h1>
      <p className="text-gray-500 text-sm mb-8">Create a new ingestion batch from a scanned PDF</p>

      {error && <div className="mb-6 px-4 py-3 bg-red-900/30 border border-red-800 rounded-lg text-sm text-red-400">{error}</div>}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div>
          <label className="block text-sm text-gray-400 mb-1.5">Batch name</label>
          <input
            value={name}
            onChange={e => setName(e.target.value)}
            required
            placeholder="e.g. Medical 2023-24 Set A"
            className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-md text-sm text-gray-100 placeholder-gray-600 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div>
          <label className="block text-sm text-gray-400 mb-1.5">
            Set ID <span className="text-gray-600">(stable — becomes the question_id prefix)</span>
          </label>
          <input
            value={setId}
            onChange={e => setSetId(e.target.value)}
            placeholder="e.g. med_2023_24_set01"
            className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-md text-sm text-gray-100 placeholder-gray-600 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <p className="mt-1 text-xs text-gray-600">
            Leave blank to auto-derive from the batch name. Question IDs are built as
            <code className="mx-1 text-gray-500">{'{set_id}_q001'}</code>.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm text-gray-400 mb-1.5">Exam track</label>
            <select
              value={examTrack}
              onChange={e => setExamTrack(e.target.value as ExamTrack)}
              className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-md text-sm text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="medical">Medical</option>
              <option value="engineering">Engineering</option>
              <option value="varsity">Varsity</option>
            </select>
          </div>
          <div>
            <label className="block text-sm text-gray-400 mb-1.5">Mode</label>
            <select
              value={mode}
              onChange={e => setMode(e.target.value as BatchMode)}
              className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-md text-sm text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="mcq">MCQ</option>
              <option value="concept">Concept / Textbook</option>
            </select>
          </div>
        </div>

        <div>
          <h2 className="text-sm font-medium text-gray-400 mb-3 uppercase tracking-wider">AI models</h2>
          <div className="space-y-3">
            {(['layer1_extraction', 'layer2_classification'] as ConfigurableAITask[]).map(task => {
              const selected = aiModelConfig[task]
              const providers = Array.from(new Set(MODEL_OPTIONS[task].map(option => option.provider)))
              const models = MODEL_OPTIONS[task].filter(option => option.provider === selected.provider)
              const selectedModel = models.find(option => option.model === selected.model)

              return (
                <div key={task} className="grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-3 p-4 bg-gray-900 border border-gray-800 rounded-xl">
                  <div>
                    <label className="block text-sm text-gray-300 mb-1.5">{TASK_LABEL[task]}</label>
                    <select
                      value={selected.provider}
                      onChange={e => setProvider(task, e.target.value as AIModelConfig[ConfigurableAITask]['provider'])}
                      className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-md text-sm text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      {providers.map(provider => (
                        <option key={provider} value={provider}>{PROVIDER_LABEL[provider]}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm text-gray-300 mb-1.5">Model</label>
                    <select
                      value={selected.model}
                      onChange={e => setModel(task, e.target.value)}
                      className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-md text-sm text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      {models.map(option => (
                        <option key={option.model} value={option.model}>{option.label}</option>
                      ))}
                    </select>
                    {selectedModel && <p className="text-xs text-gray-500 mt-1.5">{selectedModel.description}</p>}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        <div>
          <label className="block text-sm text-gray-400 mb-1.5">PDF file</label>
          <div
            onDrop={handleDrop}
            onDragOver={e => { e.preventDefault(); setDragOver(true) }}
            onDragLeave={() => setDragOver(false)}
            onClick={() => fileInputRef.current?.click()}
            className={`relative flex flex-col items-center justify-center p-10 border-2 border-dashed rounded-xl cursor-pointer transition-colors ${
              dragOver ? 'border-blue-500 bg-blue-900/10' : 'border-gray-700 hover:border-gray-600 bg-gray-900'
            }`}
          >
            {file ? (
              <div className="flex items-center gap-3 text-gray-300">
                <FileText size={20} className="text-blue-400" />
                <div>
                  <p className="text-sm font-medium">{file.name}</p>
                  <p className="text-xs text-gray-500">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
                </div>
                <button type="button" onClick={e => { e.stopPropagation(); setFile(null) }}
                  className="ml-2 text-gray-500 hover:text-red-400">
                  <X size={16} />
                </button>
              </div>
            ) : (
              <>
                <Upload size={24} className="text-gray-500 mb-3" />
                <p className="text-sm text-gray-400">Drop PDF here or <span className="text-blue-400">browse</span></p>
                <p className="text-xs text-gray-600 mt-1">Max 100MB</p>
              </>
            )}
            <input ref={fileInputRef} type="file" accept=".pdf" className="hidden"
              onChange={e => { const f = e.target.files?.[0]; if (f) setFile(f) }} />
          </div>
        </div>

        <button
          type="submit"
          disabled={!file || !name}
          className="w-full py-2.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-medium rounded-md transition-colors"
        >
          Create Batch & Upload
        </button>
      </form>
    </div>
  )
}
