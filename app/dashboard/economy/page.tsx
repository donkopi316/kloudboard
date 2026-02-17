"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState, useMemo, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useProjectPermissions } from "@/hooks/use-project-permissions";
import { Button } from "@/components/ui/button";
import {
  Loader2,
  Plus,
  Edit2,
  Trash2,
  Wallet,
  CreditCard,
  PiggyBank,
  Percent,
  ArrowUpRight,
  ArrowDownRight,
  Check,
  Camera,
  Copy,
  Download,
  Settings2,
  Share2,
  ChevronRight,
  Clock,
  CheckCircle2,
  X,
  HandCoins,
} from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { PageLayout, PageNavbar, PageContent } from "@/components/page-layout";
import {
  EconomyStatsSkeleton,
  EconomyChartSkeleton,
  EconomySubscriptionsSkeleton,
  EconomyActivitySkeleton,
  EconomyIncomeSkeleton,
  EconomyExpensesSkeleton,
} from "@/components/skeletons/economy-skeleton";
import { IncomeModal } from "@/components/income-modal";
import { ExpenseModal } from "@/components/expense-modal";
import { EconomyChart } from "@/components/economy/economy-chart";
import { AddPayoutModal, type PayoutFormData } from "@/components/economy/add-payout-modal";
import { useAuth } from "@/contexts/auth-context";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogAction,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";
import { toPng } from "html-to-image";
import { apiFetch } from "@/lib/api-client";
import { SocialConnection, SocialChannelStats, SocialPlatform, PLATFORM_CONFIGS } from "@/lib/types/social.types";
import { SiYoutube, SiInstagram, SiTiktok, SiFacebook, SiX } from "react-icons/si";
import { MOCK_WALLET_TRANSACTIONS, MOCK_WALLET_SUMMARY } from "@/lib/mock-data/wallet";

const PLATFORM_ICON_MAP: Record<string, React.ReactNode> = {
  youtube: <SiYoutube className="h-3 w-3 text-red-600" />,
  instagram: <SiInstagram className="h-3 w-3 text-pink-600" />,
  tiktok: <SiTiktok className="h-3 w-3" />,
  facebook: <SiFacebook className="h-3 w-3 text-blue-600" />,
  twitter: <SiX className="h-3 w-3" />,
};

interface Income {
  id: string;
  name: string;
  amount: number;
  date: string;
  category_id?: string;
  is_recurring: boolean;
  project_id: string;
  _platform?: string;
}

interface Expense {
  id: string;
  name: string;
  amount: number;
  date: string;
  category_id?: string;
  is_recurring: boolean;
  project_id: string;
}

interface Category {
  id: string;
  name: string;
  type: string;
  color: string;
}

interface PayoutEntry {
  id: string;
  freelancer_name: string;
  freelancer_email: string;
  avatar_url?: string;
  video_title: string;
  amount: number;
  status: "pending_approval" | "approved_unpaid" | "paid" | "denied";
  created_at: string;
}

const MOCK_INCOME_CATEGORIES: Category[] = [
  { id: "ic-1", name: "Client Work", type: "income", color: "#10B981" },
  { id: "ic-2", name: "YouTube Revenue", type: "income", color: "#3B82F6" },
  { id: "ic-3", name: "Sponsorships", type: "income", color: "#8B5CF6" },
  { id: "ic-4", name: "Consulting", type: "income", color: "#F59E0B" },
];

const MOCK_EXPENSE_CATEGORIES: Category[] = [
  { id: "ec-1", name: "Software", type: "expense", color: "#EF4444" },
  { id: "ec-2", name: "Equipment", type: "expense", color: "#F97316" },
  { id: "ec-3", name: "Marketing", type: "expense", color: "#EC4899" },
  { id: "ec-4", name: "Office", type: "expense", color: "#6366F1" },
];

const MOCK_INCOME: Income[] = [
  { id: "i-1", name: "Brand Deal - TechCorp", amount: 5000, date: "2026-02-10", category_id: "ic-3", is_recurring: false, project_id: "mock" },
  { id: "i-2", name: "YouTube AdSense", amount: 2340, date: "2026-02-01", category_id: "ic-2", is_recurring: true, project_id: "mock", _platform: "youtube" },
  { id: "i-3", name: "Client Project - Acme Co", amount: 3200, date: "2026-01-28", category_id: "ic-1", is_recurring: false, project_id: "mock" },
  { id: "i-4", name: "Consulting Session", amount: 800, date: "2026-01-15", category_id: "ic-4", is_recurring: false, project_id: "mock" },
  { id: "i-5", name: "YouTube AdSense", amount: 1980, date: "2026-01-01", category_id: "ic-2", is_recurring: true, project_id: "mock", _platform: "youtube" },
  { id: "i-6", name: "Brand Deal - FitBrand", amount: 3500, date: "2025-12-20", category_id: "ic-3", is_recurring: false, project_id: "mock" },
  { id: "i-7", name: "Client Project - StartupXYZ", amount: 4500, date: "2025-12-15", category_id: "ic-1", is_recurring: false, project_id: "mock" },
  { id: "i-8", name: "YouTube AdSense", amount: 2100, date: "2025-12-01", category_id: "ic-2", is_recurring: true, project_id: "mock", _platform: "youtube" },
  { id: "i-9", name: "Consulting Retainer", amount: 1500, date: "2025-11-15", category_id: "ic-4", is_recurring: true, project_id: "mock" },
  { id: "i-10", name: "Brand Deal - GadgetPro", amount: 2800, date: "2025-11-10", category_id: "ic-3", is_recurring: false, project_id: "mock" },
  { id: "i-11", name: "YouTube AdSense", amount: 1750, date: "2025-11-01", category_id: "ic-2", is_recurring: true, project_id: "mock", _platform: "youtube" },
  { id: "i-12", name: "Client Project - MediaHouse", amount: 6000, date: "2025-10-20", category_id: "ic-1", is_recurring: false, project_id: "mock" },
  { id: "i-13", name: "YouTube AdSense", amount: 2050, date: "2025-10-01", category_id: "ic-2", is_recurring: true, project_id: "mock", _platform: "youtube" },
  { id: "i-14", name: "Consulting Session", amount: 600, date: "2025-09-25", category_id: "ic-4", is_recurring: false, project_id: "mock" },
  { id: "i-15", name: "Brand Deal - CloudNine", amount: 4200, date: "2025-09-12", category_id: "ic-3", is_recurring: false, project_id: "mock" },
];

