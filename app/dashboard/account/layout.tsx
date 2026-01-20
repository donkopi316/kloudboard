"use client";

import { PageLayout, PageNavbar, PageContentFullHeight } from "@/components/page-layout";
import { AccountLayout } from "@/components/account/account-layout";

export default function AccountLayoutWrapper({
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
