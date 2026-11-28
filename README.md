# Aero-Twin: Urban Air Quality Assistant

A GenAI-powered bio-dosage, micro-climate, and conversational advisory platform built with **Next.js 16 (App Router)**, **TypeScript**, and the official **Google Gen AI SDK (`@google/genai`)**, deployed on **Firebase App Hosting (Cloud Run + Node.js 22 LTS)**.

## Problem Statement Alignment

> *"Create a GenAI-powered assistant that helps families and communities navigate severe winter smog and urban air pollution. The application should suggest low-emission daily routines, indoor air quality hacks, and sustainable alternatives tailored to their location and lifestyle, while clearly explaining the direct impact of their choices."*

- **Low-Emission Daily Routines:** Diurnal thermal-inversion scheduling (`13:30–16:00` boundary-layer dispersion window) and vegetative green-corridor commute routing.
- **Indoor Air Quality (IAQ) Hacks:** Single-zone mass-balance air exchange (`ACH`) optimization, MERV-13 Corsi-Rosenthal filtration sizing, and **Gemini 2.5 Flash** multimodal visual audits for window gaps, stoves, and HEPA filters.
- **Sustainable Alternatives:** Induction clean-cooking transitions, neighborhood EV carpools, and bulk-delivery consolidation via the **Community Micro-Grid** (`Cloud Firestore` repository with deterministic fallback).
- **Interactive Choice-Impact Simulator, Clipboard Export & Conversational Advisor:** Families toggle recommended interventions to view live daily, 7-day, and 30-day reductions in indoor PM2.5, cigarette-equivalence, CO2e, and NOx, export their checklist, and ask follow-up questions to the context-grounded **Gemini 2.5 Flash** advisor.

## API Architecture

| Endpoint | Method | Model / Engine | Security & Performance Controls |
| :--- | :---: | :--- | :--- |
| `/api/generate-plan` | `POST` | Gemini 2.5 Pro + Mass-Balance Physics | Zod validation, prompt sanitizer, TTL LRU cache, rate limiter |
| `/api/assistant-chat` | `POST` | Gemini 2.5 Flash Conversational Advisor | Context-grounded JSON schema, CSRF & payload guards |
| `/api/vision-audit` | `POST` | Gemini 2.5 Flash Multimodal Vision | Binary magic-byte signature check (`JPEG`/`PNG`/`WebP`), 3.4 MB cap |
| `/api/environment` | `GET` | Google Maps Air Quality + Geocoding | Deterministic winter-smog baseline fallback, 4s timeout |
| `/api/community` | `GET` / `POST` | Cloud Firestore REST Repository | Input sanitization, bounded 50-item store, rate limiter |

## Accessibility & Security Standards

- **WCAG 2.2 AAA:** Keyboard skip-to-content link, `prefers-reduced-motion` support, `:focus-visible` indicators, `aria-live` status regions, `role="log"` chat history, and an accessible 24-hour tabular data breakdown alongside the SVG inversion chart.
- **Defense-in-Depth:** Google Cloud Secret Manager (`apphosting.yaml`), `Sec-Fetch-Site` cross-site CSRF blocking, `413` payload limits, and OWASP CSP/HSTS/COOP/CORP headers (`next.config.ts`).

## Verification (100.00% Coverage)

    npx tsc --noEmit         # Zero TypeScript errors
    npm test -- --coverage   # 9 suites, 41 tests — 100% Statements, Branches, Functions, Lines
    npm run build            # Next.js 16 production build
