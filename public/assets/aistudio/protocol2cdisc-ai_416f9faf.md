# Google AI Studio Build Prompt: Protocol2CDISC AI (`NEST3-PS-03`)

**Target Repository:** `Protocol2CDISC-AI`  
**Project Name:** **Protocol2CDISC AI** — *Digital Protocol to CRF & SDTM*  
**Hackathon Track:** Novartis NEST 3.0 (`NEST3-PS-03`) / Hack On-Line 2027  
**Mode:** Connected Digital Data Flow (DDF) · Rule-Backed CDISC Validation · 5-Persona Human Sign-Off  

---

## Copy-Paste Prompt for Google AI Studio

> **Role:** You are a senior full-stack, clinical data standards (CDISC USDM / CDASH / SDTM), and knowledge-graph/AI engineer. Build **Protocol2CDISC AI**, a complete, runnable web prototype for **NEST3-PS-03: CDO: AI-Powered Study Build from Digital Protocol to CRF and SDTM**, structured cleanly for the repository `Protocol2CDISC-AI`.
>
> ### 1. Core Objective
> Build a minimal-click **Digital Data Flow (DDF)** workbench that ingests machine-readable Digital Protocols (**CDISC USDM v4 JSON** alongside **ICH M11 Word `.docx`** documents) and the **Mock Clinical Standards Global Library (v1.1 — 7 `.xlsx` workbooks)** to generate reviewable, CDISC-compliant **eCRF Specifications, Study Collation Lists (`Visits` & `Form_by_Visit`), Edit Checks (with pass/fail tests), SDTM Trial Design Domains & Value-Level Metadata, DTAs, and DMPs**—with **full bidirectional Study Knowledge Graph lineage** and **5 CDO persona review views**.
>
> ### 2. Non-Negotiable Guardrails
> - **Rule-Based vs. AI Split:** Use deterministic rules (`Pydantic`, JSON Schema, `OpenPyXL`, `python-docx`, CDISC Controlled Terminology checks) for parsing, structure, codelists, and exports; use AI/embeddings (`SapBERT` / structured-output LLM) **only** for semantic matching, drafting `New` items, plain-language DTA/DMP text, and cited `Ask AI` answers.
> - **Proposed Match-Score Cut-Offs:** Explicitly label match thresholds as **proposed**: **`Reused ≥ 0.85`**, **`Modified 0.60–0.84`**, **`New < 0.60`**.
> - **4 Mandatory Error Controls (Between AI & Final Export):**
>   1. **Schema Checks:** `Pydantic` & JSON Schema validate USDM v4 inputs, graph nodes, and `.xlsx` outputs.
>   2. **CDISC Terminology:** Deterministic rules verify CDASH, SDTM, and CDISC Controlled Terminology codelists.
>   3. **Source Citations:** Every generated field, edit check, and `Ask AI` answer cites its exact **USDM node ID** and **ICH M11 section**.
>   4. **Human Approval:** All AI outputs are drafts; CDO experts must **`Accept`**, **`Edit`**, or **`Reject`** before export.
> - **Synthetic / Sample Data First:** Include realistic sample/synthetic **USDM v4 JSON** (`CARD-501 v1.0` & `v2.0`, `DIAB-401`, `PROS-302`, `MAL-203`), **ICH M11 Word** sample, and **7 Global Library `.xlsx` templates** so the app works immediately out of the box.
>
> ### 3. Seven-Stage End-to-End Pipeline
> 1. **Inputs:** USDM v4 JSON + ICH M11 Word (`.docx`) + 7 Global Library `.xlsx` workbooks (`eCRF`, `DTA`, `Edit Check`, `DMP`, `Report List`, `CDASH`, `SDTM`).
> 2. **Parsing:** Extract Schedule of Activities (SoA), visits, encounters, timings, endpoints, eligibility rules, biomedical concepts, and M11 narrative text.
> 3. **Study Knowledge Graph:** Link protocol nodes, Global Library items, and downstream outputs with bidirectional lineage IDs (`EP-01 → ACT-17 → VS_FORM → EC-04 → SDTM`).
> 4. **AI Matching:** Semantic similarity + deterministic rules compute Match Score (`0.85` / `0.60` proposed cut-offs) and tag **`Reused` / `Modified` / `New`** (e.g., novel C-peptide biomarker in `DIAB-401` flagged `New`).
> 5. **Validation:** Schema checks, CDISC terminology validation, and source-citation verification.
> 6. **Human Review:** **5 CDO Persona Views** (`CDM`, `Medical`, `Monitor`, `Stats`, `Leads`) with `Accept / Edit / Reject` controls.
> 7. **Study Outputs:** Exportable `.xlsx` / `.json` for **eCRF Specification**, **Collation List (`Visits` & `Form_by_Visit`)**, **Edit Checks (with pass/fail test cases)**, **SDTM metadata**, **DTA**, **DMP**, and **Amendment Diff**.
>
> ### 4. Tech Stack
> - **Frontend:** React (Vite + TypeScript or JavaScript), Tailwind CSS, interactive Knowledge Graph viewer (SVG/`ReactFlow`), `Lucide` icons.
> - **Backend:** Python 3.12 + FastAPI + Pydantic v2 + `NetworkX` (with SQLite/PostgreSQL persistence).
> - **Document & Library Parsers:** `python-docx` (ICH M11), `openpyxl` / `pandas` (7 Global Library `.xlsx` + Collation List export).
> - **AI / Matching:** `sentence-transformers` / cosine similarity + structured-output LLM client (with deterministic fallback for offline/demo mode).
> - **Testing:** `pytest` evaluation suite.
>
> ### 5. UI Layout & 5-Persona CDO Workbench
> Include a top header: **`Protocol2CDISC AI · Digital Data Flow (DDF) Workbench · 5-Persona CDO Review`**, Study Selector (`CARD-501 v1.0`, `DIAB-401`, `PROS-302`, `MAL-203`), **Persona Switcher (`CDM | Medical | Monitor | Stats | Leads`)**, and **5 interactive tabs**:
> 1. **Study Knowledge Graph & Lineage:** Interactive node-link view tracing `Protocol Endpoint / SoA → Activity → eCRF Form → Edit Check → SDTM Domain` with clickable USDM & ICH M11 citations.
> 2. **Library Match & Human Review Queue:** Table showing Match Score, tag (`Reused ≥0.85` | `Modified 0.60–0.84` | `New <0.60`), USDM/M11 citation, CDISC validation badge, and **`Accept` / `Edit` / `Reject`** controls.
> 3. **MVP Outputs & `.xlsx` Export:** Live preview + download of **eCRF Specification**, **Collation List (`Visits` & `Form_by_Visit`)**, **Edit Checks (with runnable pass/fail unit tests)**, and **SDTM Metadata**.
> 4. **Amendment Diff & What-If Simulator:** Compare `CARD-501 v1.0 → v2.0` to highlight impacted forms, edit checks, and SDTM mappings, plus a What-If protocol change estimator.
> 5. **Cited `Ask AI` Assistant:** Natural-language Q&A over the Study Knowledge Graph where every answer cites exact USDM node IDs and ICH M11 sections.
>
> ### 6. Prioritized MVP (`P0` Core vs. `P1` Stretch)
> - **P0 (Must-Have Core MVP — Ship First):**
>   - USDM v4 JSON + ICH M11 `.docx` + 7 Global Library `.xlsx` parsers
>   - Study Knowledge Graph + Match Score (`0.85` / `0.60` proposed cut-offs)
>   - 1-Study End-to-End MVP: **eCRF + Collation List + Edit Checks (with pass/fail tests) + SDTM + Lineage**
>   - 4 Error Controls + 5-Persona Human Sign-Off UI
> - **P1 (Stretch Layer-On):**
>   - Plain-language **DTA & DMP (KRIs/QTLs/CtQ)** generators
>   - `CARD-501 v1.0 → v2.0` amendment diff visualizer & What-If simulator
>   - Graph-grounded `Ask AI` Q&A with inline citations
>
> ### 7. Evaluation & Verification Suite (`pytest`)
> Write automated tests in `backend/tests/test_protocol2cdisc.py` covering:
> 1. **Collation List Match:** Compare generated `Visits` (`FolderOID`, `TargetDay`) & `Form_by_Visit` sheets against sample `PROS-302` & `MAL-203` references.
> 2. **Reuse Tag Agreement:** Verify `0.85` / `0.60` proposed cut-offs classify `Reused`, `Modified`, and `New` items deterministically.
> 3. **Schema & CDISC Pass:** Verify 100% of generated `.xlsx` and `.json` outputs pass Pydantic & CDISC CT checks.
> 4. **Lineage & Diff Recall:** Verify 100% USDM/M11 source citations and `CARD-501 v1.0 → v2.0` change detection.
>
> ### 8. Required Repository Structure (`Protocol2CDISC-AI`)
> ```text
> Protocol2CDISC-AI/
> ├── README.md
> ├── backend/
> │   ├── app/
> │   │   ├── main.py            # FastAPI entrypoint & CORS
> │   │   ├── schemas.py         # Pydantic v2 USDM, Graph, Match & CDISC schemas
> │   │   ├── seed.py            # Sample USDM v4 (CARD-501, DIAB-401, PROS-302, MAL-203), M11 & 7 Library .xlsx
> │   │   ├── parsers.py         # USDM JSON, ICH M11 python-docx & OpenPyXL Library parsers
> │   │   ├── graph_engine.py    # NetworkX Study Knowledge Graph & v1->v2 amendment diff
> │   │   ├── matcher.py         # Embeddings + rule-based Match Score (0.85 / 0.60)
> │   │   ├── generators.py      # eCRF, Collation List, Edit Checks (pass/fail), SDTM, DTA, DMP & .xlsx export
> │   │   ├── validators.py      # 4 Error Controls (Schema, CDISC CT, Citations, Approval Gate)
> │   │   └── routes.py          # REST API endpoints
> │   ├── tests/
> │   │   └── test_protocol2cdisc.py
> │   └── requirements.txt
> └── frontend/
>     ├── package.json
>     ├── src/
>     │   ├── App.tsx            # 5-Persona CDO Workbench
>     │   ├── api.ts
>     │   └── components/        # KnowledgeGraph, ReviewQueue, MvpOutputs, AmendmentDiff, AskAi
>     └── index.html
> ```
>
> Provide complete, runnable code with zero placeholders (`TODO` or `pass`), clear setup commands (`uvicorn` + `npm run dev` + `pytest`), and a 2-minute live demo walkthrough.
