"use client";

export const dynamic = "force-dynamic";

import { useState, useEffect, useRef, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  Loader2,
  ArrowRight,
  Users,
  FolderOpen,
  Sparkles,
  ChevronDown,
} from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { useToast } from "@/hooks/use-toast";
import { MarketingFooter } from "@/components/marketing-footer";
import { createProCheckout } from "@/lib/stripe/checkout";
import { useProjectsQuery, type Project } from "@/hooks/use-projects";
import { SelectWorkspaceModal } from "@/components/pricing/select-workspace-modal";
import Image from "next/image";
import { getIcon } from "@/components/onboarding/utils";
import { PenLine, PartyPopper } from "lucide-react";
import posthog from "posthog-js";
import { IS_BETA } from "@/lib/pricing";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

function useAnimatedPrice(target: number, duration = 400) {
  const [value, setValue] = useState(target);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    const start = value;
    const diff = target - start;
    if (diff === 0) return;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(start + diff * eased));
      if (progress < 1) {
        rafRef.current = requestAnimationFrame(tick);
      }
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
  }, [target, duration]);

  return value;
}

export default function PricingPage() {
  const [isAnnual, setIsAnnual] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [workspaceModalOpen, setWorkspaceModalOpen] = useState(false);
  const [betaModalOpen, setBetaModalOpen] = useState(false);
  const pendingUpgradeRef = useRef(false);
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();

  const { data: projects = [] } = useProjectsQuery(user?.id ?? null);

  // Workspaces the current user owns and that are NOT already on pro.
  const ownedFreeWorkspaces = useMemo<Project[]>(() => {
    if (!user?.id) return [];
    return projects.filter(
      (p) => p.user_id === user.id && p.plan !== "pro" && p.plan !== "enterprise",
    );
  }, [projects, user?.id]);

  // Handle checkout cancelled redirect from Stripe
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("checkout") === "cancelled") {
      toast({ title: "Checkout cancelled", description: "No changes were made to your account." });
      window.history.replaceState({}, "", "/pricing");
    }
  }, [toast]);

  const monthlyPrice = 20;
  const annualMonthlyPrice = 15;
  const animatedPrice = useAnimatedPrice(isAnnual ? annualMonthlyPrice : monthlyPrice);

  const handleGetStarted = () => {
    router.push(user ? "/dashboard" : "/login?redirect=%2Fpricing");
  };

  const triggerCheckout = async (workspaceId: string) => {
    setCheckoutLoading(true);
    const billingPeriod = isAnnual ? "annual" : "monthly";
    posthog.capture("checkout_started", { billing_period: billingPeriod, workspace_id: workspaceId });
    try {
      await createProCheckout(billingPeriod, workspaceId);
    } catch (err) {
      posthog.captureException(err);
      toast({ title: "Checkout failed", description: (err as Error).message, variant: "destructive" });
    } finally {
      setCheckoutLoading(false);
    }
  };

  const startUpgradeFlow = () => {
    if (!user) {
      router.push("/login?redirect=%2Fpricing%3Fupgrade%3Dtrue");
      return;
    }
    if (IS_BETA) {
      setBetaModalOpen(true);
      return;
    }
    if (ownedFreeWorkspaces.length === 0) {
      toast({
        title: "No workspace to upgrade",
        description:
          "You need to own a workspace on the free plan to upgrade to Pro.",
        variant: "destructive",
      });
      return;
    }
    if (ownedFreeWorkspaces.length === 1) {
      triggerCheckout(ownedFreeWorkspaces[0].id);
      return;
    }
    setWorkspaceModalOpen(true);
  };

  const handleUpgrade = () => {
    // If auth or the projects list is still loading, queue the intent and
    // fire it once they resolve — clicking the button must never feel dead.
    if (authLoading) {
      pendingUpgradeRef.current = true;
      return;
    }
    startUpgradeFlow();
  };

  // Flush pending click once auth finishes resolving.
  useEffect(() => {
    if (authLoading) return;
    if (!pendingUpgradeRef.current) return;
    pendingUpgradeRef.current = false;
    startUpgradeFlow();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, user, ownedFreeWorkspaces.length]);

  // Auto-trigger checkout if user just logged in from upgrade button
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("upgrade") === "true" && user) {
      window.history.replaceState({}, "", "/pricing");
      startUpgradeFlow();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, ownedFreeWorkspaces.length]);

  return (
    <div className="h-screen overflow-y-auto bg-[#F0F2F8] flex flex-col min-h-screen">
      {/* Blue gradient hero header */}
      <div className="relative bg-gradient-to-b from-[#2563eb] via-[#3b82f6] to-[#60a5fa] pb-16">
        <nav className="relative z-10 w-full px-6 md:px-12 py-6 flex items-center justify-between gap-8">
          <div className="w-8 sm:hidden" />
          <Link href="/" className="inline-flex items-center gap-2.5">
            <Image src="/logo-inverted.png" alt="kloudboard" width={32} height={32} className="object-contain" />
            <span className="text-lg font-semibold text-white">kloudboard</span>
          </Link>
          <div className="hidden sm:flex items-center gap-8">
            <Link href="/pricing" className="text-sm font-medium text-white transition-colors">Pricing</Link>
            <Link href="/roadmap" className="text-sm text-white/90 hover:text-white transition-colors">Roadmap</Link>
            <Link href="/#features" className="text-sm text-white/90 hover:text-white transition-colors">Features</Link>
            <Link href="/#pricing" className="text-sm text-white/90 hover:text-white transition-colors">Beta Benefits</Link>
            <Link href="/#faq" className="text-sm text-white/90 hover:text-white transition-colors">FAQ</Link>
            <a href={user ? "/dashboard" : "/login"} className="text-sm font-medium text-white bg-white/20 hover:bg-white/30 backdrop-blur-sm px-4 py-2 rounded-full border border-white/30 transition-colors">
              Dashboard
            </a>
          </div>
          <button className="sm:hidden w-8 h-8 flex items-center justify-center text-white" onClick={() => setMobileMenuOpen(!mobileMenuOpen)}>
            {mobileMenuOpen ? (
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
            ) : (
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
            )}
          </button>
        </nav>

        {mobileMenuOpen && (
          <div className="sm:hidden absolute top-16 left-4 right-4 z-50 bg-white shadow-lg rounded-xl overflow-hidden border border-gray-200">
            <Link href="/" onClick={() => setMobileMenuOpen(false)} className="block px-6 py-4 text-gray-700 hover:bg-gray-50 border-b border-gray-100">Home</Link>
            <Link href="/pricing" onClick={() => setMobileMenuOpen(false)} className="block px-6 py-4 text-gray-900 font-medium hover:bg-gray-50 border-b border-gray-100">Pricing</Link>
            <Link href="/roadmap" onClick={() => setMobileMenuOpen(false)} className="block px-6 py-4 text-gray-700 hover:bg-gray-50 border-b border-gray-100">Roadmap</Link>
            <Link href="/#faq" onClick={() => setMobileMenuOpen(false)} className="block px-6 py-4 text-gray-700 hover:bg-gray-50">FAQ</Link>
          </div>
        )}

        <div className="relative z-10 pt-10 md:pt-16 pb-4 px-6 text-center">
          <h1 className="text-4xl md:text-5xl font-bold text-white tracking-tight mb-3" style={{ textShadow: "0 2px 10px rgba(0,0,0,0.1)" }}>
            Pricing
          </h1>
          <p className="text-base text-white/70 max-w-md mx-auto mb-8 text-balance">
            Start free, pay as you scale.
          </p>
        </div>

        {/* Wave transition */}
        <div className="absolute bottom-0 left-0 right-0">
          <svg viewBox="0 0 1440 60" className="w-full" preserveAspectRatio="none">
            <path fill="#F0F2F8" d="M0,30 C360,60 720,0 1080,30 C1260,45 1350,35 1440,30 L1440,60 L0,60 Z" />
          </svg>
        </div>
      </div>

      {/* Header + toggle */}
      <div className="pt-4 pb-8 md:pb-10 px-6 text-center">

        {/* Billing toggle */}
        <div className="flex justify-center">
          <div className="inline-flex items-center p-1 bg-white rounded-full shadow-sm border border-gray-200">
            <button
              onClick={() => setIsAnnual(false)}
              className={`px-5 py-2 rounded-full text-sm font-medium transition-all ${
                !isAnnual
                  ? "bg-gray-900 text-white shadow-sm"
                  : "text-gray-500 hover:text-gray-700"
              }`}
            >
              Monthly
            </button>
            <button
              onClick={() => setIsAnnual(true)}
              className={`px-5 py-2 rounded-full text-sm font-medium transition-all ${
                isAnnual
                  ? "bg-gray-900 text-white shadow-sm"
                  : "text-gray-500 hover:text-gray-700"
              }`}
            >
              Annual <span className={`text-xs ${isAnnual ? "text-blue-300" : "text-blue-500"}`}>· 3 months free</span>
            </button>
          </div>
        </div>
      </div>

      {/* Pricing cards */}
      <section className="px-6 pb-20 md:pb-28">
        <div className="max-w-5xl mx-auto grid md:grid-cols-3 gap-4 items-stretch">
          {/* Free */}
          <div className="bg-white rounded-2xl px-8 py-10 flex flex-col shadow-sm border border-white">
            <h3 className="text-xl font-bold text-gray-900">Free</h3>
            <p className="text-sm text-gray-500 mt-2 leading-relaxed min-h-[40px]">
              For small teams getting started
            </p>

            <div className="mt-10 flex items-baseline gap-1.5">
              <span className="text-5xl font-bold tracking-tight text-gray-900">
                $0
              </span>
            </div>
            <p className="text-[13px] text-gray-400 mt-2">
              No credit card required
            </p>

            <button
              className="w-full h-[46px] rounded-full text-sm font-semibold bg-gray-900 text-white hover:bg-gray-800 mt-8 transition-colors"
              onClick={handleGetStarted}
            >
              Get Started Free
            </button>

            <div className="mt-10 pt-8 border-t border-gray-100 flex-1">
              <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-5">
                Key features:
              </p>
              <ul className="space-y-4">
                <FeatureRow text="5 workspace seats" />
                <FeatureRow text="3 projects" />
                <FeatureRow text="10 GB storage" />
                <FeatureRow text="1,000 AI tokens" comingSoon />
              </ul>
            </div>
          </div>

          {/* Pro */}
          <div className="bg-white rounded-2xl px-8 py-10 flex flex-col relative z-10 shadow-lg ring-2 ring-gray-900">
            <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
              <span className="bg-gray-900 text-white text-[11px] font-semibold px-4 py-1.5 rounded-full tracking-wide">
                Best value
              </span>
            </div>

            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold text-gray-900">Pro</h3>
              {isAnnual && (
                <span className="text-[11px] font-semibold text-blue-600 bg-blue-50 px-2.5 py-1 rounded-full">
                  Save 25%
                </span>
              )}
            </div>
            <p className="text-sm text-gray-500 mt-2 leading-relaxed min-h-[40px]">
              Scale your team without limits
            </p>

            <div className="mt-10">
              <div className="flex items-baseline gap-1.5">
                <span className="text-5xl font-bold tracking-tight text-gray-900 tabular-nums">
                  ${animatedPrice}
                </span>
                <span className="text-sm text-gray-400">
                  per seat/mo
                </span>
              </div>
            </div>
            <p className="text-[13px] text-gray-400 mt-2">
              {isAnnual
                ? "Billed as $180/year, cancel anytime"
                : "Billed monthly, cancel anytime"}
            </p>

            <button
              className="w-full h-[46px] rounded-full text-sm font-semibold bg-gray-900 text-white hover:bg-gray-800 mt-8 transition-colors disabled:opacity-50"
              onClick={handleUpgrade}
              disabled={checkoutLoading}
            >
              {checkoutLoading ? (
                <span className="flex items-center justify-center">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Processing...
                </span>
              ) : (
                "Upgrade to Pro"
              )}
            </button>

            <div className="mt-10 pt-8 border-t border-gray-100 flex-1">
              <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-5">
                Everything in Free +
              </p>
              <ul className="space-y-4">
                <FeatureRow text="Unlimited seats" highlighted />
                <FeatureRow text="Unlimited projects" highlighted />
                <FeatureRow text="+50 GB storage per seat" highlighted />
                <FeatureRow text="+10,000 AI tokens per seat/mo" highlighted comingSoon />
                <FeatureRow text="Priority support" highlighted />
              </ul>

              <div className="mt-8 pt-6 border-t border-gray-100">
                <p className="text-[13px] text-gray-900 font-medium mb-4">
                  Top-ups:
                </p>
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="text-gray-500">+1 TB storage</span>
                    <span className="font-semibold text-gray-900">$10</span>
                  </div>
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="text-gray-500">+10,000 AI tokens</span>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-gray-900">$10</span>
                      <span className="text-[10px] font-medium text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded-full">Soon</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Enterprise */}
          <div className="bg-white rounded-2xl px-8 py-10 flex flex-col shadow-sm border border-white">
            <h3 className="text-xl font-bold text-gray-900">Enterprise</h3>
            <p className="text-sm text-gray-500 mt-2 leading-relaxed min-h-[40px]">
              Built for large orgs needing flexibility, scale, and governance.
            </p>

            <div className="mt-10 flex items-baseline gap-1.5">
              <span className="text-5xl font-bold tracking-tight text-gray-900">
                Custom
              </span>
            </div>
            <p className="text-[13px] text-gray-400 mt-2">Flexible plans</p>

            <button
              className="w-full h-[46px] rounded-full text-sm font-semibold bg-gray-900 text-white hover:bg-gray-800 mt-8 transition-colors"
              onClick={() => router.push("/contact")}
            >
              Book a demo
            </button>

            <div className="mt-10 pt-8 border-t border-gray-100 flex-1">
              <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-5">
                Everything in Pro +
              </p>
              <ul className="space-y-4">
                <FeatureRow text="Dedicated Slack channel with our team" />
                <FeatureRow text="Custom integrations" />
                <FeatureRow text="SLA & onboarding" />
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Replace your tool stack */}
      <section className="px-6 pb-20 md:pb-28">
        <div className="max-w-3xl mx-auto">
          <h2 className="text-3xl md:text-[2.75rem] font-bold text-gray-900 text-center mb-3 tracking-tight leading-tight">
            Replace your entire tool stack
          </h2>
          <p className="text-sm text-gray-500 text-center max-w-lg mx-auto mb-3">
            Stop paying for 6+ separate subscriptions. kloudboard bundles
            everything your team needs into one platform.
          </p>
          <p className="text-xs text-gray-400 text-center mb-14">
            Prices shown are the cheapest available plan for each tool.
          </p>

          <div className="bg-white rounded-2xl overflow-hidden shadow-sm">
            <div className="divide-y divide-gray-100">
              {replacedTools.map((tool, i) => (
                <div
                  key={tool.name}
                  className="flex items-center justify-between px-6 py-4"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="h-9 w-9 rounded-lg bg-gray-50 flex items-center justify-center shrink-0">
                      <ToolIcon tool={tool} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-900">
                        {tool.name}
                      </p>
                      <p className="text-xs text-gray-400">{tool.use}</p>
                    </div>
                  </div>
                  <p className="text-sm font-semibold text-gray-900 shrink-0 ml-4">
                    {tool.price}
                    <span className="text-xs font-normal text-gray-400">
                      {" "}/user/mo
                    </span>
                  </p>
                </div>
              ))}
            </div>

            <div className="border-t border-gray-100 px-6 py-5 bg-gray-50 flex items-center justify-between">
              <p className="text-sm font-semibold text-gray-900">
                Total cost per user
              </p>
              <p className="text-lg font-bold text-red-500 line-through decoration-red-400/60">
                $130+
                <span className="text-sm font-normal text-gray-400 no-underline">
                  {" "}/user/mo
                </span>
              </p>
            </div>
          </div>

          {/* kloudboard row */}
          <div className="mt-4 rounded-2xl bg-gray-900 px-6 py-6 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                <Image
                  src="/logo-inverted.png"
                  alt="kloudboard"
                  width={20}
                  height={20}
                  className="object-contain"
                />
              </div>
              <div>
                <p className="text-base font-semibold text-white">
                  kloudboard
                </p>
                <p className="text-sm text-white/60">
                  All of the above, one platform
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-3xl font-bold text-white">
                $20
                <span className="text-base font-normal text-white/50">
                  /user/mo
                </span>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="px-6 pb-20 md:pb-28">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-3xl md:text-[2.75rem] font-bold text-gray-900 text-center mb-3 tracking-tight leading-tight">
            How pricing works
          </h2>
          <p className="text-sm text-gray-500 text-center max-w-lg mx-auto mb-14">
            One workspace, shared resources. No double billing — each user
            exists once.
          </p>

          <div className="grid sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-2xl p-8 shadow-sm">
              <div className="h-12 w-12 rounded-xl bg-gray-900 flex items-center justify-center mb-6">
                <Users className="h-5 w-5 text-white" />
              </div>
              <h3 className="text-base font-semibold text-gray-900 mb-2">
                Per-seat billing
              </h3>
              <p className="text-sm text-gray-500 leading-relaxed">
                Each seat is one person. Add or remove anytime — Free includes 5, Pro is unlimited.
              </p>
            </div>
            <div className="bg-white rounded-2xl p-8 shadow-sm">
              <div className="h-12 w-12 rounded-xl bg-gray-900 flex items-center justify-center mb-6">
                <FolderOpen className="h-5 w-5 text-white" />
              </div>
              <h3 className="text-base font-semibold text-gray-900 mb-2">
                Pooled storage
              </h3>
              <p className="text-sm text-gray-500 leading-relaxed">
                Storage is shared across the workspace. Pro adds 50 GB per seat. Top up 1 TB for $10/mo.
              </p>
            </div>
            <div className="bg-white rounded-2xl p-8 shadow-sm">
              <div className="h-12 w-12 rounded-xl bg-gray-900 flex items-center justify-center mb-6">
                <Sparkles className="h-5 w-5 text-white" />
              </div>
              <h3 className="text-base font-semibold text-gray-900 mb-2">
                Token pool
              </h3>
              <p className="text-sm text-gray-500 leading-relaxed">
                AI tokens are shared across the team. Pro adds 10,000 per seat each month. One number to track.
              </p>
            </div>
          </div>

          {/* Example */}
          <div className="mt-6 bg-white rounded-2xl overflow-hidden shadow-sm">
            <div className="px-8 py-5 border-b border-gray-100">
              <span className="text-sm font-semibold text-gray-900">
                Example
              </span>
              <span className="text-sm text-gray-400 ml-2">
                — 7 Pro seats on monthly billing
              </span>
            </div>
            <div className="grid sm:grid-cols-3 divide-x divide-gray-100">
              <div className="px-8 py-6">
                <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-2">
                  Monthly cost
                </p>
                <p className="text-3xl font-bold text-gray-900 tracking-tight">
                  $140
                  <span className="text-base font-normal text-gray-400">/mo</span>
                </p>
              </div>
              <div className="px-8 py-6">
                <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-2">
                  Total storage
                </p>
                <p className="text-3xl font-bold text-gray-900 tracking-tight">360 GB</p>
                <p className="text-xs text-gray-400 mt-1">10 base + 7 x 50 GB</p>
              </div>
              <div className="px-8 py-6">
                <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-2">
                  AI tokens
                </p>
                <p className="text-3xl font-bold text-gray-900 tracking-tight">
                  70k
                  <span className="text-base font-normal text-gray-400">/mo</span>
                </p>
                <p className="text-xs text-gray-400 mt-1">7 x 10,000 tokens</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Compare plans */}
      <section className="px-6 pb-20 md:pb-28">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-3xl md:text-[2.75rem] font-bold text-gray-900 text-center mb-14 tracking-tight leading-tight">
            Compare plans
          </h2>

          <div className="bg-white rounded-2xl overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-100">
                    <th className="text-left px-6 py-5 text-[13px] font-medium text-gray-400 w-[40%]">
                      Platform
                    </th>
                    <th className="text-left px-6 py-5 text-[13px] font-semibold text-gray-900 w-[20%]">
                      Free
                    </th>
                    <th className="text-left px-6 py-5 text-[13px] font-semibold text-gray-900 w-[20%]">
                      Pro
                    </th>
                    <th className="text-left px-6 py-5 text-[13px] font-semibold text-gray-900 w-[20%]">
                      Enterprise
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <CompareSectionHeader label="Usage" />
                  <CompareRow feature="Workspace seats" free="5" pro="Unlimited" enterprise="Unlimited" striped />
                  <CompareRow feature="Projects" free="3" pro="Unlimited" enterprise="Unlimited" />
                  <CompareRow feature="Storage pool" free="10 GB" pro="+50 GB/seat" enterprise="Custom" striped />
                  <CompareRow feature="AI token pool" free="1,000" pro="+10k/seat/mo" enterprise="Custom" />

                  <CompareSectionHeader label="Features" />
                  <CompareRow feature="Private projects" free={true} pro={true} enterprise={true} striped />
                  <CompareRow feature="Member permissions" free={true} pro={true} enterprise={true} />
                  <CompareRow feature="Payments" free={true} pro={true} enterprise={true} striped />
                  <CompareRow feature="Storage top-ups" free={false} pro={true} enterprise={true} />
                  <CompareRow feature="Token top-ups" free={false} pro={true} enterprise={true} striped />

                  <CompareSectionHeader label="Support" />
                  <CompareRow feature="Priority support" free={false} pro={true} enterprise={true} striped />
                  <CompareRow feature="Dedicated Slack channel" free={false} pro={false} enterprise={true} />
                  <CompareRow feature="Custom integrations" free={false} pro={false} enterprise={true} striped />
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* CTA section */}
      <section className="relative px-6 pb-20 md:pb-28" style={{ clipPath: "inset(0)" }}>
        {/* Warm gradient glow — clipped to section */}
        <div className="absolute -bottom-32 -right-32 w-[600px] h-[400px] rounded-full bg-gradient-to-tl from-orange-200/40 via-amber-100/30 to-transparent blur-3xl pointer-events-none" />

        <div className="max-w-3xl mx-auto bg-white rounded-2xl p-10 md:p-16 text-center relative shadow-sm">
          <h2 className="text-3xl md:text-[2.75rem] font-bold text-gray-900 tracking-tight leading-tight mb-4">
            <span className="font-light">Ready to</span>{" "}
            <span className="font-semibold">get started?</span>
          </h2>
          <p className="text-gray-500 max-w-md mx-auto mb-8 text-balance">
            Join creative teams already using kloudboard to manage projects, pay their team, and communicate — all in one place.
          </p>
          <Link
            href={user ? "https://app.kloudboard.com/dashboard" : "https://app.kloudboard.com/login?mode=signup"}
            className="inline-flex items-center gap-2 bg-gray-900 text-white hover:bg-gray-800 font-semibold px-8 py-3.5 rounded-full text-base transition-colors"
          >
            Get Early Access
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      {/* FAQ */}
      <section className="px-6 pb-20 md:pb-28">
        <div className="max-w-2xl mx-auto">
          <h2 className="text-3xl md:text-[2.75rem] font-bold text-gray-900 text-center mb-14 tracking-tight leading-tight">
            Frequently asked questions
          </h2>
          <div className="bg-white rounded-2xl overflow-hidden shadow-sm">
            {faqs.map((faq, i) => (
              <FaqItem
                key={i}
                q={faq.q}
                a={faq.a}
                isOpen={openFaq === i}
                onToggle={() => setOpenFaq(openFaq === i ? null : i)}
                isLast={i === faqs.length - 1}
              />
            ))}
          </div>
        </div>
      </section>

      <MarketingFooter />

      <SelectWorkspaceModal
        open={workspaceModalOpen}
        onClose={() => setWorkspaceModalOpen(false)}
        workspaces={ownedFreeWorkspaces}
        loading={checkoutLoading}
        onConfirm={(workspaceId) => {
          setWorkspaceModalOpen(false);
          triggerCheckout(workspaceId);
        }}
      />

      {/* Beta modal — shown instead of Stripe checkout while IS_BETA is true */}
      <Dialog open={betaModalOpen} onOpenChange={setBetaModalOpen}>
        <DialogContent className="p-0 gap-0 w-[360px] max-w-sm overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
          <DialogTitle className="sr-only">Open Beta</DialogTitle>
          <DialogDescription className="sr-only">All Pro features are free during open beta</DialogDescription>
          <div className="px-6 pt-8 pb-6 flex flex-col items-center text-center">
            <div className="h-12 w-12 rounded-full bg-blue-50 flex items-center justify-center mb-4">
              <PartyPopper className="h-6 w-6 text-blue-600" />
            </div>
            <h2 className="text-lg font-semibold text-gray-900 mb-2">
              Everything is free during Beta!
            </h2>
            <p className="text-sm text-gray-500 mb-4">
              All Pro features are unlocked for everyone while kloudboard is in open beta. No credit card needed.
            </p>
            <a href="mailto:support@kloudboard.com" className="text-[13px] text-gray-400 hover:text-gray-600 transition-colors">
              support@kloudboard.com
            </a>
          </div>
          <div className="px-6 py-3 border-t border-gray-100 bg-gray-50">
            <Button
              size="sm"
              className="w-full bg-gray-900 text-white hover:bg-gray-800"
              onClick={() => {
                setBetaModalOpen(false);
                router.push("/dashboard");
              }}
            >
              Go to Dashboard
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ToolIcon({ tool }: { tool: (typeof replacedTools)[number] }) {
  if (tool.iconName) {
    const icon = getIcon(tool.iconName, tool.customIcon);
    if (icon) {
      return (
        <svg role="img" viewBox="0 0 24 24" className="h-4 w-4" fill="#1f2937">
          <path d={icon.path} />
        </svg>
      );
    }
  }
  if (tool.lucideIcon === "pen-line") return <PenLine className="h-4 w-4 text-gray-700" />;
  return null;
}