const MOCK_EXPENSES: Expense[] = [
  { id: "e-1", name: "Adobe Creative Cloud", amount: 55, date: "2026-02-01", category_id: "ec-1", is_recurring: true, project_id: "mock" },
  { id: "e-2", name: "Google Ads Campaign", amount: 450, date: "2026-01-28", category_id: "ec-3", is_recurring: false, project_id: "mock" },
  { id: "e-3", name: "New Camera Lens", amount: 1200, date: "2026-01-20", category_id: "ec-2", is_recurring: false, project_id: "mock" },
  { id: "e-4", name: "Notion Workspace", amount: 15, date: "2026-01-15", category_id: "ec-1", is_recurring: true, project_id: "mock" },
  { id: "e-5", name: "Adobe Creative Cloud", amount: 55, date: "2026-01-01", category_id: "ec-1", is_recurring: true, project_id: "mock" },
  { id: "e-6", name: "Office Rent", amount: 800, date: "2025-12-28", category_id: "ec-4", is_recurring: true, project_id: "mock" },
  { id: "e-7", name: "Facebook Ads", amount: 320, date: "2025-12-18", category_id: "ec-3", is_recurring: false, project_id: "mock" },
  { id: "e-8", name: "Microphone Upgrade", amount: 350, date: "2025-12-10", category_id: "ec-2", is_recurring: false, project_id: "mock" },
  { id: "e-9", name: "Adobe Creative Cloud", amount: 55, date: "2025-12-01", category_id: "ec-1", is_recurring: true, project_id: "mock" },
  { id: "e-10", name: "Office Rent", amount: 800, date: "2025-11-28", category_id: "ec-4", is_recurring: true, project_id: "mock" },
  { id: "e-11", name: "Lighting Kit", amount: 280, date: "2025-11-15", category_id: "ec-2", is_recurring: false, project_id: "mock" },
  { id: "e-12", name: "Instagram Promotion", amount: 200, date: "2025-10-22", category_id: "ec-3", is_recurring: false, project_id: "mock" },
];

const MOCK_PAYOUTS: PayoutEntry[] = [
  {
    id: "mock-1",
    freelancer_name: "Alex Johnson",
    freelancer_email: "alex@example.com",
    video_title: "Product Launch Video",
    amount: 450,
    status: "paid",
    created_at: "2025-12-15T10:00:00Z",
  },
  {
    id: "mock-2",
    freelancer_name: "Sara Chen",
    freelancer_email: "sara@example.com",
    video_title: "Tutorial Series Ep. 3",
    amount: 320,
    status: "pending_approval",
    created_at: "2025-12-20T14:30:00Z",
  },
  {
    id: "mock-3",
    freelancer_name: "Mike Rivera",
    freelancer_email: "mike@example.com",
    video_title: "Brand Intro Animation",
    amount: 800,
    status: "approved_unpaid",
    created_at: "2025-12-22T09:15:00Z",
  },
  {
    id: "mock-4",
    freelancer_name: "Emma Wilson",
    freelancer_email: "emma@example.com",
    video_title: "Social Media Clips",
    amount: 275,
    status: "paid",
    created_at: "2025-12-10T16:45:00Z",
  },
  {
    id: "mock-5",
    freelancer_name: "James Park",
    freelancer_email: "james@example.com",
    video_title: "Event Recap Video",
    amount: 600,
    status: "pending_approval",
    created_at: "2025-12-28T11:00:00Z",
  },
];

