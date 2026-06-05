import { createAdminClient } from '@/lib/supabase/admin'
import type { QAReviewStatus } from '@/types'

export interface QAResult {
  questionDbId: string
  questionId: string
  status: QAReviewStatus
  issues: Array<{ type: string; description: string; severity: QAReviewStatus }>
}

export interface QAReport {
  batchId: string
  total: number
  pass: number
  review: number
  fail: number
  results: QAResult[]
}

const UNCERTAIN_WORDS = ['probably', 'maybe', 'conventionally', 'perhaps', 'possibly']

function checkBrokenMath(text: string): boolean {
  if (!text) return false
  // Incomplete LaTeX: backslash followed by letters but no closing brace when { opened
  if (/\\[a-zA-Z]+\{[^}]*$/.test(text)) return true
  // Lone backslash at end
  if (/\\$/.test(text)) return true
  // Unicode replacement character
  if (/�/.test(text)) return true
  return false
}

function checkBrokenChemistry(text: string): boolean {
  if (!text) return false
  // Unbalanced subscript/superscript markers
  if (/[A-Z][a-z]?\d+[A-Z]/.test(text) && /[_^]\{[^}]*$/.test(text)) return true
  return false
}

function checkUncertainLanguage(text: string): boolean {
  if (!text) return false
  const lower = text.toLowerCase()
  return UNCERTAIN_WORDS.some(word => lower.includes(word))
}

