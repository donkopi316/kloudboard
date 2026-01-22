"use client";

import React, {
  useState,
  useRef,
  useEffect,
  createContext,
  useContext,
} from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import Image from "next/image";
import { Suspense } from "react";
import {
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  CreditCard,
  LayoutGrid,
  MessageSquare,
  DollarSign,
  Folder,
  Calendar,
  Check,
  TrendingUp,
  Play,
} from "lucide-react";
import * as simpleIcons from "simple-icons";
import Link from "next/link";
import {
  PaymentDemo,
  EconomyDemo,
  DriveDemo,
  ChatDemo,
  CalendarDemo,
  BoardDemo,
  ReviewDemo,
} from "@/components/landing/feature-demos";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { normalCall } from "@/lib/axios";

const WaitlistCountContext = createContext<number | null>(null);

function useWaitlistCount() {
  return useContext(WaitlistCountContext);
}

const replacedTools = [
  { name: "Trello", iconName: "trello", color: "#0052CC" },
  { name: "Asana", iconName: "asana", color: "#F06A6A" },
  { name: "Meet", iconName: "googlemeet", color: "#00897B" },
  { name: "Notion", iconName: "notion", color: "#000000" },
  { name: "Slack", iconName: "slack", color: "#4A154B" },
  { name: "Discord", iconName: "discord", color: "#5865F2" },
  { name: "Drive", iconName: "googledrive", color: "#4285F4" },
  { name: "Dropbox", iconName: "dropbox", color: "#0061FF" },
  { name: "Loom", iconName: "loom", color: "#625DF5" },
  { name: "Docs", iconName: "googledocs", color: "#4285F4" },
  { name: "PayPal", iconName: "paypal", color: "#00457C" },
  { name: "Revolut", iconName: "revolut", color: "#0075EB" },
  { name: "Calendar", iconName: "googlecalendar", color: "#4285F4" },
  { name: "Frame.io", iconName: "frameio", color: "#000000" },
  { name: "Books", iconName: "quickbooks", color: "#2CA01C" },
  { name: "WhatsApp", iconName: "whatsapp", color: "#25D366" },
];

const customIcons: Record<string, { path: string; hex: string }> = {
  frameio: {
    path: "M5 5C5 4.44772 5.44772 4 6 4C6.55228 4 7 4.44772 7 5V19C7 19.5523 6.55228 20 6 20C5.44772 20 5 19.5523 5 19V5ZM9 7C9 6.44772 9.44772 6 10 6C10.5523 6 11 6.44772 11 7V17C11 17.5523 10.5523 18 10 18C9.44772 18 9 17.5523 9 17V7ZM13 9C13 8.44772 13.4477 8 14 8C14.5523 8 15 8.44772 15 9V15C15 15.5523 14.5523 16 14 16C13.4477 16 13 15.5523 13 15V9ZM17 11C17 10.4477 17.4477 10 18 10C18.5523 10 19 10.4477 19 11V13C19 13.5523 18.5523 14 18 14C17.4477 14 17 13.5523 17 13V11Z",
    hex: "000000",
  },
};

function getSimpleIcon(iconName: string) {
  if (customIcons[iconName]) {
    return customIcons[iconName];
  }
  const key = `si${iconName.charAt(0).toUpperCase()}${iconName.slice(
    1,
  )}` as keyof typeof simpleIcons;
  return simpleIcons[key] as { path: string; hex: string } | undefined;
}

const features = [
  {
    id: "board",
    icon: LayoutGrid,
    title: "Kanban Board",
    subtitle: "Highly Automatable & Fully Customizable",
    description:
      "Organize content production with drag-and-drop simplicity. Add custom fields, labels, automations, and collaborate in real-time with your team.",
    demo: BoardDemo,
  },
  {
    id: "payments",
    icon: CreditCard,
    title: "Payment Distribution",
    subtitle: "Stop Wasting Time Sending Payments Manually",
    description:
      "Automate global payouts to your team in 180+ countries. Pay via PayPal, Revolut, bank transfer, or crypto with automatic currency conversion.",
    demo: PaymentDemo,
  },
  {
    id: "chat",
    icon: MessageSquare,
    title: "Chat Environment",
    subtitle: "Communication Synced With All Platform Features",
    description:
      "Channels and DMs that integrate with your projects. Tag team members, share files, and keep conversations in context.",
    demo: ChatDemo,
  },
  {
    id: "economy",
    icon: DollarSign,
    title: "Economy",
    subtitle: "Manage And Track Team-Related Costs And Revenue",
    description:
      "See your income and expenses at a glance. Track project profitability, forecast cash flow, and understand your creative business finances.",
    demo: EconomyDemo,
  },
  {
    id: "drive",
    icon: Folder,
    title: "Shared Drive",
    subtitle: "Centralized Storage For Media, Images, Scripts...",
    description:
      "Store brand assets, SOPs, guidelines, and any files your team needs. Organized folders with search make everything easy to find.",
    demo: DriveDemo,
  },
  {
    id: "review",
    icon: Play,
    title: "Media Review",
    subtitle: "Review Media Integrated With Your Kanban board",
    description:
      "Leave timestamped comments directly on videos and images, add annotations and feedback. All syncs to your Kanban cards automatically.",
    demo: ReviewDemo,
  },
  {
    id: "calendar",
    icon: Calendar,
    title: "Calendar",
    subtitle: "Plan Content And Meetings With Google Sync",
    description:
      "Schedule uploads, set deadlines, and book team meetings. Sync with Google Calendar to keep your personal and work life organized.",
    demo: CalendarDemo,
  },
];

