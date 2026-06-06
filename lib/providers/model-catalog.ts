import type { AIProvider, AITask } from '@/types'

export type ConfigurableAITask = Extract<AITask, 'layer1_extraction' | 'layer2_classification'>

export interface AIModelSelection {
  provider: Extract<AIProvider, 'gemini' | 'openai' | 'deepseek'>
  model: string
}

export type AIModelConfig = Record<ConfigurableAITask, AIModelSelection>

export interface AIModelOption extends AIModelSelection {
  label: string
  description: string
}

export const MODEL_OPTIONS: Record<ConfigurableAITask, AIModelOption[]> = {
  layer1_extraction: [
    {
      provider: 'gemini',
      model: 'gemini-3-pro-preview',
      label: 'Gemini 3 Pro Preview',
      description: 'Best quality for OCR and document understanding',
    },
    {
      provider: 'gemini',
      model: 'gemini-3-flash-preview',
      label: 'Gemini 3 Flash Preview',
      description: 'Strong OCR with better speed',
    },
    {
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      label: 'Gemini 2.5 Flash',
      description: 'Stable, fast multimodal extraction',
    },
    {
      provider: 'openai',
      model: 'gpt-4.1',
      label: 'GPT-4.1',
      description: 'High quality OpenAI vision model',
    },
    {
      provider: 'openai',
      model: 'gpt-4.1-mini',
      label: 'GPT-4.1 mini',
      description: 'Lower cost OpenAI vision model',
    },
  ],
  layer2_classification: [
    {
      provider: 'deepseek',
      model: 'deepseek-v4-pro',
      label: 'DeepSeek V4 Pro',
      description: 'Best DeepSeek reasoning model for classification',
    },
    {
      provider: 'deepseek',
      model: 'deepseek-v4-flash',
      label: 'DeepSeek V4 Flash',
      description: 'Faster DeepSeek classification',
    },
    {
      provider: 'gemini',
      model: 'gemini-3-flash-preview',
      label: 'Gemini 3 Flash Preview',
      description: 'Fast Gemini classification',
    },
    {
      provider: 'gemini',
      model: 'gemini-3-pro-preview',
      label: 'Gemini 3 Pro Preview',
      description: 'Higher quality Gemini classification',
    },
    {
      provider: 'openai',
      model: 'gpt-4.1-mini',
      label: 'GPT-4.1 mini',
      description: 'Balanced OpenAI classification',
    },
    {
      provider: 'openai',
      model: 'gpt-4.1',
      label: 'GPT-4.1',
      description: 'Higher quality OpenAI classification',
    },
  ],
}

export const DEFAULT_AI_MODEL_CONFIG: AIModelConfig = {
  layer1_extraction: {
    provider: 'gemini',
    model: 'gemini-3-pro-preview',
  },
  layer2_classification: {
    provider: 'deepseek',
    model: 'deepseek-v4-pro',
  },
}

export function isAllowedModelSelection(task: ConfigurableAITask, selection: AIModelSelection): boolean {
  return MODEL_OPTIONS[task].some(option =>
    option.provider === selection.provider && option.model === selection.model
  )
}

export function normalizeAIModelConfig(config: Partial<AIModelConfig> | null | undefined): AIModelConfig {
  const normalized = { ...DEFAULT_AI_MODEL_CONFIG }

  for (const task of Object.keys(DEFAULT_AI_MODEL_CONFIG) as ConfigurableAITask[]) {
    const selection = config?.[task]
    if (selection && isAllowedModelSelection(task, selection)) {
      normalized[task] = selection
    }
  }

  return normalized
}
