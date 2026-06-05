# Durjoy Ingestion Engine — Claude Code Brief

## What This Is

An internal-only admin tool for converting scanned admission question PDFs and textbook PDFs into structured, production-ready JSON data. This is the source-of-truth pipeline that must exist before any student-facing product is built.

**Non-negotiable principle:** Never build the student app before trusted data exists.

---

## Stack

| Layer | Choice |
|---|---|
| Frontend | Next.js + TypeScript + Tailwind + shadcn/ui |
| Backend | Next.js API routes (TypeScript full-stack preferred) |
| Database | Supabase Postgres |
| Storage | Supabase Storage (local dev: local filesystem) |
| Queue | DB job queue initially; BullMQ/Redis later if needed |
| AI | See Provider Strategy below |

---

## Two Modes

### 1. MCQ Mode
- Input: scanned PDF, image batch
- Output: Layer 1 JSON → QA report → Layer 2 JSON

### 2. Concept/Textbook Mode
- Input: textbook PDF
- Output: Concept JSON

---

## Output Schemas

### Layer 1 JSON (factual extraction — no classification, no corrections)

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
  "options": { "A": "", "B": "", "C": "", "D": "" },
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

**Layer 1 rules (hard):**
- Do not classify
- Do not correct the book
- Do not use outside knowledge
- If printed answer seems wrong: keep it, set `possible_source_error: true`

### Layer 2 JSON (learning intelligence — classification only)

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
  "tags": ["physics", "mechanics", "spring", "potential-energy"],
  "exam_relevance": "High",
  "frequency_score": 0,
  "appeared_years": [],
  "repeat_count": 0,
  "classification_confidence": 0.95,
  "version": 1
}
```

### Concept JSON (textbook extraction)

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

## Provider Strategy

| Task | Default | Fallback |
|---|---|---|
| Layer 1 extraction | Gemini Flash Vision | Gemini Pro → Claude |
| QA | Gemini Flash | DeepSeek |
| Layer 2 classification | DeepSeek | Gemini Flash |
| Concept extraction | Gemini Flash | — |

**Never hardcode a single provider.** Always use the provider abstraction layer.

---

## Cost Tracking (non-negotiable)

Every AI call must log: `provider`, `model`, `input_tokens`, `output_tokens`, `estimated_cost`, `latency_ms`, `status`, `retry_count`, `batch_id`, `page_id`, `question_id`.

Table: `ai_provider_runs`

---

## QA Auto-Flag Rules

Flag `needs_review: true` if any of:
- `confidence_score < 0.90`
- Any option is empty
- Answer is missing
- `answer_text` doesn't match selected option
- Explanation is empty
- Math or chemical notation looks broken
- Duplicate options exist
- Question number gap exists
- Duplicate question detected
- Model added external knowledge
- Model output contains "probably", "maybe", or "conventionally"
- Printed answer conflicts with explanation

Review statuses: `PASS` | `REVIEW` | `FAIL`

---

## Database Tables

`ingestion_batches` · `uploaded_files` · `source_pages` · `extracted_questions` · `question_options` · `question_enrichments` · `concepts` · `qa_issues` · `ai_provider_runs` · `exports` · `import_jobs` · `audit_logs`

---

## Versioning

Every question, enrichment, and concept has a `version` field. On edit: keep old version, create new version, log editor + timestamp + reason.

---

## Security Constraints

- Admin login only — no public signup
- All API keys in environment variables, never exposed to frontend
- Supabase RLS enabled on all tables
- Audit log every edit (`audit_logs` table)
- File access and exports restricted to admin

---

## UI Pages Required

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

---

## Processing Workflow

```
Upload PDF/images
→ Create ingestion batch
→ Split PDF into page images
→ Layer 1 extraction per page
→ Merge questions
→ QA validation
→ Low-confidence → review queue
→ Approve/fix questions
→ Layer 2 classification
→ Approve/fix classification
→ Export versioned JSON
→ Optional: import to Supabase
```

**Production-safe rollout:** Process first 10 pages → review → one full set → review QA % → remaining sets → export.

---

## Success Criteria

- Processes one scanned PDF set of 100 questions
- Extracts 90%+ usable questions
- QA catches dangerous issues
- Low-confidence questions surface in review queue
- Layer 1 + Layer 2 JSON exportable after approval
- Cost per batch visible
- No data needs to be deleted or restarted after testing