const faqs = [
  {
    question: "When does the beta launch?",
    answer:
      "We're launching our private beta in January 2026. Sign up now to secure your spot and be among the first to try kloudboard. Beta testers will get 50% off Lifetime.",
  },
  {
    question: "Will it be free during beta?",
    answer:
      "Yes! During the beta period, all features are completely free with unlimited usage. We want you to fully experience kloudboard and help us shape the platform before we introduce pricing (50% off for life for beta members).",
  },
  {
    question: "What happens after I sign up?",
    answer:
      "You'll receive a confirmation email immediately. As we roll out the beta, you'll get a second email once you're accepted to join the beta. Beta access is granted in waves, so early signups get priority access.",
  },
  {
    question: "Can I invite my team during the beta?",
    answer:
      "Absolutely! Each beta account can invite unlimited team members. We want you to test the full collaborative experience with your actual workflow and team.",
  },
];

function scrollToCTA() {
  const container = document.getElementById("beta-scroll-container");
  if (container) container.scrollTo({ top: 0, behavior: "smooth" });
}

function MiniCTA() {
  return (
    <button
      onClick={scrollToCTA}
      className="group inline-flex items-center gap-2 text-sm text-blue-600 font-medium hover:text-blue-700 transition-colors"
    >
      Join the beta
      <ArrowRight className="h-4 w-4 group-hover:translate-x-0.5 transition-transform" />
    </button>
  );
}

