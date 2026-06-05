import { GeminiProvider } from './gemini'
import { OpenAIProvider } from './openai'
import { DeepSeekProvider } from './deepseek'
import type { AIProvider, ProviderRequest, ProviderResponse } from './types'
import type { AITask } from '@/types'

export type { AIProvider, ProviderRequest, ProviderResponse, ProviderCostConfig } from './types'

export function getProvider(task: AITask): AIProvider {
  switch (task) {
    case 'layer1_extraction':
      return new GeminiProvider('gemini-2.0-flash')
    case 'qa':
      return new GeminiProvider('gemini-2.0-flash')
    case 'layer2_classification':
      return new DeepSeekProvider('deepseek-chat')
    case 'concept_extraction':
      return new GeminiProvider('gemini-2.0-flash')
    default:
      return new GeminiProvider('gemini-2.0-flash')
  }
}

export function getFallbackProvider(task: AITask, failedProvider: string): AIProvider | null {
  if (task === 'layer1_extraction') {
    if (failedProvider === 'gemini') return new GeminiProvider('gemini-1.5-pro')
    if (failedProvider === 'gemini-pro') return new OpenAIProvider('gpt-4o')
  }
  if (task === 'qa') {
    if (failedProvider === 'gemini') return new DeepSeekProvider('deepseek-chat')
  }
  if (task === 'layer2_classification') {
    if (failedProvider === 'deepseek') return new GeminiProvider('gemini-2.0-flash')
  }
  return null
}

export function estimateCost(provider: AIProvider, inputTokens: number, outputTokens: number): number {
  const { inputCostPer1kTokens, outputCostPer1kTokens } = provider.costConfig
  return (inputTokens / 1000) * inputCostPer1kTokens + (outputTokens / 1000) * outputCostPer1kTokens
}
