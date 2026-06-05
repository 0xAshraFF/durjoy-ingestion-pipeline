# Durjoy Ingestion Engine — Production Technical Spec

## 1. Purpose

Durjoy Ingestion Engine is a private internal tool for converting scanned admission question PDFs, images, and textbook PDFs into production-ready structured data.

It supports two modes:

1. MCQ Mode
2. Concept/Textbook Mode

The tool must not be student-facing.

---

## 2. Core Principle

Never build the student app before trusted data exists.

The ingestion engine creates the source of truth.

Final approved output:

- Layer 1 JSON: factual extracted MCQ data
- Layer 2 JSON: classified learning metadata
- Concept JSON: textbook-derived concept source
- Versioned snapshots
- Optional Supabase import

---

## 3. Repository

Repo name: `durjoy-ingestion`

This should be separate from the student product repo.

Reason:
- Internal security
- Different deployment needs
- Different users
- Easier API/provider testing
- Prevent ingestion tools from leaking into production app

---

## 4. Recommended Stack

**Frontend:**
- Next.js
- TypeScript
- Tailwind
- shadcn/ui

**Backend:**
- Next.js API routes or FastAPI
- TypeScript preferred if using Next full-stack

**Database:**
- Supabase Postgres

**Storage:**
- Supabase Storage for uploaded PDFs/images
- Local dev storage allowed

**Queue:**
- Initial: database job queue
- Later: BullMQ / Redis if needed

**AI Providers:**
- Gemini Flash Vision
- Gemini Pro fallback
- Claude fallback
- OpenAI fallback
- DeepSeek for text classification/QA

---

## 5. Main Workflow

```
PDF/Image Upload
↓
Create ingestion batch
↓
Split PDF into page images
↓
Run Layer 1 extraction per page
↓
Merge questions
↓
Run QA validation
↓
Send low-confidence items to review queue
↓
Approve/fix questions
↓
Run Layer 2 classification
↓
Approve/fix classification
↓
Export versioned JSON
↓
Optional Supabase import
```

---

## 6. Modes

### 6.1 MCQ Mode

Used for admission question books.

Input:
- PDF
- Scanned PDF
- Image batch

Output:
- Layer 1 JSON
- QA report
- Layer 2 JSON

### 6.2 Concept/Textbook Mode

Used for textbook PDFs.

Input:
- Textbook PDF

Output:
- Concept source JSON

Concept output includes:
- Subject
- Chapter
- Topic
- Subtopic
- Definitions
- Formulas
- Important facts
- Diagrams description
- Common traps
- Related MCQ concepts
- Concept IDs

---

## 7. Layer 1 JSON Schema

Layer 1 is the factual extraction layer.

Rules:
- Do not classify.
- Do not correct the book.
- Do not use outside knowledge.
- If printed answer seems wrong, keep printed answer and flag `possible_source_error=true`.

Schema:

```json
{
  "question_id": "med_2023_24_set01_q001",
  "set_id": "med_2023_24_set01",
  "exam_track": "medical",
  "source_type": "pdf",
  "source_page": 1,
  "source_question_number": 1,
  "question_number": 1,
  "language": "bn",
  "question_text": "",
  "options": {
    "A": "",
    "B": "",
    "C": "",
    "D": ""
  },
  "correct_answer": "",
  "answer_text": "",
  "explanation": "",
  "confidence_score": 0.95,
  "needs_review": false,
  "review_reasons": [],
  "possible_source_error": false,
  "version": 1
}
```

---

## 8. Layer 2 JSON Schema

Layer 2 is the learning intelligence layer.

Schema:

```json
{
  "question_id": "med_2023_24_set01_q001",
  "subject": "Physics",
  "chapter": "Mechanics",
  "topic": "Work, Energy and Power",
  "subtopic": "Elastic Potential Energy",
  "difficulty": "Easy",
  "concept_id": "phy_mechanics_elastic_potential_energy",
  "concept_name": "Elastic Potential Energy",
  "question_type": "MCQ",
  "is_calculation": false,
  "is_theory": true,
  "has_formula": true,
  "has_diagram": false,
  "bloom_level": "Remember",
  "tags": [
    "physics",
    "mechanics",
    "spring",
    "potential-energy"
  ],
  "exam_relevance": "High",
  "frequency_score": 0,
  "appeared_years": [],
  "repeat_count": 0,
  "classification_confidence": 0.95,
  "version": 1
}
```

---

## 9. Concept JSON Schema

For textbook extraction.