function BetaForm({ variant = "default" }: { variant?: "default" | "hero" }) {
  const isHero = variant === "hero";
  const waitlistCount = useWaitlistCount();
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState("");
  const [creatorType, setCreatorType] = useState("");
  const [website, setWebsite] = useState("");
  const [teamSize, setTeamSize] = useState("");
  const [reason, setReason] = useState("");
  const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL;

  const getBackendOrigin = () => {
    if (!backendUrl) return "";
    return backendUrl.replace(/\/?api\/?$/, "");
  };
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const { toast } = useToast();
  const isSubmittingRef = useRef(false);

  const handleWebsiteChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    if (!value.startsWith("https://") && !value.startsWith("http://")) {
      setWebsite("https://");
    } else {
      setWebsite(value);
    }
  };

  const handleNext = (e: React.FormEvent) => {
    e.preventDefault();
    if (step < 5) setStep(step + 1);
  };

  const handleBack = () => {
    if (step > 1) setStep(step - 1);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (isSubmittingRef.current || loading || submitted) {
      return;
    }

    isSubmittingRef.current = true;
    setLoading(true);

    try {
      if (!backendUrl) {
        throw new Error(
          "Backend URL is not configured. Please set NEXT_PUBLIC_BACKEND_URL.",
        );
      }

      const response = await fetch(`${getBackendOrigin()}/api/beta/signup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          creatorType,
          website,
          teamSize,
          reason,
        }),
      });
      if (!response.ok) throw new Error("Failed to submit");

      setSubmitted(true);
      toast({
        title: "You're on the list! 🚀",
        description: "We'll be in touch soon with your invite.",
      });
    } catch {
      toast({
        title: "Error",
        description: "Something went wrong. Please try again.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
      isSubmittingRef.current = false;
    }
  };

  if (submitted) {
    return (
      <div
        className={`rounded-xl p-6 flex flex-col items-center gap-4 animate-in fade-in text-center ${
          isHero
            ? "bg-white/20 backdrop-blur-sm border border-white/30"
            : "bg-green-50 border border-green-100"
        }`}
      >
        <div
          className={`h-12 w-12 rounded-full flex items-center justify-center ${
            isHero ? "bg-white/30" : "bg-green-100"
          }`}
        >
          <CheckCircle2
            className={`h-6 w-6 ${isHero ? "text-white" : "text-green-600"}`}
          />
        </div>
        <div>
          <h3
            className={`font-semibold ${
              isHero ? "text-white" : "text-gray-900"
            }`}
          >
            You&apos;re on the list!
          </h3>
          <p
            className={`text-sm mt-1 ${
              isHero ? "text-white/80" : "text-gray-600"
            }`}
          >
            Check your email for confirmation. We&apos;ll keep you updated on
            your beta status!
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full">
      {isHero && (
        <div className="text-center mb-5">
          <h2 className="text-2xl font-bold text-white">Get Early Access</h2>
        </div>
      )}
      <div className="flex gap-2 mb-6">
        {[1, 2, 3, 4, 5].map((s) => (
          <div
            key={s}
            className={`h-1.5 flex-1 rounded-full transition-all ${
              s <= step
                ? isHero
                  ? "bg-white"
                  : "bg-blue-600"
                : isHero
                  ? "bg-white/30"
                  : "bg-gray-200"
            }`}
          />
        ))}
      </div>

      <form
        onSubmit={step === 5 ? handleSubmit : handleNext}
        className="space-y-4"
      >
        {step === 1 && (
          <div className="animate-in fade-in duration-300">
            <Input
              id="email"
              type="email"
              placeholder="Enter your email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className={`h-12 ${
                isHero
                  ? "bg-white border-white/50 text-gray-900 placeholder:text-gray-500"
                  : ""
              }`}
            />
          </div>
        )}

        {step === 2 && (
          <div className="space-y-2 animate-in fade-in duration-300">
            <label
              htmlFor="creatorType"
              className={`block text-sm font-semibold ${
                isHero ? "text-white" : "text-gray-900"
              }`}
            >
              What describes you best?
            </label>
            <select
              id="creatorType"
              value={creatorType}
              onChange={(e) => setCreatorType(e.target.value)}
              required
              className={`flex h-12 w-full rounded-md border px-3 py-2 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                isHero
                  ? "bg-white border-white/50 text-gray-900"
                  : "border-input bg-background"
              }`}
            >
              <option value="" disabled>
                Select an option
              </option>
              <option value="individual">I create content for myself</option>
              <option value="agency">I run a creative agency</option>
            </select>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-2 animate-in fade-in duration-300">
            <label
              htmlFor="website"
              className={`block text-sm font-semibold ${
                isHero ? "text-white" : "text-gray-900"
              }`}
            >
              Link to your website or channel
            </label>
            <Input
              id="website"
              type="url"
              placeholder="https://"
              value={website}
              onChange={handleWebsiteChange}
              required
              className={`h-12 ${
                isHero
                  ? "bg-white border-white/50 text-gray-900 placeholder:text-gray-500"
                  : ""
              }`}
            />
          </div>
        )}

        {step === 4 && (
          <div className="space-y-2 animate-in fade-in duration-300">
            <label
              htmlFor="teamSize"
              className={`block text-sm font-semibold ${
                isHero ? "text-white" : "text-gray-900"
              }`}
            >
              Team Size
            </label>
            <select
              id="teamSize"
              value={teamSize}
              onChange={(e) => setTeamSize(e.target.value)}
              required
              className={`flex h-12 w-full rounded-md border px-3 py-2 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                isHero
                  ? "bg-white border-white/50 text-gray-900"
                  : "border-input bg-background"
              }`}
            >
              <option value="" disabled>
                Select team size
              </option>
              <option value="1">Just me</option>
              <option value="2-5">2-5 people</option>
              <option value="6-10">6-10 people</option>
              <option value="11-20">11-20 people</option>
              <option value="20+">20+ people</option>
            </select>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-2 animate-in fade-in duration-300">
            <label
              htmlFor="reason"
              className={`block text-sm font-semibold ${
                isHero ? "text-white" : "text-gray-900"
              }`}
            >
              What&apos;s the biggest challenge in your current content
              workflow?
            </label>
            <textarea
              id="reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
              placeholder="Tell us what you'd like to improve..."
              className={`flex min-h-[100px] w-full rounded-md border px-3 py-2 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-y ${
                isHero
                  ? "bg-white border-white/50 text-gray-900 placeholder:text-gray-500"
                  : "border-input bg-background"
              }`}
            />
          </div>
        )}

        <div className="flex gap-3 pt-2">
          {step > 1 && (
            <Button
              type="button"
              variant="outline"
              onClick={handleBack}
              className={`h-11 ${
                isHero
                  ? "bg-white/20 border-white/30 text-white hover:bg-white/30"
                  : ""
              }`}
            >
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back
            </Button>
          )}
          <Button
            type="submit"
            className={`flex-1 h-11 font-semibold ${
              isHero
                ? "bg-white text-blue-600 hover:bg-white/90"
                : "bg-blue-600 hover:bg-blue-700 text-white"
            }`}
            disabled={loading}
          >
            {loading
              ? "Joining..."
              : step === 5
                ? "Request Access"
                : "Continue"}
            {step < 5 && <ArrowRight className="h-4 w-4 ml-2" />}
          </Button>
        </div>

        {isHero && (
          <p className="text-white/70 text-sm text-center mt-3">
            Join {waitlistCount !== null ? waitlistCount : "..."}+ creators ·{" "}
            <span className="text-yellow-300 font-medium">50% off forever</span>
          </p>
        )}
      </form>
    </div>
  );
}

function HeroSection() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <section
      id="hero-cta"
      className="relative min-h-screen overflow-hidden flex flex-col"
    >
      <div className="absolute inset-0 bg-gradient-to-b from-[#2563eb] via-[#3b82f6] to-[#60a5fa]" />

      <div className="absolute bottom-0 left-0 right-0 h-64">
        <div className="absolute bottom-0 w-[200%] h-full wave-container md:hidden">
          <svg
            viewBox="0 0 2880 320"
            className="w-full h-full"
            preserveAspectRatio="none"
          >
            <path
              fill="#e0e7f1"
              d="M0,180 C120,170,240,160,360,165 C480,170,600,185,720,190 C840,195,960,185,1080,180 C1200,175,1320,180,1440,185 C1560,170,1680,160,1800,165 C1920,170,2040,185,2160,190 C2280,195,2400,185,2520,180 C2640,175,2760,180,2880,185 L2880,320 L0,320 Z"
            />
          </svg>
        </div>
        <div className="absolute bottom-0 w-[200%] h-full wave-container hidden md:block">
          <svg
            viewBox="0 0 2880 320"
            className="w-full h-full"
            preserveAspectRatio="none"
          >
            <path
              fill="#e0e7f1"
              d="M0,180 C120,170,240,160,360,165 C480,170,600,185,720,190 C840,195,960,185,1080,180 C1200,175,1320,180,1440,185 C1560,170,1680,160,1800,165 C1920,170,2040,185,2160,190 C2280,195,2400,185,2520,180 C2640,175,2760,180,2880,185 L2880,320 L0,320 Z"
            />
          </svg>
        </div>

        <style jsx>{`
          @keyframes waveScroll {
            0% {
              transform: translateX(0);
            }
            100% {
              transform: translateX(-50%);
            }
          }

          .wave-container {
            animation: waveScroll 20s linear infinite;
          }
        `}</style>

        <svg
          viewBox="0 0 1440 200"
          className="absolute bottom-0 w-full"
          style={{ height: "80px" }}
          preserveAspectRatio="none"
        >
          <path
            fill="#ffffff"
            d="M0,85 C120,75,240,65,360,70 C480,75,600,90,720,95 C840,100,960,90,1080,85 C1200,80,1320,85,1440,90 L1440,200 L0,200 Z"
          ></path>
        </svg>
      </div>

      <nav className="relative z-10 w-full px-6 md:px-12 py-6 flex items-center justify-between gap-8">
        <div className="w-8 sm:hidden" />

        <Link href="/beta" className="inline-flex items-center gap-2.5">
          <Image
            src="/logo-inverted.png"
            alt="kloudboard"
            width={32}
            height={32}
            className="object-contain"
          />
          <span className="text-lg font-semibold text-white">kloudboard</span>
        </Link>

        <div className="hidden sm:flex items-center gap-8">
          <a
            href="#features"
            className="text-sm text-white/90 hover:text-white transition-colors"
          >
            Features
          </a>
          <a
            href="#pricing"
            className="text-sm text-white/90 hover:text-white transition-colors"
          >
            Beta Benefits
          </a>
          <a
            href="#faq"
            className="text-sm text-white/90 hover:text-white transition-colors"
          >
            FAQ
          </a>
        </div>

        <button
          className="sm:hidden w-8 h-8 flex items-center justify-center text-white"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
        >
          {mobileMenuOpen ? (
            <svg
              className="w-6 h-6"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          ) : (
            <svg
              className="w-6 h-6"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 6h16M4 12h16M4 18h16"
              />
            </svg>
          )}
        </button>
      </nav>

      {mobileMenuOpen && (
        <div className="sm:hidden absolute top-20 left-0 right-0 z-20 bg-white/95 backdrop-blur-sm shadow-lg mx-4 rounded-xl overflow-hidden">
          <a
            href="#features"
            onClick={() => setMobileMenuOpen(false)}
            className="block px-6 py-4 text-gray-800 hover:bg-gray-100 border-b border-gray-100"
          >
            Features
          </a>
          <a
            href="#pricing"
            onClick={() => setMobileMenuOpen(false)}
            className="block px-6 py-4 text-gray-800 hover:bg-gray-100 border-b border-gray-100"
          >
            Beta Benefits
          </a>
          <a
            href="#faq"
            onClick={() => setMobileMenuOpen(false)}
            className="block px-6 py-4 text-gray-800 hover:bg-gray-100"
          >
            FAQ
          </a>
        </div>
      )}

      <div
        className="relative z-10 flex-1 flex items-center justify-center px-6"
        style={{ paddingBottom: "18vh" }}
      >
        <div className="max-w-4xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 bg-white/20 backdrop-blur-sm text-white text-sm font-medium px-4 py-2 rounded-full mb-10 border border-white/30">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-yellow-300 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-yellow-300"></span>
            </span>
            Beta launching January 2026
          </div>

          <h1
            className="text-[2.75rem] sm:text-6xl md:text-7xl lg:text-8xl text-white leading-[1.1] tracking-tight mb-8"
            style={{ textShadow: "0 2px 10px rgba(0, 0, 0, 0.1)" }}
          >
            <span className="font-light italic">The workspace for</span>{" "}
            <span className="font-semibold sm:block">creative teams.</span>
          </h1>

          <p
            className="text-lg md:text-xl text-white max-w-xl mx-auto mb-6 font-normal leading-relaxed text-balance"
            style={{ textShadow: "0 1px 8px rgba(0, 0, 0, 0.1)" }}
          >
            Manage projects, pay your team, communicate — all in one place.
          </p>

          <div className="w-24 h-px bg-white/30 mx-auto mb-6" />

          <div className="max-w-md mx-auto">
            <BetaForm variant="hero" />
          </div>
        </div>
      </div>
    </section>
  );
}

function BetaFormSection() {
  const waitlistCount = useWaitlistCount();

  return (
    <section
      id="beta-form-section"
      className="relative py-10 md:py-14 bg-white overflow-hidden"
    >
      <div className="relative z-10 max-w-md mx-auto px-6">
        <div className="text-center mb-8">
          <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-3">
            Get Early Access
          </h2>
          <p className="text-gray-500 text-lg">
            Join {waitlistCount !== null ? waitlistCount : "..."} creators
            already on the waitlist.
          </p>
          <p className="text-blue-600 font-medium mt-2">
            Sign up now and get 50% off forever.
          </p>
        </div>
        <BetaForm />
      </div>
    </section>
  );
}

function ToolIconCard({ tool }: { tool: (typeof replacedTools)[0] }) {
  const icon = getSimpleIcon(tool.iconName);
  if (!icon) return null;

  return (
    <div className="flex flex-col items-center gap-1">
      <div className="bg-white border border-gray-200 shadow-md rounded-xl p-2 w-10 h-10 flex items-center justify-center">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill={`#${icon.hex}`}>
          <path d={icon.path} />
        </svg>
      </div>
      <span className="text-[10px] text-gray-500 font-medium truncate max-w-[50px] text-center">
        {tool.name}
      </span>
    </div>
  );
}

