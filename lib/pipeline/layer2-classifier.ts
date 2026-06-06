import { runWithFallback } from '@/lib/providers/run-with-fallback'
import { createAdminClient } from '@/lib/supabase/admin'
import type { Layer2Enrichment } from '@/types'
import type { AIModelSelection } from '@/lib/providers'

const SYSTEM_PROMPT = `You are an expert educational content classifier for Bangladeshi medical and engineering admission exams.

Your job: classify a given MCQ question with precise subject, chapter, topic, subtopic, and learning metadata.

Rules:
- Use standard academic taxonomy for Bangladeshi admission syllabi (medical/engineering/varsity)
- Be precise and consistent with subject/chapter naming
- Set difficulty based on bloom level and calculation complexity
- Return ONLY valid JSON. No markdown, no explanation.`

function buildClassificationPrompt(question: {
  question_id: string
  question_text: string
  options: Record<string, string>
  correct_answer: string
  answer_text: string
  explanation: string
  exam_track: string
}): string {
  return `Classify this MCQ question for a ${question.exam_track} admission exam.

Question: ${question.question_text}
Options:
  A: ${question.options.A ?? ''}
  B: ${question.options.B ?? ''}
  C: ${question.options.C ?? ''}
  D: ${question.options.D ?? ''}
Correct Answer: ${question.correct_answer}
Answer Text: ${question.answer_text}
Explanation: ${question.explanation}

Return a single JSON object with this exact schema:
{
  "question_id": "${question.question_id}",
  "subject": "<e.g. Physics, Chemistry, Biology, Mathematics, English>",
  "chapter": "<specific chapter name>",
  "topic": "<specific topic within chapter>",
  "subtopic": "<specific subtopic>",
  "difficulty": "<Easy|Medium|Hard>",
  "concept_id": "<snake_case_concept_identifier, e.g. phy_mechanics_newtons_laws>",
  "concept_name": "<human readable concept name>",
  "question_type": "MCQ",
  "is_calculation": <true if requires mathematical calculation>,
  "is_theory": <true if conceptual/theory based>,
  "has_formula": <true if a formula is involved>,
  "has_diagram": <true if a diagram would help>,
  "bloom_level": "<Remember|Understand|Apply|Analyze|Evaluate|Create>",
  "tags": ["<tag1>", "<tag2>"],
  "exam_relevance": "<Low|Medium|High>",
  "frequency_score": 0,
  "appeared_years": [],
  "repeat_count": 0,
  "classification_confidence": <0.0-1.0>,
  "version": 1
}`
}

export async function classifyLayer2(params: {
  batchId: string
  questionDbId: string
  questionId: string
  questionText: string
  options: Record<string, string>
  correctAnswer: string
  answerText: string
  explanation: string
  examTrack: string
  modelSelection?: AIModelSelection
}): Promise<Layer2Enrichment | null> {
  const supabase = createAdminClient()

  try {
    const { response } = await runWithFallback({
      task: 'layer2_classification',
      batchId: params.batchId,
      questionId: params.questionDbId,
      request: {
        systemPrompt: SYSTEM_PROMPT,
        messages: [{
          role: 'user',
          content: buildClassificationPrompt({
            question_id: params.questionId,
            question_text: params.questionText,
            options: params.options,
            correct_answer: params.correctAnswer,
            answer_text: params.answerText,
            explanation: params.explanation,
            exam_track: params.examTrack,
          }),
        }],
        responseFormat: 'json',
        temperature: 0.1,
        maxTokens: 2048,
      },
      modelSelection: params.modelSelection,
    })

    const cleaned = response.content.trim().replace(/^```json\n?/, '').replace(/\n?```$/, '')
    const enrichment: Layer2Enrichment = JSON.parse(cleaned)

    // Upsert enrichment
    const { error } = await supabase.from('question_enrichments').upsert({
      question_id: params.questionDbId,
      subject: enrichment.subject,
      chapter: enrichment.chapter,
      topic: enrichment.topic,
      subtopic: enrichment.subtopic,
      difficulty: enrichment.difficulty,
      concept_id: enrichment.concept_id,
      concept_name: enrichment.concept_name,
      question_type: 'MCQ',
      is_calculation: enrichment.is_calculation,
      is_theory: enrichment.is_theory,
      has_formula: enrichment.has_formula,
      has_diagram: enrichment.has_diagram,
      bloom_level: enrichment.bloom_level,
      tags: enrichment.tags,
      exam_relevance: enrichment.exam_relevance,
      frequency_score: 0,
      appeared_years: [],
      repeat_count: 0,
      classification_confidence: enrichment.classification_confidence,
      status: 'pending',
      version: 1,
    }, { onConflict: 'question_id' })

    if (error) throw new Error(`Failed to store enrichment: ${error.message}`)
    return enrichment

  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    await supabase.from('audit_logs').insert({
      action: 'layer2.classification_failed',
      entity_type: 'extracted_questions',
      entity_id: params.questionDbId,
      new_value: { error: msg },
    })
    return null
  }
}
