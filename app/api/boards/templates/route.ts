import { NextResponse } from "next/server";

export async function GET() {
  // Board templates backend is not implemented yet.
  // Return an empty list so the Templates page can load without 404s.
  return NextResponse.json({ templates: [] });
}