const featureActions = [
  { icon: LayoutGrid, label: "Kanban Board" },
  { icon: CreditCard, label: "Pay Team" },
  { icon: MessageSquare, label: "Team Chat" },
  { icon: Folder, label: "Shared Drive" },
  { icon: Calendar, label: "Calendar" },
  { icon: TrendingUp, label: "Economy" },
];

function BlueCloud({
  className,
  size = "large",
  opacity = 0.1,
}: {
  className?: string;
  size?: "medium" | "large" | "xl";
  opacity?: number;
}) {
  const sizeClasses = {
    medium: "w-64 h-40",
    large: "w-96 h-56",
    xl: "w-[500px] h-72",
  };

  return (
    <div
      className={`absolute text-[#3b82f6] pointer-events-none ${sizeClasses[size]} ${className}`}
      style={{ opacity }}
    >
      <svg viewBox="0 0 24 24" fill="currentColor">
        <path d="M19.35 10.04C18.67 6.59 15.64 4 12 4 9.11 4 6.6 5.64 5.35 8.04 2.34 8.36 0 10.91 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96z" />
      </svg>
    </div>
  );
}

function getEllipsePosition(position: number) {
  const angle = (position / 8) * 2 * Math.PI - Math.PI / 2;
  const radiusX = 145;
  const radiusY = 130;
  return {
    x: Math.cos(angle) * radiusX,
    y: Math.sin(angle) * radiusY,
  };
}

