export interface ProviderMessage {
  role: 'user' | 'assistant' | 'system'
  content: string
}

export interface ProviderImageInput {
  base64: string
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp'
}

export interface ProviderRequest {
  messages: ProviderMessage[]
  images?: ProviderImageInput[]
  systemPrompt?: string
  maxTokens?: number
  temperature?: number
  responseFormat?: 'json' | 'text'
}

export interface ProviderResponse {
  content: string
  inputTokens: number
  outputTokens: number
  latencyMs: number
  model: string
  provider: string
}

export interface ProviderCostConfig {
  inputCostPer1kTokens: number
  outputCostPer1kTokens: number
}

export interface AIProvider {
  name: string
  model: string
  costConfig: ProviderCostConfig
  complete(request: ProviderRequest): Promise<ProviderResponse>
}
