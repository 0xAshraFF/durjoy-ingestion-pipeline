import OpenAI from 'openai'
import type { AIProvider, ProviderRequest, ProviderResponse, ProviderCostConfig } from './types'

export class DeepSeekProvider implements AIProvider {
  name = 'deepseek'
  model: string
  costConfig: ProviderCostConfig

  private client: OpenAI

  constructor(model = 'deepseek-v4-pro') {
    this.model = model
    this.client = new OpenAI({
      apiKey: process.env.DEEPSEEK_API_KEY!,
      baseURL: 'https://api.deepseek.com',
    })
    // DeepSeek pricing varies by model and cache use; use a conservative estimate for dashboards.
    this.costConfig = { inputCostPer1kTokens: 0.00014, outputCostPer1kTokens: 0.00028 }
  }

  async complete(request: ProviderRequest): Promise<ProviderResponse> {
    const start = Date.now()

    const messages: OpenAI.ChatCompletionMessageParam[] = []

    if (request.systemPrompt) {
      messages.push({ role: 'system', content: request.systemPrompt })
    }

    for (const msg of request.messages) {
      messages.push({ role: msg.role as 'user' | 'assistant' | 'system', content: msg.content })
    }

    const completion = await this.client.chat.completions.create({
      model: this.model,
      messages,
      max_tokens: request.maxTokens ?? 8192,
      temperature: request.temperature ?? 0.1,
      // DeepSeek supports json_object response format for text models
      ...(request.responseFormat === 'json' ? { response_format: { type: 'json_object' as const } } : {}),
    })

    const choice = completion.choices[0]
    const usage = completion.usage

    return {
      content: choice.message.content ?? '',
      inputTokens: usage?.prompt_tokens ?? 0,
      outputTokens: usage?.completion_tokens ?? 0,
      latencyMs: Date.now() - start,
      model: this.model,
      provider: this.name,
    }
  }
}