```json
{
  "concept_id": "bio_cell_cell_membrane",
  "subject": "Biology",
  "chapter": "Cell Biology",
  "topic": "Cell Membrane",
  "subtopic": "Membrane Transport",
  "definition": "",
  "summary": "",
  "important_facts": [],
  "formulas": [],
  "diagrams": [],
  "common_mistakes": [],
  "related_question_ids": [],
  "exam_importance": "High",
  "source_type": "pdf",
  "source_page_start": 12,
  "source_page_end": 14,
  "confidence_score": 0.92,
  "needs_review": false,
  "version": 1
}
```

---

## 10. QA Validation Rules

Automatically flag review if:

- `confidence_score < 0.90`
- Any option is empty
- Answer is missing
- `answer_text` does not match selected option
- Explanation is empty
- Math notation looks broken
- Chemical notation looks broken
- Duplicate options exist
- Question number gap exists
- Same question appears twice
- Model added external knowledge
- Model says "probably", "maybe", or "conventionally"
- Printed answer conflicts with explanation

Review status: `PASS` | `REVIEW` | `FAIL`

---

## 11. Required UI

Yes, a UI is required.

Minimal pages:

1. Login
2. Batch upload
3. Batch dashboard
4. Page/job status
5. Extracted question list
6. Question detail review
7. QA issue queue
8. Layer 2 classification review
9. Export JSON
10. Provider/cost dashboard

UI does not need to be beautiful. It must be reliable.

---

## 12. API Endpoints

**Auth:**
```
POST /api/auth/login
POST /api/auth/logout
```

**Batches:**
```
POST   /api/batches
GET    /api/batches
GET    /api/batches/:batchId
DELETE /api/batches/:batchId
```

**Upload:**
```
POST /api/uploads/pdf
POST /api/uploads/images
```

**Processing:**
```
POST /api/batches/:batchId/split-pages
POST /api/batches/:batchId/extract-layer1
POST /api/batches/:batchId/run-qa
POST /api/batches/:batchId/generate-layer2
POST /api/batches/:batchId/extract-concepts
```

**Questions:**
```
GET   /api/batches/:batchId/questions
GET   /api/questions/:questionId
PATCH /api/questions/:questionId
POST  /api/questions/:questionId/approve
POST  /api/questions/:questionId/reject
POST  /api/questions/:questionId/retry
```

**QA:**
```
GET  /api/batches/:batchId/qa-issues
POST /api/qa/:issueId/resolve
```

**Export:**
```
GET  /api/batches/:batchId/export/layer1
GET  /api/batches/:batchId/export/layer2
GET  /api/batches/:batchId/export/concepts
POST /api/batches/:batchId/import-to-supabase
```

**Providers:**
```
GET   /api/providers
PATCH /api/providers/:providerId
GET   /api/costs
GET   /api/costs/:batchId
```

---

## 13. Database Tables

Required tables:

- `ingestion_batches`
- `uploaded_files`
- `source_pages`
- `extracted_questions`
- `question_options`
- `question_enrichments`
- `concepts`
- `qa_issues`
- `ai_provider_runs`
- `exports`
- `import_jobs`
- `audit_logs`

---

## 14. Cost Tracking

Every AI call must log:

- `provider`
- `model`
- `input_tokens`
- `output_tokens`
- `estimated_cost`
- `latency_ms`
- `status`
- `retry_count`
- `batch_id`
- `page_id`
- `question_id` (if applicable)

This is non-negotiable.

---

## 15. Provider Strategy

| Task | Default | Fallback |
|---|---|---|
| Layer 1 extraction | Gemini Flash Vision | Gemini Pro → Claude |
| QA | Gemini Flash | DeepSeek |
| Layer 2 classification | DeepSeek | Gemini Flash |
| Concept extraction | Gemini Flash | — |

Never hardcode one provider. Use provider abstraction.

---

## 16. Processing Strategy

Do not process the whole book blindly.

Production-safe process:

1. Upload scanned PDF
2. Process first 10 pages
3. Review extraction
4. Process one full set
5. Review QA percentage
6. Process remaining sets
7. Export versioned JSON

---

## 17. Versioning

Every question, enrichment, and concept must have `version`.

If a question is edited:
- Keep old version
- Create new version
- Log editor
- Log timestamp
- Log reason

---

## 18. Security

Internal tool only.

Requirements:

- Admin login
- No public signup
- API keys stored in environment variables
- Never expose provider keys to frontend
- Audit log every edit
- Supabase RLS enabled
- File access restricted
- Exports restricted to admin

---

## 19. Final Success Criteria

The ingestion engine is successful when:

- It can process one scanned PDF set of 100 questions
- It extracts 90%+ usable questions
- QA catches dangerous issues
- Low confidence questions appear in review queue
- Approved Layer 1 and Layer 2 JSON can be exported
- Cost per batch is visible
- No data needs to be deleted/restarted after testing
