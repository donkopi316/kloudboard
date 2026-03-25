"use client";

import { PageLayout, PageContentFullHeight } from "@/components/page-layout";
import { PlaygroundLayout } from "@/components/ai-playground/playground-layout";

export default function AIPlaygroundPage() {
  return (
    <PageLayout>
      <PageContentFullHeight>
        <PlaygroundLayout />
      </PageContentFullHeight>
    </PageLayout>
  );
}
