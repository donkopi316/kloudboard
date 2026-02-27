import { NextResponse } from "next/server";

export async function GET() {
  // Marketplace board templates are not wired up yet.
  // Return an empty list to avoid 404s on the Templates page.
  return NextResponse.json({ templates: [] });
}

