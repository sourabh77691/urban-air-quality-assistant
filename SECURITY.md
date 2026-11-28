# Security Policy & Threat Model

## Defense-in-Depth Controls

1. **Secret Management:** `GEMINI_API_KEY` and `GOOGLE_MAPS_API_KEY` are injected exclusively at runtime via Google Cloud Secret Manager (`apphosting.yaml`) and never exposed to client bundles.
2. **Input & Prompt Sanitization:** All 5 API routes (`/api/generate-plan`, `/api/assistant-chat`, `/api/vision-audit`, `/api/environment`, `/api/community`) validate payloads with strict `Zod` schemas and strip control characters and prompt-injection delimiters (`sanitizeUserText`).
3. **Multimodal Binary Verification:** `/api/vision-audit` validates raw binary magic-byte headers (`FFD8FF` for JPEG, `89504E47` for PNG, `RIFF...WEBP` for WebP) and enforces a 3.4 MB decoded size ceiling.
4. **CSRF, Payload & Rate Guards:** `executeWithGuard` blocks cross-site `POST` requests (`Sec-Fetch-Site: cross-site` -> `403`), rejects oversized bodies (`413`), and enforces per-IP sliding-window rate limits (`429` with `Retry-After`).
5. **Production HTTP Headers:** `next.config.ts` enforces strict `Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Cross-Origin-Opener-Policy: same-origin`, and `Cross-Origin-Resource-Policy: same-origin`.
