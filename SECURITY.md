# Security Architecture & Controls

1. **Secret Isolation:** `GEMINI_API_KEY` and `GOOGLE_MAPS_API_KEY` are stored exclusively in **Google Cloud Secret Manager** and injected at runtime via `apphosting.yaml`.
2. **Input & Prompt-Injection Defense (`src/domain/security/guard.ts`):** All user text is stripped of HTML tags, control bytes, and role-override delimiters (`system:`, `assistant:`, `ignore previous instructions`) and validated against strict **Zod** schemas.
3. **Multimodal Binary Magic-Byte Verification:** `/api/vision-audit` verifies binary file signatures (`JPEG`, `PNG`, `WebP`) and enforces decoded payload caps (`<= 3.4 MB`).
4. **Bounded Sliding-Window Rate Limiting:** Protects all API routes against abuse with automatic oldest-IP eviction.
5. **OWASP HTTP Headers (`next.config.ts`):** Enforces `Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Cross-Origin-Opener-Policy: same-origin`, and `Cross-Origin-Resource-Policy: same-origin`.
