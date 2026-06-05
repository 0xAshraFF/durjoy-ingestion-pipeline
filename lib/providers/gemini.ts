import { GoogleGenerativeAI, HarmCategory, HarmBlockThreshold } from '@google/generative-ai'
import type { AIProvider, ProviderRequest, ProviderResponse, ProviderCostConfig } from './types'

const SAFETY_SETTINGS = [
  { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_NONE },
  { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_NONE },
  { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_NONE },
  { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_NONE },
]

export class GeminiProvider implements AIProvider {
  name = 'gemini'
  model: string
  costConfig: ProviderCostConfig

  private client: GoogleGenerativeAI

  constructor(model = 'gemini-2.0-flash') {
    this.model = model
    this.client = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!)
    // Gemini 2.0 Flash pricing (per 1k tokens)
    this.costConfig = { inputCostPer1kTokens: 0.000075, outputCostPer1kTokens: 0.0003 }
  }

  async complete(request: ProviderRequest): Promise<ProviderResponse> {
    const start = Date.now()
    const genModel = this.client.getGenerativeModel({
      model: this.model,
      safetySettings: SAFETY_SETTINGS,
      generationConfig: {
        temperature: request.temperature ?? 0.1,
        maxOutputTokens: request.maxTokens ?? 8192,
        responseMimeType: request.responseFormat === 'json' ? 'application/json' : 'text/plain',
      },
    })

    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = []

    if (request.systemPrompt) {
      parts.push({ text: request.systemPrompt })
    }

    for (const msg of request.messages) {
      parts.push({ text: msg.content })
    }

    for (const img of request.images ?? []) {
      parts.push({ inlineData: { mimeType: img.mimeType, data: img.base64 } })
    }

    const result = await genModel.generateContent(parts)
    const response = result.response
    const content = response.text()
    const usage = response.usageMetadata

    const inputTokens = usage?.promptTokenCount ?? 0
    const outputTokens = usage?.candidatesTokenCount ?? 0

    return {
      content,
      inputTokens,
      outputTokens,
      latencyMs: Date.now() - start,
      model: this.model,
      provider: this.name,
    }
  }
}
