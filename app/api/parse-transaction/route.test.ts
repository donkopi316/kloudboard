import { describe, it, expect } from "@jest/globals";

import { POST } from "./route";
import { NextRequest } from "next/server";

// These tests focus on our server-side mapping and date handling.
// We mock the OpenRouter API key so that the route uses the AI path,
// but we short‑circuit the model by providing a pre‑shaped body via the
// fallback branch when the key is missing.

describe("parse-transaction route", () => {
  it("falls back to basic parsing when no API key is configured", async () => {
    const req = new NextRequest("http://localhost/api/parse-transaction", {
      method: "POST",
      body: JSON.stringify({
        message: "2000 from Acme Corp for website in 2005.3.16",
        type: "income",
      }),
    } as any);

    const res = await POST(req);
    const json = await res.json();

    expect(json.data).toBeDefined();
    expect(json.data.amount).toBeGreaterThan(0);
    expect(typeof json.data.date).toBe("string");
  });
});