export async function runQAOnBatch(batchId: string): Promise<QAReport> {
  const supabase = createAdminClient()

  // Load all questions with their options for this batch
  const { data: questions, error } = await supabase
    .from('extracted_questions')
    .select('*, question_options(*)')
    .eq('batch_id', batchId)
    .eq('status', 'pending')
    .order('question_number', { ascending: true })

  if (error) throw new Error(`Failed to load questions: ${error.message}`)
  if (!questions?.length) return { batchId, total: 0, pass: 0, review: 0, fail: 0, results: [] }

  const results: QAResult[] = []
  let pass = 0, review = 0, fail = 0

  // Pre-compute batch-level checks
  const questionTexts = new Map<string, number>() // text -> count
  const questionNumbers: number[] = []

  for (const q of questions) {
    if (q.question_text) {
      const normalized = q.question_text.trim().toLowerCase()
      questionTexts.set(normalized, (questionTexts.get(normalized) ?? 0) + 1)
    }
    if (q.question_number) questionNumbers.push(q.question_number)
  }

  // Find number gaps
  const sortedNums = [...questionNumbers].sort((a, b) => a - b)
  const gapNums = new Set<number>()
  for (let i = 1; i < sortedNums.length; i++) {
    if (sortedNums[i] - sortedNums[i - 1] > 1) {
      gapNums.add(sortedNums[i - 1])
      gapNums.add(sortedNums[i])
    }
  }

  // Find duplicates
  const duplicateTexts = new Set(
    [...questionTexts.entries()].filter(([, count]) => count > 1).map(([text]) => text)
  )

  for (const q of questions) {
    const issues: QAResult['issues'] = []

    // Build options map from joined question_options
    const opts = (q.question_options ?? []) as Array<{ option_key: string; option_text: string | null }>
    const optionsMap: Record<string, string> = {}
    for (const opt of opts) {
      optionsMap[opt.option_key] = opt.option_text ?? ''
    }

    // Rule 1: low confidence
    if ((q.confidence_score ?? 0) < 0.90) {
      issues.push({
        type: 'low_confidence',
        description: `Confidence score ${q.confidence_score} is below threshold 0.90`,
        severity: (q.confidence_score ?? 0) < 0.5 ? 'FAIL' : 'REVIEW',
      })
    }

    // Rule 2: empty options
    for (const key of ['A', 'B', 'C', 'D']) {
      if (!optionsMap[key]) {
        issues.push({
          type: 'empty_option',
          description: `Option ${key} is empty or missing`,
          severity: 'REVIEW',
        })
      }
    }

    // Rule 3: missing answer
    if (!q.correct_answer) {
      issues.push({ type: 'missing_answer', description: 'correct_answer is empty', severity: 'REVIEW' })
    }

    // Rule 4: answer_text mismatch
    if (q.correct_answer && q.answer_text) {
      const expectedText = optionsMap[q.correct_answer] ?? ''
      if (expectedText && q.answer_text.trim() !== expectedText.trim()) {
        issues.push({
          type: 'answer_text_mismatch',
          description: `answer_text "${q.answer_text}" doesn't match option ${q.correct_answer}: "${expectedText}"`,
          severity: 'REVIEW',
        })
      }
    }

    // Rule 5: empty explanation
    if (!q.explanation) {
      issues.push({ type: 'empty_explanation', description: 'Explanation is empty', severity: 'REVIEW' })
    }

    // Rule 6: broken math
    const allTexts = [q.question_text ?? '', ...Object.values(optionsMap), q.explanation ?? '']
    if (allTexts.some(checkBrokenMath)) {
      issues.push({ type: 'broken_math', description: 'Possible broken mathematical notation detected', severity: 'REVIEW' })
    }

    // Rule 7: broken chemistry
    if (allTexts.some(checkBrokenChemistry)) {
      issues.push({ type: 'broken_chemistry', description: 'Possible broken chemistry notation detected', severity: 'REVIEW' })
    }

    // Rule 8: duplicate options
    const optionValues = Object.values(optionsMap).filter(Boolean)
    const uniqueValues = new Set(optionValues)
    if (optionValues.length > 0 && uniqueValues.size < optionValues.length) {
      issues.push({ type: 'duplicate_options', description: 'Two or more options have identical text', severity: 'REVIEW' })
    }

    // Rule 9: question number gap
    if (q.question_number && gapNums.has(q.question_number)) {
      issues.push({ type: 'question_number_gap', description: `Question number gap near Q${q.question_number}`, severity: 'REVIEW' })
    }

    // Rule 10: duplicate question
    if (q.question_text && duplicateTexts.has(q.question_text.trim().toLowerCase())) {
      issues.push({ type: 'duplicate_question', description: 'Same question text appears more than once in this batch', severity: 'REVIEW' })
    }

    // Rule 11: uncertain language
    const combinedText = allTexts.join(' ')
    if (checkUncertainLanguage(combinedText)) {
      const found = UNCERTAIN_WORDS.filter(w => combinedText.toLowerCase().includes(w))
      issues.push({
        type: 'uncertain_language',
        description: `Uncertain language detected: ${found.join(', ')}`,
        severity: 'REVIEW',
      })
    }

    // Rule 12: missing question text (FAIL)
    if (!q.question_text) {
      issues.push({ type: 'missing_question_text', description: 'question_text is empty', severity: 'FAIL' })
    }

    // Determine final status
    const hasFail = issues.some(i => i.severity === 'FAIL')
    const hasReview = issues.some(i => i.severity === 'REVIEW')
    const status: QAReviewStatus = hasFail ? 'FAIL' : hasReview ? 'REVIEW' : 'PASS'

    if (status === 'PASS') pass++
    else if (status === 'REVIEW') review++
    else fail++

    // Update question
    await supabase.from('extracted_questions').update({
      needs_review: status !== 'PASS',
      review_reasons: issues.map(i => i.type),
      status: status === 'PASS' ? 'pending' : 'needs_review',
    }).eq('id', q.id)

    // Insert qa_issues
    if (issues.length > 0) {
      await supabase.from('qa_issues').insert(
        issues.map(issue => ({
          batch_id: batchId,
          question_id: q.id,
          issue_type: issue.type,
          issue_description: issue.description,
          severity: issue.severity,
          resolved: false,
        }))
      )
    }

    results.push({ questionDbId: q.id, questionId: q.question_id, status, issues })
  }

  // Update batch QA counts
  await supabase.from('ingestion_batches').update({
    qa_pass_count: pass,
    qa_review_count: review,
    qa_fail_count: fail,
    status: 'layer2',
  }).eq('id', batchId)

  return { batchId, total: questions.length, pass, review, fail, results }
}
