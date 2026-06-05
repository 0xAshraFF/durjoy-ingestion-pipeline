import { createAdminClient } from '@/lib/supabase/admin'
import { getProvider, getFallbackProvider, estimateCost } from './index'
import type { AITask } from '@/types'
import type { ProviderRequest, ProviderResponse } from './types'

interface RunOptions {
  task: AITask
  request: ProviderRequest
  batchId?: string
  pageId?: string
  questionId?: string
  maxRetries?: number
}

interface RunResult {
  response: ProviderResponse
  providerRunId: string
}

export async function runWithFallback(options: RunOptions): Promise<RunResult> {
  const { task, request, batchId, pageId, questionId, maxRetries = 2 } = options
  const supabase = createAdminClient()

  let provider = getProvider(task)
  let lastError: Error | null = null
  let retryCount = 0

  while (true) {
    const runId = crypto.randomUUID()
    const startTime = Date.now()

    try {
      const response = await provider.complete(request)
      const cost = estimateCost(provider, response.inputTokens, response.outputTokens)

      await supabase.from('ai_provider_runs').insert({
        id: runId,
        batch_id: batchId ?? null,
        page_id: pageId ?? null,
        question_id: questionId ?? null,
        provider: provider.name,
        model: response.model,
        task,
        input_tokens: response.inputTokens,
        output_tokens: response.outputTokens,
        estimated_cost: cost,
        latency_ms: response.latencyMs,
        status: 'success',
        retry_count: retryCount,
      })

      return { response, providerRunId: runId }
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error))
      const latency = Date.now() - startTime

      await supabase.from('ai_provider_runs').insert({
        id: runId,
        batch_id: batchId ?? null,
        page_id: pageId ?? null,
        question_id: questionId ?? null,
        provider: provider.name,
        model: provider.model,
        task,
        input_tokens: 0,
        output_tokens: 0,
        estimated_cost: 0,
        latency_ms: latency,
        status: retryCount < maxRetries ? 'retried' : 'failed',
        retry_count: retryCount,
        error_message: lastError.message,
      })

      if (retryCount < maxRetries) {
        retryCount++
        // exponential backoff: 1s, 2s, 4s
        await new Promise(r => setTimeout(r, Math.pow(2, retryCount - 1) * 1000))
        continue
      }

      const fallback = getFallbackProvider(task, provider.name)
      if (fallback) {
        provider = fallback
        retryCount = 0
        continue
      }

      throw new Error(`All providers failed for task ${task}: ${lastError.message}`)
    }
  }
}
