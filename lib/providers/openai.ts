import OpenAI from 'openai'
import type { AIProvider, ProviderRequest, ProviderResponse, ProviderCostConfig } from './types'

export class OpenAIProvider implements AIProvider {
  name = 'openai'
  model: string
  costConfig: ProviderCostConfig

  private client: OpenAI

  constructor(model = 'gpt-4o-mini') {
    this.model = model
    this.client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
    // gpt-4o-mini pricing
    this.costConfig = { inputCostPer1kTokens: 0.00015, outputCostPer1kTokens: 0.0006 }
  }

  async complete(request: ProviderRequest): Promise<ProviderResponse> {
    const start = Date.now()

    const messages: OpenAI.ChatCompletionMessageParam[] = []

    if (request.systemPrompt) {
      messages.push({ role: 'system', content: request.systemPrompt })
    }

    for (const msg of request.messages) {
      if (msg.role === 'user' && request.images?.length) {
        const content: OpenAI.ChatCompletionContentPart[] = [{ type: 'text', text: msg.content }]
        for (const img of request.images) {
          content.push({
            type: 'image_url',
            image_url: { url: `data:${img.mimeType};base64,${img.base64}` },
          })
        }
        messages.push({ role: 'user', content })
      } else {
        messages.push({ role: msg.role as 'user' | 'assistant' | 'system', content: msg.content })
      }
    }

    const completion = await this.client.chat.completions.create({
      model: this.model,
      messages,
      max_tokens: request.maxTokens ?? 8192,
      temperature: request.temperature ?? 0.1,
      response_format: request.responseFormat === 'json' ? { type: 'json_object' } : { type: 'text' },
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