function MobileToolsAnimation({ tools }: { tools: typeof replacedTools }) {
  const [positionTools, setPositionTools] = useState(() =>
    Array.from({ length: 8 }, (_, i) => i),
  );
  const [flyingPosition, setFlyingPosition] = useState(-1);
  const flyOrder = [3, 7, 1, 5, 0, 4, 6, 2];
  const [flyOrderIndex, setFlyOrderIndex] = useState(0);
  const [emptyPosition, setEmptyPosition] = useState(-1);

  useEffect(() => {
    const startTimer = setTimeout(() => {
      setFlyingPosition(flyOrder[0]);
    }, 800);

    return () => clearTimeout(startTimer);
  }, []);

  useEffect(() => {
    if (flyingPosition === -1) return;

    const flyCompleteTimer = setTimeout(() => {
      setEmptyPosition(flyingPosition);

      if (emptyPosition !== -1) {
        setPositionTools((prev) => {
          const newTools = [...prev];
          const currentToolIndex = newTools[emptyPosition];
          const nextToolIndex = (currentToolIndex + 8) % tools.length;
          newTools[emptyPosition] = nextToolIndex;
          return newTools;
        });
      }

      setTimeout(() => {
        const nextFlyOrderIndex = (flyOrderIndex + 1) % 8;
        setFlyOrderIndex(nextFlyOrderIndex);
        setFlyingPosition(flyOrder[nextFlyOrderIndex]);
      }, 100);
    }, 500);

    return () => clearTimeout(flyCompleteTimer);
  }, [flyingPosition, flyOrderIndex, tools.length, emptyPosition]);

  return (
    <div
      className="relative mx-auto overflow-visible"
      style={{ maxWidth: "320px", height: "320px" }}
    >
      {positionTools.map((toolIndex, position) => {
        const tool = tools[toolIndex];
        if (!tool) return null;
        const icon = getSimpleIcon(tool.iconName);
        if (!icon) return null;

        const { x, y } = getEllipsePosition(position);
        const isFlying = flyingPosition === position;
        const isEmpty = emptyPosition === position;

        if (isEmpty && !isFlying) return null;

        return (
          <div
            key={`pos-${position}-tool-${toolIndex}`}
            className={`absolute z-20 flex flex-col items-center ${
              isFlying ? "transition-all duration-500 ease-in-out" : ""
            }`}
            style={{
              left: "50%",
              top: "50%",
              marginLeft: "-24px",
              marginTop: "-24px",
              transform: isFlying
                ? "translate(0px, 0px) scale(0.5)"
                : `translate(${x}px, ${y}px) scale(1)`,
              opacity: isFlying ? 0 : 1,
            }}
          >
            <div className="bg-white border border-gray-200 shadow-md rounded-lg p-1.5 w-8 h-8 flex items-center justify-center">
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4"
                fill={`#${icon.hex}`}
              >
                <path d={icon.path} />
              </svg>
            </div>
            <span className="text-[9px] text-gray-500 font-medium mt-0.5 whitespace-nowrap">
              {tool.name}
            </span>
          </div>
        );
      })}

      <div className="absolute inset-0 flex items-center justify-center p-12">
        <div className="w-full bg-white rounded-xl shadow-2xl shadow-gray-300/50 border border-gray-200 overflow-hidden dashboard-glow">
          <Image
            src="/dashboard.png"
            alt="kloudboard dashboard"
            width={1200}
            height={800}
            className="w-full h-auto"
            priority
          />
        </div>
      </div>

      <style jsx>{`
        @keyframes softGlow {
          0%,
          100% {
            box-shadow: 0 20px 40px -12px rgba(0, 0, 0, 0.12);
          }
          50% {
            box-shadow: 0 20px 40px -12px rgba(59, 130, 246, 0.25);
          }
        }

        :global(.dashboard-glow) {
          animation: softGlow 2s ease-in-out infinite;
        }
      `}</style>
    </div>
  );
}

