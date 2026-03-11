"use client";

import React from "react";

interface BetaGateProps {
  userEmail?: string | null;
  children: React.ReactNode;
}

/**
 * Temporary beta gate that simply renders children.
 * If you later need to reintroduce beta gating logic
 * (e.g. checking allowlists or flags), implement it here.
 */
export function BetaGate({ children }: BetaGateProps) {
  return <>{children}</>;
}