export default function EconomyPage() {
  const [currentProjectId, setCurrentProjectId] = useState<string>("");
  const [income, setIncome] = useState<Income[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [incomeCategories, setIncomeCategories] = useState<Category[]>([]);
  const [expenseCategories, setExpenseCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [incomeModalOpen, setIncomeModalOpen] = useState(false);
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [selectedIncome, setSelectedIncome] = useState<Income | null>(null);
  const [selectedExpense, setSelectedExpense] = useState<Expense | null>(null);
  const [platformIncome, setPlatformIncome] = useState<Income[]>([]);
  const [chartType, setChartType] = useState<"area" | "bar">("area");
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareOptions, setShareOptions] = useState({
    chart: true,
    totalIncome: true,
    totalExpenses: true,
    netProfit: true,
    profitMargin: true,
  });
  const [payoutModalOpen, setPayoutModalOpen] = useState(false);
  const [selectedPayout, setSelectedPayout] = useState<(typeof MOCK_PAYOUTS)[number] | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [showCustomize, setShowCustomize] = useState(false);
  const [captureMode, setCaptureMode] = useState<'copy' | 'download' | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    description: string;
    action: () => void;
  } | null>(null);
  const [denyTarget, setDenyTarget] = useState<{ id: string; name: string; amount: number } | null>(null);
  const [denyReason, setDenyReason] = useState("");
  const [selectedPayoutIds, setSelectedPayoutIds] = useState<Set<string>>(new Set());

  // Refs for screenshot capture
  const captureRef = useRef<HTMLDivElement>(null);
  const statsRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<HTMLDivElement>(null);

  const router = useRouter();
  const supabase = createClient();
  const { toast } = useToast();
  const { can, loading: permissionsLoading } = useProjectPermissions(currentProjectId);
  const { user: authUser } = useAuth();

  const loadData = useCallback(async (projectId: string) => {
    // Get date 12 months ago for chart data
    const twelveMonthsAgo = new Date();
    twelveMonthsAgo.setMonth(twelveMonthsAgo.getMonth() - 12);
    const dateFilter = twelveMonthsAgo.toISOString().split('T')[0];

    const [incomeRes, expensesRes, incomeCatRes, expenseCatRes] = await Promise.all([
      supabase.from("income").select("*").eq("project_id", projectId).gte("date", dateFilter).order("date", { ascending: false }),
      supabase.from("expenses").select("*").eq("project_id", projectId).gte("date", dateFilter).order("date", { ascending: false }),
      supabase.from("categories").select("*").eq("type", "income"),
      supabase.from("categories").select("*").eq("type", "expense"),
    ]);

    setIncome(incomeRes.data?.length ? incomeRes.data : MOCK_INCOME);
    setExpenses(expensesRes.data?.length ? expensesRes.data : MOCK_EXPENSES);
    setIncomeCategories(incomeCatRes.data?.length ? incomeCatRes.data : MOCK_INCOME_CATEGORIES);
    setExpenseCategories(expenseCatRes.data?.length ? expenseCatRes.data : MOCK_EXPENSE_CATEGORIES);

    // Fetch social platform revenue so it's reflected in economy totals
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session) {
        const connRes = await apiFetch("/api/social/connections", {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (connRes.ok) {
          const conns: SocialConnection[] = await connRes.json();
          const activeConns = Array.isArray(conns) ? conns.filter(c => c.is_connected) : [];
          if (activeConns.length > 0) {
            const connIds = activeConns.map(c => c.id);
            const { data: statsData } = await supabase
              .from("social_channel_stats")
              .select("*")
              .in("connection_id", connIds)
              .gte("fetched_at", dateFilter);

            if (statsData && statsData.length > 0) {
              // Get latest stat per connection (most recent snapshot holds the total)
              const latestByConn = new Map<string, SocialChannelStats>();
              (statsData as SocialChannelStats[]).forEach(stat => {
                const prev = latestByConn.get(stat.connection_id);
                if (!prev || new Date(stat.fetched_at) > new Date(prev.fetched_at)) {
                  latestByConn.set(stat.connection_id, stat);
                }
              });

              // Distribute each platform's revenue evenly across last 12 months
              const entries: Income[] = [];
              const now = new Date();

              latestByConn.forEach((stat, connId) => {
                if (!stat.estimated_revenue || stat.estimated_revenue <= 0) return;
                const conn = activeConns.find(c => c.id === connId);
                if (!conn) return;

                const platformName = PLATFORM_CONFIGS[conn.platform as SocialPlatform]?.name || conn.platform;
                const monthlyAmount = Math.round((stat.estimated_revenue / 12) * 100) / 100;

                for (let i = 0; i < 12; i++) {
                  const d = new Date(now.getFullYear(), now.getMonth() - i, 15);
                  const monthStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
                  entries.push({
                    id: `platform-${conn.platform}-${monthStr}`,
                    name: `${platformName} Revenue`,
                    amount: monthlyAmount,
                    date: `${monthStr}-15`,
                    is_recurring: false,
                    project_id: projectId,
                    _platform: conn.platform,
                  });
                }
              });

              setPlatformIncome(entries);
            } else {
              setPlatformIncome([]);
            }
          } else {
            setPlatformIncome([]);
          }
        }
      }
    } catch (err) {
      console.error("Error loading social revenue:", err);
      setPlatformIncome([]);
    }
  }, [supabase]);

  useEffect(() => {
    async function init() {
      if (!authUser) {
        router.push("/login");
        return;
      }

      const savedProjectId = localStorage.getItem("selectedProjectId");
      if (savedProjectId) {
        setCurrentProjectId(savedProjectId);
        await loadData(savedProjectId);
      }
      setLoading(false);
    }

    init();
  }, [authUser, router, loadData]);

  useEffect(() => {
    const handleProjectChange = async (event: Event) => {
      const customEvent = event as CustomEvent<string>;
      const newProjectId = customEvent.detail;
      setCurrentProjectId(newProjectId);
      await loadData(newProjectId);
    };

    window.addEventListener("projectChange", handleProjectChange);
    return () => window.removeEventListener("projectChange", handleProjectChange);
  }, [loadData]);

  // Combine manual income with social platform revenue
  const allIncome = useMemo(() =>
    [...income, ...platformIncome].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [income, platformIncome]
  );

  // Calculations
  const totalIncome = useMemo(() => allIncome.reduce((sum, i) => sum + i.amount, 0), [allIncome]);
  const totalExpenses = useMemo(() => expenses.reduce((sum, e) => sum + e.amount, 0), [expenses]);
  const netProfit = totalIncome - totalExpenses;
  const profitMargin = totalIncome > 0 ? Math.round((netProfit / totalIncome) * 100) : 0;

  // Transaction counts
  const transactionCount = allIncome.length + expenses.length;
  const recurringCount = allIncome.filter(i => i.is_recurring).length + expenses.filter(e => e.is_recurring).length;

  // Screenshot capture function
  const captureAnalytics = async (mode: 'copy' | 'download') => {
    if (!captureRef.current) return;

    setIsCapturing(true);
    setCaptureMode(mode);
    try {
      // Create a temporary container for the screenshot
      const container = document.createElement('div');
      container.style.padding = '24px';
      container.style.backgroundColor = '#f4f4f5';
      container.style.width = '800px';

      // Clone and add selected elements
      if (shareOptions.totalIncome || shareOptions.totalExpenses || shareOptions.netProfit || shareOptions.profitMargin) {
        const statsContainer = document.createElement('div');
        statsContainer.style.display = 'grid';
        statsContainer.style.gridTemplateColumns = 'repeat(4, 1fr)';
        statsContainer.style.gap = '16px';
        statsContainer.style.marginBottom = '16px';

        const stats = [
          { key: 'totalIncome', label: 'Total Income', value: formatCurrency(totalIncome), icon: '↗' },
          { key: 'totalExpenses', label: 'Total Expenses', value: formatCurrency(totalExpenses), icon: '↘' },
          { key: 'netProfit', label: 'Net Profit', value: formatCurrency(netProfit), icon: '$' },
          { key: 'profitMargin', label: 'Profit Margin', value: `${profitMargin}%`, icon: '%' },
        ];

        stats.forEach(stat => {
          if (shareOptions[stat.key as keyof typeof shareOptions]) {
            const card = document.createElement('div');
            card.style.backgroundColor = 'white';
            card.style.borderRadius = '16px';
            card.style.padding = '24px';
            card.style.boxShadow = '0 1px 2px rgba(0,0,0,0.05)';
            card.innerHTML = `
              <p style="font-size: 11px; font-weight: 500; color: #71717a; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 8px;">${stat.label}</p>
              <p style="font-size: 24px; font-weight: 700; color: #18181b;">${stat.value}</p>
            `;
            statsContainer.appendChild(card);
          }
        });

        container.appendChild(statsContainer);
      }

      if (shareOptions.chart && chartRef.current) {
        const chartClone = chartRef.current.cloneNode(true) as HTMLElement;
        chartClone.style.backgroundColor = 'white';
        chartClone.style.borderRadius = '16px';
        chartClone.style.overflow = 'hidden';
        container.appendChild(chartClone);
      }

      document.body.appendChild(container);

      const dataUrl = await toPng(container, {
        quality: 1,
        pixelRatio: 2,
        backgroundColor: '#f4f4f5',
      });

      document.body.removeChild(container);

      if (mode === 'copy') {
        // Copy to clipboard
        const response = await fetch(dataUrl);
        const blob = await response.blob();
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': blob })
        ]);
        toast({ title: "Copied!", description: "Analytics image copied to clipboard" });
      } else {
        // Download
        const link = document.createElement('a');
        link.download = `analytics-${new Date().toISOString().split('T')[0]}.png`;
        link.href = dataUrl;
        link.click();
        toast({ title: "Downloaded!", description: "Analytics image saved" });
      }

      setShareModalOpen(false);
      setShowCustomize(false);
    } catch (error) {
      console.error('Screenshot error:', error);
      toast({ title: "Error", description: "Failed to capture screenshot", variant: "destructive" });
    } finally {
      setIsCapturing(false);
      setCaptureMode(null);
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(amount);
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  // Payout confirmation helpers
  const requestApprove = (payout: PayoutEntry) => {
    setConfirmAction({
      title: "Approve payout",
      description: `Approve ${formatCurrency(payout.amount)} payout for ${payout.freelancer_name}? This will move it to the payment queue.`,
      action: () => toast({ title: "Approved", description: `${payout.freelancer_name}'s payout approved` }),
    });
  };

  const requestDeny = (payout: PayoutEntry) => {
    setDenyTarget({ id: payout.id, name: payout.freelancer_name, amount: payout.amount });
    setDenyReason("");
  };

  const confirmDeny = () => {
    if (!denyTarget || !denyReason.trim()) return;
    toast({ title: "Denied", description: `${denyTarget.name}'s payout denied` });
    setDenyTarget(null);
    setDenyReason("");
  };


  // Checkbox multi-select helpers
  const pendingPayouts = MOCK_PAYOUTS.filter(p => p.status === "pending_approval");

  const togglePayoutSelect = (id: string) => {
    setSelectedPayoutIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const togglePayoutSelectAll = () => {
    if (selectedPayoutIds.size === pendingPayouts.length) {
      setSelectedPayoutIds(new Set());
    } else {
      setSelectedPayoutIds(new Set(pendingPayouts.map(p => p.id)));
    }
  };

  const selectedPayouts = pendingPayouts.filter(p => selectedPayoutIds.has(p.id));
  const selectedTotal = selectedPayouts.reduce((sum, p) => sum + p.amount, 0);

  const requestBulkApprove = () => {
    const approvePayouts = selectedPayouts.filter(p => p.status === "pending_approval");
    if (approvePayouts.length === 0) return;
    const total = approvePayouts.reduce((s, p) => s + p.amount, 0);
    setConfirmAction({
      title: "Approve selected payouts",
      description: `Approve ${approvePayouts.length} payout${approvePayouts.length > 1 ? "s" : ""} totaling ${formatCurrency(total)}?`,
      action: () => {
        toast({ title: `Approved ${approvePayouts.length} payout${approvePayouts.length > 1 ? "s" : ""}` });
        setSelectedPayoutIds(new Set());
      },
    });
  };


  // Handlers
  const handleAddPayout = (data: PayoutFormData) => {
    toast({ title: "Payout added", description: `${formatCurrency(Number(data.amount))} payout for ${data.name}` });
    setPayoutModalOpen(false);
  };

  const handleDeleteIncome = async (id: string) => {
    if (!confirm("Delete this income entry?")) return;
    const { error } = await supabase.from("income").delete().eq("id", id);
    if (!error) {
      setIncome(income.filter((i) => i.id !== id));
      toast({ title: "Income deleted" });
    }
  };

  const handleDeleteExpense = async (id: string) => {
    if (!confirm("Delete this expense?")) return;
    const { error } = await supabase.from("expenses").delete().eq("id", id);
    if (!error) {
      setExpenses(expenses.filter((e) => e.id !== id));
      toast({ title: "Expense deleted" });
    }
  };

  if (!currentProjectId && !loading && !permissionsLoading) {
    return (
      <PageLayout>
        <PageNavbar title="Economy" />
        <PageContent className="flex items-center justify-center">
          <div className="text-center">
            <h2 className="text-xl font-semibold mb-2">No Project Selected</h2>
            <p className="text-muted-foreground mb-4">Select or create a project to manage finances.</p>
            <Button onClick={() => window.dispatchEvent(new CustomEvent("createProject"))}>
              Create Project
            </Button>
          </div>
        </PageContent>
      </PageLayout>
    );
  }


  return (
    <PageLayout>
      <PageNavbar title="Economy" />
      <PageContent scrollable={false}>
        <div className="flex flex-col h-full gap-4">
          {/* Main Grid: Stats + Chart + Sidebar */}
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 flex-shrink-0">
            {/* Left Column - Stats + Chart (3/4 width) */}
            <div className="lg:col-span-3 space-y-4" ref={captureRef}>
              {/* Overview Stats - 4 Cards */}
              {loading || permissionsLoading ? (
                <EconomyStatsSkeleton />
              ) : (
                <div ref={statsRef} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Total Income</p>
                        <p className="text-2xl font-bold text-foreground">{formatCurrency(totalIncome)}</p>
                      </div>
                      <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
                        <Wallet size={16} className="text-muted-foreground" />
                      </div>
                    </div>
                  </div>

                  <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Total Expenses</p>
                        <p className="text-2xl font-bold text-foreground">{formatCurrency(totalExpenses)}</p>
                      </div>
                      <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
                        <CreditCard size={16} className="text-muted-foreground" />
                      </div>
                    </div>
                  </div>

                  <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Net Profit</p>
                        <p className="text-2xl font-bold text-foreground">
                          {formatCurrency(netProfit)}
                        </p>
                      </div>
                      <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
                        <PiggyBank size={16} className="text-muted-foreground" />
                      </div>
                    </div>
                  </div>

                  <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Profit Margin</p>
                        <p className="text-2xl font-bold text-foreground">
                          {profitMargin}%
                        </p>
                      </div>
                      <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center">
                        <Percent size={16} className="text-muted-foreground" />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Analytics Chart */}
              {loading || permissionsLoading ? (
                <EconomyChartSkeleton />
              ) : (
                <div ref={chartRef}>
                  <EconomyChart
                    income={allIncome}
                    expenses={expenses}
                    chartType={chartType}
                    onChartTypeChange={setChartType}
                    headerAction={
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 gap-1.5 text-xs rounded-lg"
                        onClick={() => setShareModalOpen(true)}
                      >
                        <Camera className="h-3.5 w-3.5" />
                        Share
                      </Button>
                    }
                  />
                </div>
              )}
            </div>

            {/* Right Column - Overview & History (1/4 width) */}
            <div className="flex flex-col gap-4 h-full">
              {/* Active Subscriptions */}
              {loading || permissionsLoading ? (
                <EconomySubscriptionsSkeleton />
              ) : (
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex-1 flex flex-col">
                  <div className="px-5 py-4 border-b border-gray-100">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold">Subscriptions</h3>
                      <span className="text-xs text-muted-foreground">{recurringCount} active</span>
                    </div>
                  </div>
                  <div className="p-4 flex-1 min-h-0 overflow-y-auto">
                    {recurringCount === 0 ? (
                      <p className="text-xs text-muted-foreground">No recurring expenses</p>
                    ) : (
                      <div className="space-y-2">
                        {expenses
                          .filter(e => e.is_recurring)
                          .map(exp => (
                            <div key={exp.id} className="flex items-center justify-between">
                              <span className="text-xs text-muted-foreground truncate flex-1 mr-2">{exp.name}</span>
                              <span className="text-xs font-medium">{formatCurrency(exp.amount)}</span>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Recent Activity */}
              {loading || permissionsLoading ? (
                <EconomyActivitySkeleton />
              ) : (
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex-1 flex flex-col">
                  <div className="px-5 py-4 border-b border-gray-100">
                    <h3 className="text-sm font-semibold">Recent Activity</h3>
                  </div>
                  <div className="p-4 flex-1 min-h-0 flex flex-col">
                    {transactionCount === 0 ? (
                      <p className="text-xs text-muted-foreground">No transactions yet</p>
                    ) : (
                      <div className="space-y-2 flex-1 min-h-0 overflow-hidden">
                        {[...allIncome.map(i => ({ ...i, type: 'income' as const })), ...expenses.map(e => ({ ...e, type: 'expense' as const }))]
                          .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                          .slice(0, 9)
                          .map(item => (
                            <div key={item.id} className="flex items-center gap-2">
                              {item.type === 'income' ? (
                                <ArrowUpRight className="h-3 w-3 text-green-600 flex-shrink-0" />
                              ) : (
                                <ArrowDownRight className="h-3 w-3 text-muted-foreground flex-shrink-0" />
                              )}
                              <span className="text-xs text-muted-foreground truncate flex-1">{item.name}</span>
                              <span className={`text-xs font-medium ${item.type === 'income' ? 'text-green-600' : ''}`}>
                                {item.type === 'income' ? '+' : '-'}{formatCurrency(item.amount)}
                              </span>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Wallet + Payouts + Income + Expenses — 4-column layout */}
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 flex-1 min-h-0">
            {/* Wallet */}
            {loading || permissionsLoading ? (
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 animate-pulse">
                <div className="h-5 w-24 bg-gray-200 rounded mb-4" />
                <div className="space-y-3">
                  <div className="h-12 bg-gray-100 rounded-lg" />
                  <div className="h-12 bg-gray-100 rounded-lg" />
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex flex-col">
                <div className="px-5 py-4 flex items-center justify-between border-b border-gray-100 flex-shrink-0">
                  <h3 className="text-sm font-semibold flex items-center gap-2.5">
                    <div className="h-8 w-8 rounded-full bg-gray-900 flex items-center justify-center">
                      <Wallet size={14} className="text-white" />
                    </div>
                    Wallet
                  </h3>
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs rounded-lg gap-1"
                      onClick={() => router.push("/dashboard/economy/wallet")}
                    >
                      View All
                      <ChevronRight className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
                <div className="px-5 py-4 flex-1 min-h-0 flex flex-col">
                  {/* Balance */}
                  <div className="mb-4">
                    <p className="text-xs text-muted-foreground mb-1">Available Balance</p>
                    <p className="text-2xl font-bold text-foreground">{formatCurrency(MOCK_WALLET_SUMMARY.balance)}</p>
                  </div>

                  {/* Recent transactions */}
                  <div className="space-y-2 flex-1 min-h-0 overflow-hidden">
                    {[...MOCK_WALLET_TRANSACTIONS]
                      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                      .slice(0, 3)
                      .map((tx) => (
                        <div key={tx.id} className="flex items-center gap-2">
                          {tx.type === "deposit" ? (
                            <ArrowUpRight className="h-3 w-3 text-green-600 flex-shrink-0" />
                          ) : (
                            <ArrowDownRight className="h-3 w-3 text-muted-foreground flex-shrink-0" />
                          )}
                          <span className="text-xs text-muted-foreground truncate flex-1">{tx.description}</span>
                          <span className={`text-xs font-medium ${tx.type === "deposit" ? "text-green-600" : ""}`}>
                            {tx.type === "deposit" ? "+" : "-"}{formatCurrency(tx.amount)}
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
              </div>
            )}

            {/* Payouts */}
            {loading || permissionsLoading ? (
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 animate-pulse">
                <div className="h-5 w-24 bg-gray-200 rounded mb-4" />
                <div className="space-y-3">
                  <div className="h-12 bg-gray-100 rounded-lg" />
                  <div className="h-12 bg-gray-100 rounded-lg" />
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex flex-col">
                <div className="px-5 py-4 flex items-center justify-between border-b border-gray-100 flex-shrink-0">
                  <h3 className="text-sm font-semibold flex items-center gap-2.5">
                    <div className="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center">
                      <HandCoins size={14} className="text-muted-foreground" />
                    </div>
                    Payouts
                    {pendingPayouts.length > 0 && (
                      <span className="text-[10px] font-semibold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full min-w-[20px] text-center">
                        {pendingPayouts.length}
                      </span>
                    )}
                  </h3>
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs rounded-lg gap-1"
                      onClick={() => router.push("/dashboard/payouts")}
                    >
                      View All
                      <ChevronRight className="h-3 w-3" />
                    </Button>
                    <Button size="sm" className="h-7 gap-1.5 rounded-lg bg-gray-900 hover:bg-gray-800 text-white text-xs" onClick={() => setPayoutModalOpen(true)}>
                      <Plus className="h-3 w-3" />
                      Add
                    </Button>
                  </div>
                </div>
                <div className="flex-1 min-h-0 overflow-hidden">
                  {pendingPayouts.length === 0 ? (
                    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                      <div className="h-12 w-12 rounded-full bg-emerald-50 flex items-center justify-center mb-4">
                        <CheckCircle2 className="h-6 w-6 text-emerald-500" />
                      </div>
                      <p className="text-sm font-semibold text-gray-900">All caught up</p>
                      <p className="text-[13px] text-gray-400 mt-1 max-w-[200px]">No pending payouts need your attention right now</p>
                      <Button
                        variant="outline"
                        size="sm"
                        className="mt-5 h-8 text-xs border-[#E4E7EB] text-gray-600 gap-1.5"
                        onClick={() => router.push("/dashboard/payouts")}
                      >
                        View History
                        <ChevronRight className="h-3 w-3" />
                      </Button>
                    </div>
                  ) : (
                    <div className="divide-y divide-gray-100">
                      {pendingPayouts.slice(0, 4).map((payout) => (
                        <div
                          key={payout.id}
                          className="px-4 py-2.5 hover:bg-gray-50/50 transition-colors cursor-pointer flex items-center gap-3"
                          onClick={() => setSelectedPayout(payout)}
                        >
                          <div className="h-7 w-7 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0 text-[10px] font-semibold text-gray-600">
                            {payout.freelancer_name.split(" ").map(n => n[0]).join("")}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-medium text-gray-900 truncate">{payout.freelancer_name}</p>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="text-xs font-semibold text-gray-900 tabular-nums">{formatCurrency(payout.amount)}</span>
                              <span className="text-[10px] font-medium text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded">Needs review</span>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 flex-shrink-0">
                            <button
                              className="h-6 px-2.5 rounded text-[11px] font-medium text-amber-700 bg-amber-100 hover:bg-amber-200 transition-colors"
                              onClick={(e) => {
                                e.stopPropagation();
                                requestApprove(payout);
                              }}
                            >
                              Approve
                            </button>
                            <button
                              className="h-6 px-2 rounded text-[11px] font-medium text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                              onClick={(e) => {
                                e.stopPropagation();
                                requestDeny(payout);
                              }}
                            >
                              Deny
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Income — Middle column (1.5/5 width) */}
            {loading || permissionsLoading ? (
              <EconomyIncomeSkeleton />
            ) : (
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex flex-col">
                <div className="px-5 py-4 flex items-center justify-between border-b border-gray-100 flex-shrink-0">
                  <h3 className="text-sm font-semibold flex items-center gap-2.5">
                    <div className="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center">
                      <Wallet size={14} className="text-muted-foreground" />
                    </div>
                    Income
                  </h3>
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs rounded-lg gap-1"
                      onClick={() => router.push("/dashboard/income")}
                    >
                      View All
                      <ChevronRight className="h-3 w-3" />
                    </Button>
                    <Button size="sm" className="h-7 gap-1.5 rounded-lg bg-gray-900 hover:bg-gray-800 text-white text-xs" onClick={() => { setSelectedIncome(null); setIncomeModalOpen(true); }}>
                      <Plus className="h-3 w-3" />
                      Add
                    </Button>
                  </div>
                </div>
                <div className="px-3 py-2 flex-1 min-h-0 overflow-hidden">
                  {allIncome.length === 0 ? (
                    <div className="text-center py-8">
                      <div className="h-10 w-10 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-2">
                        <Wallet size={16} className="text-muted-foreground" />
                      </div>
                      <p className="text-xs font-medium text-foreground mb-0.5">No income yet</p>
                      <p className="text-[11px] text-muted-foreground">Add your first income</p>
                    </div>
                  ) : (
                    <div>
                      {allIncome.slice(0, 4).map((item) => {
                        const category = incomeCategories.find((c) => c.id === item.category_id);
                        const isPlatform = !!item._platform;
                        return (
                          <div
                            key={item.id}
                            className={`flex items-center justify-between py-2.5 px-3 rounded-lg hover:bg-gray-50 group transition-all ${isPlatform ? "" : "cursor-pointer"}`}
                            onClick={() => { if (!isPlatform) { setSelectedIncome(item); setIncomeModalOpen(true); } }}
                          >
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5">
                                {isPlatform && PLATFORM_ICON_MAP[item._platform!]}
                                <span className="text-xs font-medium truncate">{item.name}</span>
                                {category && !isPlatform && (
                                  <span className="text-[9px] px-1.5 py-0.5 rounded-full font-medium bg-gray-100 text-muted-foreground hidden xl:inline-block">
                                    {category.name}
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] text-muted-foreground">{formatDate(item.date)}</span>
                            </div>
                            <span className="text-xs font-semibold text-foreground">{formatCurrency(item.amount)}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Expenses — Right column (1.5/5 width) */}
            {loading || permissionsLoading ? (
              <EconomyExpensesSkeleton />
            ) : (
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex flex-col">
                <div className="px-5 py-4 flex items-center justify-between border-b border-gray-100 flex-shrink-0">
                  <h3 className="text-sm font-semibold flex items-center gap-2.5">
                    <div className="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center">
                      <CreditCard size={14} className="text-muted-foreground" />
                    </div>
                    Expenses
                  </h3>
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs rounded-lg gap-1"
                      onClick={() => router.push("/dashboard/expenses")}
                    >
                      View All
                      <ChevronRight className="h-3 w-3" />
                    </Button>
                    <Button size="sm" className="h-7 gap-1.5 rounded-lg bg-gray-900 hover:bg-gray-800 text-white text-xs" onClick={() => { setSelectedExpense(null); setExpenseModalOpen(true); }}>
                      <Plus className="h-3 w-3" />
                      Add
                    </Button>
                  </div>
                </div>
                <div className="px-3 py-2 flex-1 min-h-0 overflow-hidden">
                  {expenses.length === 0 ? (
                    <div className="text-center py-8">
                      <div className="h-10 w-10 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-2">
                        <CreditCard size={16} className="text-muted-foreground" />
                      </div>
                      <p className="text-xs font-medium text-foreground mb-0.5">No expenses yet</p>
                      <p className="text-[11px] text-muted-foreground">Add your first expense</p>
                    </div>
                  ) : (
                    <div>
                      {expenses.slice(0, 4).map((item) => {
                        const category = expenseCategories.find((c) => c.id === item.category_id);
                        return (
                          <div
                            key={item.id}
                            className="flex items-center justify-between py-2.5 px-3 rounded-lg hover:bg-gray-50 group transition-all cursor-pointer"
                            onClick={() => { setSelectedExpense(item); setExpenseModalOpen(true); }}
                          >
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-medium truncate">{item.name}</span>
                                {category && (
                                  <span className="text-[9px] px-1.5 py-0.5 rounded-full font-medium bg-gray-100 text-muted-foreground hidden xl:inline-block">
                                    {category.name}
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] text-muted-foreground">{formatDate(item.date)}</span>
                            </div>
                            <span className="text-xs font-semibold text-foreground">{formatCurrency(item.amount)}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Modals */}
        <IncomeModal
          isOpen={incomeModalOpen}
          onClose={() => { setIncomeModalOpen(false); setSelectedIncome(null); }}
          onSuccess={async () => { await loadData(currentProjectId); setSelectedIncome(null); }}
          projectId={currentProjectId}
          income={selectedIncome}
        />

        <ExpenseModal
          isOpen={expenseModalOpen}
          onClose={() => { setExpenseModalOpen(false); setSelectedExpense(null); }}
          onSuccess={async () => { await loadData(currentProjectId); setSelectedExpense(null); }}
          projectId={currentProjectId}
          expense={selectedExpense}
        />

        <AddPayoutModal
          isOpen={payoutModalOpen}
          onClose={() => setPayoutModalOpen(false)}
          onSubmit={handleAddPayout}
          projectId={currentProjectId}
        />

        {/* Share Screenshot Modal */}
        <Dialog open={shareModalOpen} onOpenChange={(open) => {
          setShareModalOpen(open);
          if (!open) setShowCustomize(false);
        }}>
          <DialogContent className="p-0 gap-0 max-w-sm overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
            <DialogHeader className="sr-only">
              <DialogTitle>Share Analytics</DialogTitle>
              <DialogDescription className="sr-only">Export your financial data as image or copy to clipboard.</DialogDescription>
            </DialogHeader>

            {/* Header */}
            <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
              <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
                <Share2 className="h-4 w-4 text-gray-500" />
              </div>
              <div className="flex-1">
                <h2 className="text-lg font-semibold text-gray-900">Share Analytics</h2>
                <p className="text-sm text-gray-500">Export your financial data</p>
              </div>
            </div>

            {/* Content */}
            <div className="px-5 py-4 space-y-4">
              {/* Main action buttons */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => captureAnalytics('copy')}
                  disabled={isCapturing || !Object.values(shareOptions).some(Boolean)}
                  className="flex flex-col items-center justify-center gap-2 h-20 rounded-xl border border-[#E4E7EB] bg-white hover:bg-[#ebebf0] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isCapturing && captureMode === 'copy' ? (
                    <Loader2 className="h-5 w-5 animate-spin text-gray-600" />
                  ) : (
                    <Copy className="h-5 w-5 text-gray-600" />
                  )}
                  <span className="text-sm font-medium text-gray-700">Copy</span>
                </button>
                <button
                  onClick={() => captureAnalytics('download')}
                  disabled={isCapturing || !Object.values(shareOptions).some(Boolean)}
                  className="flex flex-col items-center justify-center gap-2 h-20 rounded-xl border border-[#E4E7EB] bg-white hover:bg-[#ebebf0] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isCapturing && captureMode === 'download' ? (
                    <Loader2 className="h-5 w-5 animate-spin text-gray-600" />
                  ) : (
                    <Download className="h-5 w-5 text-gray-600" />
                  )}
                  <span className="text-sm font-medium text-gray-700">Download</span>
                </button>
              </div>

              {/* Include section */}
              <div className="space-y-2">
                <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">Include in export</p>
                <div className="space-y-1">
                  {[
                    { key: 'chart', label: 'Chart' },
                    { key: 'totalIncome', label: 'Total Income' },
                    { key: 'totalExpenses', label: 'Total Expenses' },
                    { key: 'netProfit', label: 'Net Profit' },
                    { key: 'profitMargin', label: 'Profit Margin' },
                  ].map((option) => (
                    <label
                      key={option.key}
                      className="flex items-center gap-3 py-2 px-3 rounded-lg hover:bg-[#ebebf0] cursor-pointer transition-colors"
                    >
                      <Checkbox
                        checked={shareOptions[option.key as keyof typeof shareOptions]}
                        onCheckedChange={() => setShareOptions(prev => ({ ...prev, [option.key]: !prev[option.key as keyof typeof prev] }))}
                      />
                      <span className="text-sm text-gray-700">{option.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Payout Quick Action Modal */}
        <Dialog open={!!selectedPayout} onOpenChange={(open) => { if (!open) setSelectedPayout(null); }}>
          <DialogContent className="p-0 gap-0 max-w-xl overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
            <DialogTitle className="sr-only">Payout Details</DialogTitle>
            <DialogDescription className="sr-only">Quick action for this payout.</DialogDescription>

            {selectedPayout && (
              <>
                {/* Header */}
                <div className="flex items-center gap-4 pl-5 pr-12 py-4 border-b border-[#E4E7EB]">
                  <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0 text-xs font-semibold text-gray-600">
                    {selectedPayout.freelancer_name.split(" ").map(n => n[0]).join("")}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h2 className="text-base font-semibold text-gray-900">{selectedPayout.freelancer_name}</h2>
                    <p className="text-sm text-gray-500 truncate">{selectedPayout.video_title}</p>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-100 text-amber-700 flex-shrink-0">
                    Needs review
                  </span>
                </div>

                {/* Content */}
                <div className="px-5 py-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-xs text-gray-500 mb-1">Amount</p>
                      <p className="text-xl font-bold text-gray-900">{formatCurrency(selectedPayout.amount)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 mb-1">Date</p>
                      <p className="text-sm font-medium text-gray-900">
                        {new Date(selectedPayout.created_at).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 mb-1">Email</p>
                      <p className="text-sm text-gray-900">{selectedPayout.freelancer_email}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 mb-1">Description</p>
                      <p className="text-sm text-gray-400 italic">None</p>
                    </div>
                  </div>
                </div>

                {/* Footer */}
                <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-gray-500 border border-gray-200 hover:text-red-600 hover:border-red-200 hover:bg-red-50"
                    onClick={() => {
                      const p = selectedPayout;
                      setSelectedPayout(null);
                      requestDeny(p);
                    }}
                  >
                    Deny
                  </Button>
                  <Button
                    size="sm"
                    className="bg-amber-100 text-amber-700 hover:bg-amber-200 shadow-none"
                    onClick={() => {
                      const p = selectedPayout;
                      setSelectedPayout(null);
                      requestApprove(p);
                    }}
                  >
                    Approve Payout
                  </Button>
                </div>
              </>
            )}
          </DialogContent>
        </Dialog>

        {/* Confirmation Dialog */}
        <AlertDialog open={!!confirmAction} onOpenChange={(open) => !open && setConfirmAction(null)}>
          <AlertDialogContent onClose={() => setConfirmAction(null)}>
            <AlertDialogHeader>
              <AlertDialogTitle>{confirmAction?.title}</AlertDialogTitle>
              <AlertDialogDescription>{confirmAction?.description}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                className="bg-gray-900 hover:bg-gray-800 text-white"
                onClick={() => {
                  confirmAction?.action();
                  setConfirmAction(null);
                }}
              >
                Confirm
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Deny Dialog with Reason */}
        <Dialog open={!!denyTarget} onOpenChange={(open) => { if (!open) { setDenyTarget(null); setDenyReason(""); } }}>
          <DialogContent className="p-0 gap-0 max-w-md overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
            <DialogTitle className="sr-only">Deny Payout</DialogTitle>
            <DialogDescription className="sr-only">Deny a payout and provide a reason.</DialogDescription>

            {/* Header */}
            <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
              <div className="flex-1">
                <h2 className="text-lg font-semibold text-gray-900">Deny Payout</h2>
                <p className="text-sm text-gray-500">
                  {denyTarget ? `${formatCurrency(denyTarget.amount)} for ${denyTarget.name}` : ""}
                </p>
              </div>
            </div>

            {/* Content */}
            <div className="px-5 py-4 space-y-4">
              <p className="text-sm text-gray-500">
                This payout will be denied and the freelancer will be notified. This action cannot be undone.
              </p>

              <div>
                <label htmlFor="economy-deny-reason" className="text-xs font-medium text-gray-500 mb-1.5 block">
                  Reason
                </label>
                <textarea
                  id="economy-deny-reason"
                  value={denyReason}
                  onChange={(e) => setDenyReason(e.target.value)}
                  placeholder="Let them know why this was denied..."
                  rows={3}
                  autoFocus
                  className="w-full rounded-lg border border-[#E4E7EB] bg-white px-3.5 py-2.5 text-sm shadow-sm placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary resize-none"
                />
              </div>
            </div>

            {/* Footer */}
            <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => { setDenyTarget(null); setDenyReason(""); }}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                className="bg-red-600 hover:bg-red-700 text-white"
                onClick={confirmDeny}
                disabled={!denyReason.trim()}
              >
                Deny Payout
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </PageContent>
    </PageLayout>
  );
}
