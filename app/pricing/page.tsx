"use client";

export const dynamic = "force-dynamic";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Check,
  Loader2,
  ArrowRight,
  Users,
  FolderOpen,
  Sparkles,
  Shield,
  Headphones,
  CreditCard,
  ChevronDown,
  Minus,
} from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { MarketingFooter } from "@/components/marketing-footer";
import Image from "next/image";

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
      // ease-out cubic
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
  const router = useRouter();
  const { user } = useAuth();

  const monthlyPrice = 10;
  const annualTotalPrice = 100;
  const animatedPrice = useAnimatedPrice(isAnnual ? annualTotalPrice : monthlyPrice);

  const handleGetStarted = () => {
    router.push(user ? "/dashboard" : "/login?mode=signup");
  };

  const handleUpgrade = () => {
    if (!user) {
      router.push("/login?mode=signup");
      return;
    }
    router.push("/dashboard");
  };

  return (
    <div className="h-screen overflow-y-auto bg-white">
      {/* Nav */}
      <header className="sticky top-0 z-50 bg-[#2563eb]">
        <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <Image
              src="/logo-inverted.png"
              alt="kloudboard"
              width={26}
              height={26}
              className="object-contain"
            />
            <span className="text-sm font-semibold text-white">
              kloudboard
            </span>
          </Link>

          <nav className="flex items-center gap-6">
            <Link
              href="/blog"
              className="text-sm text-white/80 hover:text-white transition-colors hidden sm:block"
            >
              Blog
            </Link>
            <Link
              href="/pricing"
              className="text-sm font-medium text-white hidden sm:block"
            >
              Pricing
            </Link>
            <Link
              href={user ? "/dashboard" : "/login?mode=signup"}
              className="text-sm font-medium bg-white text-[#2563eb] px-3.5 py-1.5 rounded-lg hover:bg-white/90 transition-colors"
            >
              {user ? "Dashboard" : "Get started"}
            </Link>
          </nav>
        </div>
      </header>

      {/* Header */}
      <section className="pt-20 pb-6 md:pt-28 md:pb-8 text-center px-6">
        <h1 className="text-4xl md:text-5xl font-bold text-gray-900 tracking-tight">
          Pricing
        </h1>
        <p className="text-base text-gray-500 mt-4 max-w-md mx-auto">
          Start for free. Upgrade to get the capacity that exactly matches your
          team&apos;s needs.
        </p>
      </section>

      {/* Billing toggle */}
      <div className="flex justify-center pt-6 pb-14 md:pb-16">
        <div className="inline-flex items-center p-1 bg-gray-100 rounded-full">
          <button
            onClick={() => setIsAnnual(false)}
            className={`px-5 py-2 rounded-full text-sm font-medium transition-all ${
              !isAnnual
                ? "bg-white text-gray-900 shadow-sm"
                : "text-gray-500 hover:text-gray-700"
            }`}
          >
            Monthly
          </button>
          <button
            onClick={() => setIsAnnual(true)}
            className={`px-5 py-2 rounded-full text-sm font-medium transition-all ${
              isAnnual
                ? "bg-white text-gray-900 shadow-sm"
                : "text-gray-500 hover:text-gray-700"
            }`}
          >
            Annual <span className="text-xs text-blue-600">· 2 months free</span>
          </button>
        </div>
      </div>

      {/* Pricing cards */}
      <section className="px-6 pb-28 md:pb-36">
        <div className="max-w-5xl mx-auto grid md:grid-cols-3 gap-4 items-stretch">
          {/* Free */}
          <div className="border border-[#E4E7EB] bg-white rounded-2xl px-8 py-10 flex flex-col">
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

            <Button
              className="w-full h-[46px] rounded-lg text-sm font-semibold bg-gray-900 text-white hover:bg-gray-800 mt-8"
              onClick={handleGetStarted}
            >
              Get Started Free
            </Button>

            <div className="mt-10 pt-8 border-t border-[#E4E7EB] flex-1">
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
          <div className="border-2 border-gray-900 bg-white rounded-2xl px-8 py-10 flex flex-col relative z-10">
            <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
              <span className="bg-gray-900 text-white text-[11px] font-semibold px-4 py-1.5 rounded-full tracking-wide">
                Best value
              </span>
            </div>

            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold text-gray-900">Pro</h3>
              {isAnnual && (
                <span className="text-[11px] font-semibold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full">
                  Save $20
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
                  {isAnnual ? "per seat/year" : "per seat/mo"}
                </span>
              </div>
            </div>
            <p className="text-[13px] text-gray-400 mt-2">
              {isAnnual
                ? "Billed annually, cancel anytime"
                : "Billed monthly, cancel anytime"}
            </p>

            <Button
              className="w-full h-[46px] rounded-lg text-sm font-semibold bg-gray-900 text-white hover:bg-gray-800 mt-8"
              onClick={handleUpgrade}
              disabled={checkoutLoading}
            >
              {checkoutLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Processing...
                </>
              ) : (
                "Upgrade to Pro"
              )}
            </Button>

            <div className="mt-10 pt-8 border-t border-gray-200 flex-1">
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

              <div className="mt-8 pt-6 border-t border-gray-200">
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
          <div className="border border-[#E4E7EB] bg-white rounded-2xl px-8 py-10 flex flex-col">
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

            <Button
              className="w-full h-[46px] rounded-lg text-sm font-semibold bg-gray-900 text-white hover:bg-gray-800 mt-8"
              onClick={() => router.push("/contact")}
            >
              Book a demo
            </Button>

            <div className="mt-10 pt-8 border-t border-[#E4E7EB] flex-1">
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

      {/* How it works */}
      <section className="px-6 pb-28 md:pb-36">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-2xl md:text-3xl font-bold text-gray-900 text-center mb-3">
            How pricing works
          </h2>
          <p className="text-sm text-gray-500 text-center max-w-lg mx-auto mb-14">
            One workspace, shared resources. No double billing — each user
            exists once.
          </p>

          <div className="grid sm:grid-cols-3 gap-6">
            <div className="bg-white rounded-2xl border border-[#E4E7EB] p-8">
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
            <div className="bg-white rounded-2xl border border-[#E4E7EB] p-8">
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
            <div className="bg-white rounded-2xl border border-[#E4E7EB] p-8">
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
          <div className="mt-8 bg-gray-50 rounded-2xl border border-[#E4E7EB] overflow-hidden">
            <div className="px-8 py-5 border-b border-[#E4E7EB]">
              <span className="text-sm font-semibold text-gray-900">
                Example
              </span>
              <span className="text-sm text-gray-400 ml-2">
                — 7 Pro seats on monthly billing
              </span>
            </div>
            <div className="grid sm:grid-cols-3 divide-x divide-[#E4E7EB]">
              <div className="px-8 py-6">
                <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-2">
                  Monthly cost
                </p>
                <p className="text-3xl font-bold text-gray-900 tracking-tight">
                  $70
                  <span className="text-base font-normal text-gray-400">/mo</span>
                </p>
              </div>
              <div className="px-8 py-6">
                <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-2">
                  Total storage
                </p>
                <p className="text-3xl font-bold text-gray-900 tracking-tight">360 GB</p>
                <p className="text-xs text-gray-400 mt-1">10 base + 7 × 50 GB</p>
              </div>
              <div className="px-8 py-6">
                <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-2">
                  AI tokens
                </p>
                <p className="text-3xl font-bold text-gray-900 tracking-tight">
                  70k
                  <span className="text-base font-normal text-gray-400">/mo</span>
                </p>
                <p className="text-xs text-gray-400 mt-1">7 × 10,000 tokens</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Compare plans */}
      <section className="px-6 pb-28 md:pb-36">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-2xl md:text-3xl font-bold text-gray-900 text-center mb-14">
            Compare plans
          </h2>

          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-[#E4E7EB]">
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
                {/* Usage section */}
                <CompareSectionHeader label="Usage" />
                <CompareRow
                  feature="Workspace seats"
                  free="5"
                  pro="Unlimited"
                  enterprise="Unlimited"
                  striped
                />
                <CompareRow
                  feature="Projects"
                  free="3"
                  pro="Unlimited"
                  enterprise="Unlimited"
                />
                <CompareRow
                  feature="Storage pool"
                  free="10 GB"
                  pro="+50 GB/seat"
                  enterprise="Custom"
                  striped
                />
                <CompareRow
                  feature="AI token pool"
                  free="1,000"
                  pro="+10k/seat/mo"
                  enterprise="Custom"
                />

                {/* Features section */}
                <CompareSectionHeader label="Features" />
                <CompareRow
                  feature="Private projects"
                  free={true}
                  pro={true}
                  enterprise={true}
                  striped
                />
                <CompareRow
                  feature="Member permissions"
                  free={true}
                  pro={true}
                  enterprise={true}
                />
                <CompareRow
                  feature="Payments"
                  free={true}
                  pro={true}
                  enterprise={true}
                  striped
                />
                <CompareRow
                  feature="Storage top-ups"
                  free={false}
                  pro={true}
                  enterprise={true}
                />
                <CompareRow
                  feature="Token top-ups"
                  free={false}
                  pro={true}
                  enterprise={true}
                  striped
                />

                {/* Support section */}
                <CompareSectionHeader label="Support" />
                <CompareRow
                  feature="Priority support"
                  free={false}
                  pro={true}
                  enterprise={true}
                  striped
                />
                <CompareRow
                  feature="Dedicated Slack channel"
                  free={false}
                  pro={false}
                  enterprise={true}
                />
                <CompareRow
                  feature="Custom integrations"
                  free={false}
                  pro={false}
                  enterprise={true}
                  striped
                />
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="px-6 pb-28 md:pb-36">
        <div className="max-w-2xl mx-auto">
          <h2 className="text-2xl md:text-3xl font-bold text-gray-900 text-center mb-14">
            Frequently asked questions
          </h2>
          <div className="border-t border-[#E4E7EB]">
            {faqs.map((faq, i) => (
              <FaqItem
                key={i}
                q={faq.q}
                a={faq.a}
                isOpen={openFaq === i}
                onToggle={() => setOpenFaq(openFaq === i ? null : i)}
              />
            ))}
          </div>
        </div>
      </section>

      <MarketingFooter />
    </div>
  );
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
        className={`h-4 w-4 shrink-0 ${highlighted ? "text-blue-600" : "text-gray-400"}`}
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
}: {
  q: string;
  a: string;
  isOpen: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="border-b border-[#E4E7EB]">
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between py-5 text-left group"
      >
        <span className="text-sm font-medium text-gray-900 pr-4 group-hover:text-blue-600 transition-colors">
          {q}
        </span>
        <ChevronDown
          className={`h-4 w-4 text-gray-400 shrink-0 transition-transform duration-200 ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>
      {isOpen && (
        <p className="text-sm text-gray-500 leading-relaxed pb-5 pr-8">{a}</p>
      )}
    </div>
  );
}

function CompareSectionHeader({ label }: { label: string }) {
  return (
    <tr>
      <td colSpan={4} className="px-6 pt-10 pb-3 border-b border-[#E4E7EB]">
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
        <span className="text-gray-300">—</span>
      );
    }
    return (
      <span className="text-gray-600">
        {val}
      </span>
    );
  };

  const bg = striped ? "bg-gray-50/70" : "bg-white";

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

const faqs = [
  {
    q: "Can I stay on the Free plan forever?",
    a: "Yes. Free is not a trial — it includes 5 seats, 3 projects, 10 GB storage, and 1,000 AI tokens. You only pay when you need more.",
  },
  {
    q: "How does per-seat billing work?",
    a: "Each person in your workspace is one seat. On the Pro plan, every seat costs $10/mo or $100/year (~$8/mo), plus 50 GB storage and 10,000 AI tokens to the shared pool. No double billing — a user is counted once regardless of how many projects they're in.",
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