function FeatureRow({
  text,
  highlighted,
  comingSoon,
}: {
  text: string;
  highlighted?: boolean;
  comingSoon?: boolean;
}) {
  return (
    <li className="flex items-center gap-3">
      <Check
        className={`h-4 w-4 shrink-0 ${highlighted ? "text-blue-500" : "text-gray-400"}`}
      />
      <span className="text-[13px] text-gray-600">{text}</span>
      {comingSoon && (
        <span className="text-[10px] font-medium text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded-full shrink-0">
          Soon
        </span>
      )}
    </li>
  );
}

function FaqItem({
  q,
  a,
  isOpen,
  onToggle,
  isLast,
}: {
  q: string;
  a: string;
  isOpen: boolean;
  onToggle: () => void;
  isLast?: boolean;
}) {
  return (
    <div className={isLast ? "" : "border-b border-gray-100"}>
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between px-6 py-5 text-left group"
      >
        <span className="text-sm font-medium text-gray-900 pr-4 group-hover:text-gray-600 transition-colors">
          {q}
        </span>
        <ChevronDown
          className={`h-4 w-4 text-gray-400 shrink-0 transition-transform duration-200 ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>
      {isOpen && (
        <p className="text-sm text-gray-500 leading-relaxed px-6 pb-5 pr-12">{a}</p>
      )}
    </div>
  );
}

function CompareSectionHeader({ label }: { label: string }) {
  return (
    <tr>
      <td colSpan={4} className="px-6 pt-8 pb-3 border-b border-gray-100">
        <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">
          {label}
        </span>
      </td>
    </tr>
  );
}

function CompareRow({
  feature,
  free,
  pro,
  enterprise,
  striped,
}: {
  feature: string;
  free: string | boolean;
  pro: string | boolean;
  enterprise: string | boolean;
  striped?: boolean;
}) {
  const renderCell = (val: string | boolean) => {
    if (typeof val === "boolean") {
      return val ? (
        <Check className="h-4 w-4 text-gray-900" />
      ) : (
        <span className="text-gray-300">&mdash;</span>
      );
    }
    return (
      <span className="text-gray-600">
        {val}
      </span>
    );
  };

  const bg = striped ? "bg-gray-50/50" : "bg-white";

  return (
    <tr className={bg}>
      <td className="px-6 py-4 text-[13px] font-medium text-gray-700">
        {feature}
      </td>
      <td className="px-6 py-4 text-[13px]">{renderCell(free)}</td>
      <td className="px-6 py-4 text-[13px]">{renderCell(pro)}</td>
      <td className="px-6 py-4 text-[13px]">{renderCell(enterprise)}</td>
    </tr>
  );
}

const replacedTools: {
  name: string;
  use: string;
  price: string;
  iconName?: string;
  customIcon?: boolean;
  lucideIcon?: "pen-line";
}[] = [
  { name: "Notion / Monday", use: "Project management & client portals", price: "$36", iconName: "notion" },
  { name: "Frame.io", use: "Video review & approval", price: "$15", iconName: "frameio", customIcon: true },
  { name: "DocuSign", use: "Contracts & e-signatures", price: "$15", lucideIcon: "pen-line" },
  { name: "Slack", use: "Team messaging & client comms", price: "$9", iconName: "slack" },
  { name: "Google Drive / Dropbox", use: "Cloud file storage — per TB", price: "$12", iconName: "googledrive" },
  { name: "ChatGPT / Claude", use: "AI assistant & content generation", price: "$25", iconName: "openai" },
  { name: "Loom", use: "Screen recording & async video", price: "$18", iconName: "loom" },
];

const faqs = [
  {
    q: "Can I stay on the Free plan forever?",
    a: "Yes. Free is not a trial — it includes 5 seats, 3 projects, 10 GB storage, and 1,000 AI tokens. You only pay when you need more.",
  },
  {
    q: "How does per-seat billing work?",
    a: "Each person in your workspace is one seat. On the Pro plan, every seat costs $20/mo or $180/year ($15/mo — 25% off), plus 50 GB storage and 10,000 AI tokens to the shared pool. No double billing — a user is counted once regardless of how many projects they're in.",
  },
  {
    q: "What happens to unused AI tokens?",
    a: "On the Free plan, your 1,000 tokens are a one-time pool that persists until used. On Pro, tokens are refreshed monthly based on your seat count. Unused tokens from the previous cycle carry over.",
  },
  {
    q: "How does project privacy work?",
    a: "Projects are private by default. Members only see projects they're explicitly added to. Owners and admins can see everything. A freelancer added to Project A literally cannot see that Project B exists.",
  },
  {
    q: "Can I add more storage or tokens without adding seats?",
    a: "Yes. Pro workspaces can purchase top-ups anytime: +1 TB storage for $10/mo or +10,000 AI tokens for $10. These are added directly to the shared pool.",
  },
  {
    q: "What payment methods do you accept?",
    a: "All major credit and debit cards, plus Apple Pay and Google Pay via Stripe.",
  },
];
