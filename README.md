# Aero-Twin: Urban Air Quality Assistant

A GenAI-powered bio-dosage and micro-climate decision engine built with **Next.js 16 (App Router)**, **TypeScript**, and the official **Google Gen AI SDK (`@google/genai`)**, deployed on **Firebase App Hosting (Cloud Run + Node.js 22 LTS)**.

## Problem Statement Alignment

> *"Create a GenAI-powered assistant that helps families and communities navigate severe winter smog and urban air pollution. The application should suggest low-emission daily routines, indoor air quality hacks, and sustainable alternatives tailored to their location and lifestyle, while clearly explaining the direct impact of their choices."*

- **Low-Emission Daily Routines:** Diurnal thermal-inversion scheduling (`13:00–16:00` boundary-layer dispersion window) and green-corridor commute routing.
- **Indoor Air Quality (IAQ) Hacks:** Single-zone mass-balance air exchange (`ACH`) optimization, MERV-13 Corsi-Rosenthal filtration sizing, and **Gemini 2.5 Flash** multimodal visual audits for window gaps, stoves, and filters.
- **Sustainable Alternatives:** Induction cooking transitions, neighborhood EV carpools, and bulk-delivery pooling via the **Community Micro-Grid**.
- **Interactive Choice-Impact Simulator:** Families toggle recommended interventions in real time to observe exact reductions in indoor PM2.5 (μg/m³), daily cigarette-equivalence, CO₂e, and NOₓ.

## System Architecture

    Next.js 16 App Router (WCAG 2.2 AAA UI + Pure SVG Spatial/Inversion UI)
                                    |
                    HTTPS + OWASP CSP/HSTS/COOP Headers
                                    v
    API Layer (/api/generate-plan, /api/vision-audit, /api/environment)
      * Shared Sliding-Window Rate Limiter + Prompt-Injection & Magic Guard
      * Bounded TTL LRU Edge Cache
                   |                                   |
                   v                                   v
    Single-Zone Mass-Balance IAQ         Google Gen AI SDK (@google/genai)
    & Berkeley Earth Bio-Dosage            * Gemini 2.5 Pro (Causal Plan)
    Physics Engine                         * Gemini 2.5 Flash (Vision)

## Quick Start & Verification

    npm install
    cp .env.example .env.local   # Configure GEMINI_API_KEY and GOOGLE_MAPS_API_KEY
    npm test -- --coverage       # Runs unit, API, security, and accessibility suites
    npm run build                # Verifies Next.js 16 production build
