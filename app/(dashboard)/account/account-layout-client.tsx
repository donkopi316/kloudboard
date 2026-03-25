"use client";

import { PageLayout, PageNavbar, PageContentFullHeight } from "@/components/page-layout";
import { AccountLayout } from "@/components/account/account-layout";

export function AccountLayoutClient({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <PageLayout>
      <PageNavbar title="Account Settings" />
      <PageContentFullHeight>
        <AccountLayout>{children}</AccountLayout>
      </PageContentFullHeight>
    </PageLayout>
  );
}
