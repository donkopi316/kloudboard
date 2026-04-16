import DashboardLayoutWithAuth from "./dashboard-layout-client";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <DashboardLayoutWithAuth>
      {children}
    </DashboardLayoutWithAuth>
  );
}