function ToolsSection() {
  const validTools = replacedTools.filter((tool) =>
    getSimpleIcon(tool.iconName),
  );
  const displayTools = validTools.slice(0, 16);

  return (
    <section
      id="tools"
      className="bg-white overflow-x-clip pt-8 pb-16 md:pt-12 md:pb-32 relative"
    >
      <div className="w-full max-w-[1400px] mx-auto px-6 lg:px-12 relative z-10">
        {}
        <div className="text-center mb-8 md:mb-16">
          <h2 className="text-3xl md:text-5xl lg:text-6xl font-bold text-gray-900 mb-4 md:mb-5 tracking-tight">
            Replace Your Entire Stack
          </h2>
          <p className="text-lg md:text-2xl text-gray-500 max-w-2xl mx-auto px-4 text-balance">
            Stop paying for 10 different tools. Get everything in one place.
          </p>
        </div>

        <div className="hidden lg:flex items-center justify-center gap-8 -ml-16">
          <div className="flex-shrink-0 scale-90 relative">
            <div className="grid grid-cols-4 gap-3">
              {displayTools.map((tool, i) => {
                const flyOrder = [
                  5, 12, 2, 9, 14, 7, 0, 11, 4, 15, 8, 3, 10, 6, 13, 1,
                ];
                const flyIndex = flyOrder.indexOf(i);
                return (
                  <div
                    key={tool.name}
                    className="desktop-tool-icon"
                    style={
                      {
                        "--fly-delay": `${flyIndex * 0.5}s`,
                      } as React.CSSProperties
                    }
                  >
                    <ToolIconCard tool={tool} />
                  </div>
                );
              })}
            </div>

            <style jsx>{`
              @keyframes desktopFlyIn {
                0%,
                5% {
                  transform: translateX(0) scale(1);
                  opacity: 1;
                }
                10% {
                  transform: translateX(350px) scale(0.5);
                  opacity: 0;
                }
                10.01%,
                15% {
                  transform: translateX(0) scale(1);
                  opacity: 0;
                }
                20%,
                100% {
                  transform: translateX(0) scale(1);
                  opacity: 1;
                }
              }

              :global(.desktop-tool-icon) {
                opacity: 1;
                animation: desktopFlyIn 8s ease-in-out infinite;
                animation-delay: var(--fly-delay);
              }
            `}</style>
          </div>

          <div className="flex-shrink-0 w-full max-w-2xl">
            <div className="bg-white rounded-2xl shadow-2xl shadow-gray-300/50 border border-gray-200 overflow-hidden desktop-dashboard-glow">
              <Image
                src="/dashboard.png"
                alt="kloudboard dashboard"
                width={1200}
                height={800}
                className="w-full h-auto"
                priority
              />
            </div>

            <style jsx>{`
              @keyframes desktopGlow {
                0%,
                100% {
                  box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.15);
                }
                50% {
                  box-shadow: 0 25px 50px -12px rgba(59, 130, 246, 0.2);
                }
              }

              :global(.desktop-dashboard-glow) {
                animation: desktopGlow 3s ease-in-out infinite;
              }
            `}</style>
          </div>

          <div className="flex-shrink-0 scale-90">
            <div className="bg-white rounded-xl shadow-xl border border-gray-200 overflow-hidden">
              {featureActions.map((action, i) => {
                const Icon = action.icon;
                return (
                  <div
                    key={action.label}
                    className={`flex items-center gap-3 px-4 py-3 hover:bg-gray-50 transition-colors cursor-pointer ${
                      i !== featureActions.length - 1
                        ? "border-b border-gray-100"
                        : ""
                    }`}
                  >
                    <Icon className="h-4 w-4 text-gray-400" />
                    <span className="text-sm text-gray-700 font-medium whitespace-nowrap">
                      {action.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="lg:hidden relative py-8 overflow-visible">
          <MobileToolsAnimation tools={displayTools} />
        </div>
      </div>
    </section>
  );
}

function FeaturesSection() {
  const [activeFeature, setActiveFeature] = useState(features[0].id);
  const featureRefs = useRef<{ [key: string]: HTMLDivElement | null }>({});
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const scrollContainer = document.getElementById("beta-scroll-container");
    if (!scrollContainer) return;

    const handleScroll = () => {
      const featureElements = Object.entries(featureRefs.current);

      for (const [id, element] of featureElements) {
        if (!element) continue;

        const rect = element.getBoundingClientRect();
        const viewportHeight = window.innerHeight;

        if (
          rect.top < viewportHeight * 0.5 &&
          rect.bottom > viewportHeight * 0.3
        ) {
          setActiveFeature(id);
          break;
        }
      }
    };

    scrollContainer.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => scrollContainer.removeEventListener("scroll", handleScroll);
  }, []);

  const scrollToFeature = (featureId: string) => {
    const element = featureRefs.current[featureId];
    const scrollContainer = document.getElementById("beta-scroll-container");

    if (element && scrollContainer) {
      const containerRect = scrollContainer.getBoundingClientRect();
      const elementRect = element.getBoundingClientRect();
      const yOffset = -100;
      const scrollTop =
        scrollContainer.scrollTop +
        elementRect.top -
        containerRect.top +
        yOffset;

      scrollContainer.scrollTo({ top: scrollTop, behavior: "smooth" });
    }
  };

  return (
    <section
      id="features"
      ref={sectionRef}
      className="py-16 md:py-32 bg-white relative overflow-x-clip"
    >
      <div className="w-full max-w-[1200px] mx-auto px-4 md:px-6 lg:px-12 relative z-10">
        <div className="text-center mb-8 md:mb-16">
          <h2 className="text-3xl md:text-5xl font-bold text-gray-900 mb-3 md:mb-4">
            Everything Your Team Needs
          </h2>
          <p className="text-base md:text-xl text-gray-600 max-w-2xl mx-auto px-2 text-balance">
            Powerful features designed specifically for content creators and
            creative teams.
          </p>
        </div>

        <div className="grid lg:grid-cols-[280px_1fr] gap-12">
          <div className="hidden lg:block">
            <div className="sticky top-24 space-y-1">
              {features.map((feature) => {
                const isActive = activeFeature === feature.id;

                return (
                  <button
                    key={feature.id}
                    onClick={() => scrollToFeature(feature.id)}
                    className={`w-full text-left px-4 py-3 rounded-lg transition-all duration-200 ${
                      isActive
                        ? "bg-gray-50 shadow-sm border-l-4 border-blue-500"
                        : "hover:bg-gray-50 border-l-4 border-transparent"
                    }`}
                  >
                    <span
                      className={`font-medium ${
                        isActive ? "text-gray-900" : "text-gray-500"
                      }`}
                    >
                      {feature.title}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-32">
            {features.map((feature, index) => {
              const Demo = feature.demo;
              const isLastFeature = index === features.length - 1;

              return (
                <div
                  key={feature.id}
                  id={`feature-${feature.id}`}
                  ref={(el) => {
                    featureRefs.current[feature.id] = el;
                  }}
                  className="scroll-mt-24"
                >
                  <div className="lg:hidden text-sm font-medium text-blue-600 mb-2">
                    {feature.title}
                  </div>

                  <h3 className="text-2xl md:text-3xl font-bold text-gray-900 mb-4">
                    {feature.subtitle}
                  </h3>

                  <p className="text-lg text-gray-600 mb-8 max-w-2xl">
                    {feature.description}
                  </p>

                  <div className="flex items-center justify-start">
                    <Demo />
                  </div>

                  {isLastFeature && (
                    <div className="mt-12">
                      <button
                        type="button"
                        onClick={() => {
                          const container = document.getElementById(
                            "beta-scroll-container",
                          );
                          if (container)
                            container.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                        className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-medium px-6 py-3 rounded-full transition-colors shadow-md hover:shadow-lg"
                      >
                        Get Early Access
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

function PricingSection() {
  const waitlistCount = useWaitlistCount();

  return (
    <section
      id="pricing"
      className="py-16 md:py-32 bg-white relative overflow-hidden"
    >
      <div className="w-full px-4 md:px-12 lg:px-32 xl:px-48 relative z-10">
        <div className="text-center mb-8 md:mb-12">
          <h2 className="text-3xl md:text-5xl font-bold text-gray-900 mb-3 md:mb-4">
            Beta User Benefits
          </h2>
          <p className="text-base md:text-lg text-gray-600 max-w-2xl mx-auto text-balance">
            Join the beta now and keep your discount forever.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-4 md:gap-6 max-w-4xl mx-auto mb-12 md:mb-16">
          <div className="relative bg-gradient-to-br from-blue-600 to-blue-700 rounded-2xl p-6 md:p-8 text-white flex flex-col">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xl font-bold">Beta Tester</h3>
              <span className="text-xs bg-blue-500/50 text-white px-3 py-1 rounded-full flex items-center gap-1.5">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-400"></span>
                </span>
                Limited spots
              </span>
            </div>

            <div className="mb-6">
              <span className="text-4xl font-bold">Free</span>
              <span className="text-blue-200 ml-2">during beta</span>
            </div>

            <ul className="space-y-3 flex-1">
              {[
                "Everything free, unlimited use",
                "Help shape the platform for your needs",
                "Early feature access",
                "Direct founder feedback loop",
                "Discord community access",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2 text-sm">
                  <Check className="h-5 w-5 text-amber-400 flex-shrink-0 mt-0.5" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="relative bg-white border border-gray-200 rounded-2xl p-6 md:p-8 flex flex-col">
            <h3 className="text-xl font-bold text-gray-900 mb-2">
              Beta User Benefits
            </h3>

            <div className="mb-6">
              <span className="text-4xl font-bold text-gray-900">50% Off</span>
              <span className="text-gray-500 ml-2">for life</span>
            </div>

            <ul className="space-y-3 flex-1">
              {[
                "50% off all plans after launch",
                "Keep all features forever, even new ones",
                "Direct access to founders",
                "Early access to new features",
                "Founding member badge",
              ].map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2 text-sm text-gray-700"
                >
                  <Check className="h-5 w-5 text-blue-600 flex-shrink-0 mt-0.5" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="text-center">
          <p className="text-gray-600 max-w-xl mx-auto mb-4 text-lg text-balance">
            Join {waitlistCount !== null ? waitlistCount : "..."} creative teams
            already signed up for the beta.
          </p>
          <p className="text-blue-600 font-medium mb-8">
            Sign up now and get 50% off forever.
          </p>
          <div className="max-w-md mx-auto">
            <BetaForm />
          </div>
        </div>
      </div>
    </section>
  );
}

function FinalCTASection() {
  const waitlistCount = useWaitlistCount();

  return (
    <section className="py-16 md:py-24 bg-white relative overflow-hidden">
      <div className="w-full px-4 md:px-12 lg:px-32 xl:px-48 text-center relative z-10">
        <p className="text-gray-600 max-w-xl mx-auto mb-3 md:mb-4 text-base md:text-lg text-balance">
          Join {waitlistCount !== null ? waitlistCount : "..."} creative teams
          already signed up for the beta.
        </p>

        <p className="text-blue-600 font-medium mb-6 md:mb-8 text-sm md:text-base">
          Sign up now and get 50% off forever.
        </p>

        <div className="max-w-md mx-auto">
          <BetaForm />
        </div>
      </div>
    </section>
  );
}

function FAQSection() {
  return (
    <section
      id="faq"
      className="py-16 md:py-32 bg-white relative overflow-hidden"
    >
      <div className="hidden md:block">
        <BlueCloud className="-right-24 top-8" size="large" opacity={0.06} />
        <BlueCloud className="-left-20 bottom-32" size="large" opacity={0.06} />
      </div>

      <div className="max-w-2xl mx-auto px-4 relative z-10">
        <div className="text-center mb-8 md:mb-12">
          <h2 className="text-2xl md:text-4xl font-bold text-gray-900 mb-2 md:mb-3">
            Frequently Asked Questions
          </h2>
          <p className="text-sm md:text-base text-gray-600">
            Everything you need to know about the beta program.
          </p>
        </div>

        <Accordion type="single" collapsible className="space-y-4">
          {faqs.map((faq, index) => (
            <AccordionItem
              key={index}
              value={`item-${index}`}
              className="bg-white rounded-xl px-6 border border-gray-200 shadow-sm"
            >
              <AccordionTrigger className="text-left font-semibold text-gray-900 hover:no-underline py-5">
                {faq.question}
              </AccordionTrigger>
              <AccordionContent className="text-gray-600 pb-5">
                {faq.answer}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>

        <div className="text-center mt-16">
          <p className="text-gray-500 mb-3">Still have questions?</p>
          <a
            href="mailto:support@kloudboard.com"
            className="text-blue-600 font-medium hover:text-blue-700 transition-colors"
          >
            support@kloudboard.com
          </a>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="bg-gray-50 py-8 border-t border-gray-200">
      <div className="w-full px-6 text-center">
        <p className="text-sm text-gray-500">
          © 2025 kloudboard, 124 City Road, London, EC1V 2NX, United Kingdom
        </p>
      </div>
    </footer>
  );
}

function BetaLandingPage() {
  const [waitlistCount, setWaitlistCount] = useState<number | null>(null);

  useEffect(() => {
    fetch("/api/waitlist-count")
      .then((res) => res.json())
      .then((data) => setWaitlistCount(data.count))
      .catch(() => setWaitlistCount(247));
  }, []);

  useEffect(() => {
    const container = document.getElementById("beta-scroll-container");
    if (container) {
      container.scrollTop = 0;
    }
    window.scrollTo(0, 0);
  }, []);

  return (
    <WaitlistCountContext.Provider value={waitlistCount}>
      <div className="min-h-screen bg-white">
        <HeroSection />
        <ToolsSection />
        <FeaturesSection />
        <PricingSection />
        <FAQSection />
        <Footer />
      </div>
    </WaitlistCountContext.Provider>
  );
}

export default function BetaPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          Loading...
        </div>
      }
    >
      <BetaLandingPage />
    </Suspense>
  );
}
