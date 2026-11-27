// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CommunityMicroGrid } from "@/components/CommunityMicroGrid";
import { VisionAuditorPanel } from "@/components/VisionAuditorPanel";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("VisionAuditorPanel & CommunityMicroGrid Edge Cases", () => {
  it("validates file types, handles valid image uploads, and displays API errors", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            result: {
              detectedSubject: "kitchen_stove",
              leakOrSaturationPercent: 72,
              severity: "critical",
              estimatedAchPenalty: 0.65,
              zeroCostHacks: ["Use back burners beneath the exhaust hood"],
              estimatedPm25ReductionPercent: 46,
              source: "gemini_vision"
            }
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: "Vision rate limit reached" }), { status: 429 })
      );

    render(<VisionAuditorPanel />);

    const fileInput = screen.getByLabelText(/Upload Window \/ Stove \/ Filter Photo/i);

    // Reject unsupported file MIME type
    const badFile = new File(["hello"], "notes.txt", { type: "text/plain" });
    fireEvent.change(fileInput, { target: { files: [badFile] } });
    expect(screen.getByRole("alert").textContent).toContain("JPEG, PNG, or WebP");

    // Upload valid PNG image (>64 chars base64)
    const pngBytes = new Uint8Array(96).fill(65);
    const validPng = new File([pngBytes], "stove.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [validPng] } });

    await waitFor(() => {
      expect(screen.getByText(/^kitchen stove$/i)).toBeDefined();
      expect(screen.getByText(/Use back burners beneath the exhaust hood/i)).toBeDefined();
    });

    // Trigger sample audit failure path
    fireEvent.click(screen.getByRole("button", { name: /Run Sample Window-Gap Audit/i }));
    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain("Vision rate limit reached");
    });
  });

  it("handles short title validation and failed post submission in CommunityMicroGrid", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify({ posts: [] }), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: "Server rejected post" }), { status: 400 })
      );

    render(<CommunityMicroGrid />);

    fireEvent.change(screen.getByLabelText(/Initiative Title/i), {
      target: { value: "EV" }
    });
    fireEvent.click(screen.getByRole("button", { name: /Post to Micro-Grid/i }));
    expect(screen.getByRole("status").textContent).toContain("at least 4 characters");

    fireEvent.change(screen.getByLabelText(/Initiative Title/i), {
      target: { value: "Valid Neighborhood Carpool" }
    });
    fireEvent.click(screen.getByRole("button", { name: /Post to Micro-Grid/i }));

    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toContain("Server rejected post");
    });
  });
});
