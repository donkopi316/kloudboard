"use client";

export const dynamic = "force-dynamic";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { apiFetch } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Check, Loader2, Minus, Zap, Layout, HardDrive } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { PRICING, calculateBilling, IS_BETA } from "@/lib/pricing";
import Image from "next/image";
import { useAuth } from "@/contexts/auth-context";

export default function PricingPage() {
    const [isAnnual, setIsAnnual] = useState(false);
    const [loading, setLoading] = useState(true);
    const [checkoutLoading, setCheckoutLoading] = useState(false);
    const [subscriptionPlan, setSubscriptionPlan] = useState<string | null>(null);
    const router = useRouter();
    const supabase = createClient();
    const { toast } = useToast();
    const { user } = useAuth();

    useEffect(() => {
        if (!user) {
            setLoading(false);
            return;
        }
        const userId = user.user?.id ?? user.id;
        if (!userId) {
            setLoading(false);
            return;
        }
        async function fetchSubscription() {
            const { data: userData } = await supabase
                .from('users')
                .select('subscription_plan, subscription_status')
                .eq('id', userId)
                .single();

            if (userData?.subscription_status === 'active') {
                setSubscriptionPlan(userData.subscription_plan);
            }
            setLoading(false);
        }
        fetchSubscription();
    }, [user, supabase]);

    const teamMemberPrice = 20;
    const teamMemberAnnual = 200;
    const freelancerPrice = 5;
    const freelancerAnnual = 50;

    const handleCheckout = async () => {
        if (!user) {
            router.push('/login?mode=signup');
            return;
        }

        setCheckoutLoading(true);

        try {
            const response = await apiFetch('/api/create-checkout-session', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ planType: isAnnual ? 'annual' : 'monthly' }),
            });

            const data = await response.json();
            if (data.error) throw new Error(data.error);
            if (data.url) window.location.href = data.url;
        } catch (error: any) {
            toast({
                title: 'Error',
                description: error.message || 'Failed to start checkout',
                variant: 'destructive',
            });
            setCheckoutLoading(false);
        }
    };

    return (
        <div className="min-h-screen h-screen overflow-y-auto">
            {}
            <section className="relative overflow-hidden">
                {}
                <div className="absolute inset-0 bg-gradient-to-b from-[#2563eb] via-[#3b82f6] to-[#60a5fa]" />

                {}
                <div className="absolute bottom-0 left-0 right-0">
                    <svg viewBox="0 0 1440 120" className="w-full" preserveAspectRatio="none" style={{ height: '60px' }}>
                        <path fill="#ffffff" d="M0,60 C240,100 480,20 720,60 C960,100 1200,20 1440,60 L1440,120 L0,120 Z" />
                    </svg>
                </div>

                {}
                <nav className="relative z-10 w-full px-6 md:px-12 py-6 flex items-center justify-between">
                    <Link href="/beta" className="inline-flex items-center gap-2.5">
                        <Image src="/logo-inverted.png" alt="kloudboard" width={32} height={32} className="object-contain" />
                        <span className="text-lg font-semibold text-white">kloudboard</span>
                    </Link>
                    <div className="flex items-center gap-6">
                        <Link href="/beta" className="text-sm text-white/90 hover:text-white transition-colors hidden sm:block">Home</Link>
                        <Link href="/beta#features" className="text-sm text-white/90 hover:text-white transition-colors hidden sm:block">Features</Link>
                        <Button
                            variant="secondary"
                            size="sm"
                            className="bg-white/20 backdrop-blur-sm text-white border-white/30 hover:bg-white/30"
                            onClick={() => router.push(user ? '/dashboard' : '/login')}
                        >
                            {user ? 'Dashboard' : 'Sign In'}
                        </Button>
                    </div>
                </nav>

                {}
                <div className="relative z-10 px-6 pt-12 pb-32 md:pt-20 md:pb-40">
                    <div className="max-w-4xl mx-auto text-center">
                        <h1
                            className="text-4xl sm:text-5xl md:text-6xl lg:text-7xl text-white leading-[1.1] tracking-tight mb-6"
                            style={{ textShadow: '0 2px 10px rgba(0, 0, 0, 0.1)' }}
                        >
                            <span className="font-light italic">Simple, transparent</span>
                            {" "}
                            <span className="font-semibold">pricing.</span>
                        </h1>
                        <p className="text-lg md:text-xl text-white/90 max-w-2xl mx-auto mb-10">
                            Completely free to get started. Pay only as you scale.
                        </p>

                        {}
                        <div className="inline-flex items-center p-1.5 bg-white/20 backdrop-blur-sm rounded-full border border-white/30">
                            <button
                                onClick={() => setIsAnnual(false)}
                                className={`px-6 py-2.5 rounded-full text-sm font-medium transition-all ${!isAnnual
                                    ? "bg-white text-blue-600 shadow-lg"
                                    : "text-white/90 hover:text-white"
                                    }`}
                            >
                                Monthly
                            </button>
                            <button
                                onClick={() => setIsAnnual(true)}
                                className={`px-6 py-2.5 rounded-full text-sm font-medium transition-all ${isAnnual
                                    ? "bg-white text-blue-600 shadow-lg"
                                    : "text-white/90 hover:text-white"
                                    }`}
                            >
                                Yearly <span className="text-xs text-yellow-400 ml-1 font-bold">2 months free</span>
                            </button>
                        </div>
                    </div>
                </div>
            </section>

            {}
            <main className="relative z-10">
                {}
                <div className="bg-gradient-to-b from-blue-50/80 to-white pt-8 pb-16 md:pb-24">
                    <div className="container mx-auto px-4 -mt-20 md:-mt-28">

                        {}
                        <div className="grid md:grid-cols-2 gap-8 max-w-5xl mx-auto items-start">

                            {}
                            <div className="flex flex-col p-8 rounded-[2rem] bg-white ring-1 ring-slate-200/60 shadow-xl shadow-slate-200/40 relative h-full">
                                <div className="mb-8">
                                    <h3 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-slate-900 to-slate-700 w-fit">Free Plan</h3>
                                    <p className="text-slate-500 text-sm mt-2 font-medium">For small teams getting started</p>
                                </div>

                                <div className="mb-8 flex items-baseline gap-1">
                                    <span className="text-5xl font-bold tracking-tight text-slate-900">$0</span>
                                    <span className="text-slate-400 font-medium">/forever</span>
                                </div>

                                <Button
                                    className="w-full mb-8 h-12 text-base font-semibold bg-white border border-slate-200 text-slate-900 hover:bg-slate-50 hover:border-slate-300 shadow-sm transition-all rounded-xl"
                                    onClick={() => router.push(user ? '/dashboard' : '/login?mode=signup')}
                                >
                                    Get Started Free
                                </Button>

                                <div className="space-y-6 flex-1">
                                    <div className="space-y-4">
                                        <div className="flex items-start gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-100/60">
                                            <div className="h-10 w-10 shrink-0 rounded-xl bg-white border border-slate-100 flex items-center justify-center shadow-sm text-blue-600">
                                                <HardDrive className="h-5 w-5" />
                                            </div>
                                            <div>
                                                <span className="font-semibold text-slate-900 block mb-1">50 GB Storage Included</span>
                                                <p className="text-xs text-slate-500 leading-relaxed">
                                                    Split between Owner (10GB), Team (10GB/ea), and Freelancers (4GB/ea).
                                                </p>
                                            </div>
                                        </div>

                                        <div className="h-px bg-slate-100 w-full my-4" />

                                        <ul className="space-y-4">
                                            <FeatureItem text="1 Owner + 2 Team Members" icon={<Check className="h-5 w-5 text-blue-600" />} />
                                            <FeatureItem text="5 Freelancers Included" icon={<Check className="h-5 w-5 text-blue-600" />} />
                                            <FeatureItem text="Unlimited Guest Viewers" icon={<Check className="h-5 w-5 text-blue-600" />} />
                                            <FeatureItem text="3 Active Projects" icon={<Check className="h-5 w-5 text-blue-600" />} />
                                            <FeatureItem text="Community Support" icon={<Check className="h-5 w-5 text-slate-400" />} />
                                        </ul>
                                    </div>
                                </div>
                            </div>

                            {}
                            <div className="flex flex-col p-8 rounded-[2rem] bg-white ring-1 ring-blue-100 shadow-2xl shadow-blue-900/10 relative h-full transform md:-translate-y-4">
                                {}
                                <div className="absolute -inset-0.5 bg-gradient-to-b from-blue-500 to-blue-600 rounded-[2.1rem] opacity-5 blur opacity-20 pointer-events-none" />

                                {}
                                <div className="absolute top-0 right-0 left-0 -translate-y-1/2 flex justify-center">
                                    <div className="bg-gradient-to-r from-blue-600 to-blue-500 text-white px-5 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider shadow-lg shadow-blue-500/30 flex items-center gap-2">
                                        <Zap className="h-3 w-3 fill-white" />
                                        Most Popular
                                    </div>
                                </div>

                                <div className="mb-8 mt-2">
                                    <div className="flex items-center justify-between">
                                        <div>
                                            <h3 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-700 to-blue-500 w-fit">Pro Plan</h3>
                                            <p className="text-slate-500 text-sm mt-2 font-medium">Scale your agency without limits</p>
                                        </div>
                                        {}
                                    </div>
                                </div>

                                {
}

                                <div className="mb-8 p-1 rounded-2xl bg-slate-50/80 border border-slate-100">
                                    <div className="space-y-px">
                                        {}
                                        <div className="bg-white p-4 rounded-xl flex items-center justify-between shadow-sm">
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <span className="font-semibold text-slate-900">Team Members</span>
                                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-600 border border-blue-100">2 Included</span>
                                                </div>
                                                <div className="text-xs text-slate-500 mt-1">+10 GB storage each</div>
                                            </div>
                                            <div className="text-right">
                                                <div className="font-bold text-slate-900 text-lg">${isAnnual ? teamMemberAnnual : teamMemberPrice}<span className="text-sm font-normal text-slate-400">/mo</span></div>
                                            </div>
                                        </div>

                                        {}
                                        <div className="bg-white p-4 rounded-xl flex items-center justify-between shadow-sm">
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <span className="font-semibold text-slate-900">Freelancers</span>
                                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-600 border border-blue-100">5 Included</span>
                                                </div>
                                                <div className="text-xs text-slate-500 mt-1">+4 GB storage each</div>
                                            </div>
                                            <div className="text-right">
                                                <div className="font-bold text-slate-900 text-lg">${isAnnual ? freelancerAnnual : freelancerPrice}<span className="text-sm font-normal text-slate-400">/mo</span></div>
                                            </div>
                                        </div>
                                    </div>
                                </div>


                                <Button
                                    size="lg"
                                    className="w-full mb-8 h-14 text-base font-semibold bg-gradient-to-tr from-blue-600 to-blue-500 hover:from-blue-700 hover:to-blue-600 text-white shadow-xl shadow-blue-500/20 rounded-xl transition-all hover:scale-[1.02]"
                                    onClick={() => router.push(user ? '/dashboard' : '/login?mode=signup')}
                                    disabled={loading}
                                >
                                    {IS_BETA ? 'Start for Free' : (
                                        checkoutLoading ? (
                                            <><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Processing...</>
                                        ) : user ? (
                                            subscriptionPlan ? 'Upgrade Plan' : 'Upgrade to Pro'
                                        ) : (
                                            'Upgrade to Pro'
                                        )
                                    )}
                                </Button>

                                <div className="space-y-6 flex-1">
                                    <p className="font-semibold text-xs uppercase tracking-wider text-slate-400 pl-1">Everything in Free, plus:</p>
                                    <ul className="space-y-4">
                                        <FeatureItem text="Unlimited Projects" icon={<Check className="h-5 w-5 text-blue-500" />} />
                                        <FeatureItem text="Unlimited Storage (Pay-as-you-go)" icon={<Check className="h-5 w-5 text-blue-500" />} />
                                        <FeatureItem text="Priority Support (24/7)" icon={<Check className="h-5 w-5 text-blue-500" />} />
                                        <div className="py-2">
                                            <div className="flex items-center justify-between text-sm py-2 px-3 rounded-lg bg-blue-50/50 border border-blue-100/50">
                                                <span className="text-slate-600">Extra Storage</span>
                                                <span className="font-semibold text-blue-700">$10<span className="text-slate-400 font-normal">/TB</span></span>
                                            </div>
                                        </div>
                                    </ul>
                                </div>
                            </div>
                        </div>
                    </div>

                </div>

                {}
                <div className="bg-white py-16 md:py-24">
                    <div className="container mx-auto px-4">
                        <div className="max-w-5xl mx-auto">
                            <h2 className="text-3xl md:text-4xl font-bold text-center mb-12 md:mb-16 text-gray-900">Compare Roles</h2>

                            <div className="overflow-x-auto rounded-2xl border border-blue-100 bg-white shadow-lg shadow-blue-900/5">
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="border-b border-blue-100 bg-blue-50/50">
                                            <th className="py-5 px-4 md:px-6 text-sm md:text-base font-semibold text-gray-600 w-1/4">Features</th>
                                            <th className="py-5 px-4 md:px-6 text-sm md:text-base font-semibold text-gray-600 w-1/4 text-center">Guest</th>
                                            <th className="py-5 px-4 md:px-6 text-sm md:text-base font-semibold text-gray-600 w-1/4 text-center">Freelancer</th>
                                            <th className="py-5 px-4 md:px-6 text-sm md:text-base font-bold text-blue-600 w-1/4 text-center">Team Member</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-blue-50">
                                        <TableRow
                                            name="Price"
                                            col1="Free"
                                            col2={isAnnual ? `$${freelancerAnnual}/yr` : `$${freelancerPrice}/mo`}
                                            col3={isAnnual ? `$${teamMemberAnnual}/yr` : `$${teamMemberPrice}/mo`}
                                        />
                                        <TableRow name="Storage Added" col1="0 GB" col2="4 GB" col3="10 GB" />
                                        <TableRow name="Best For" col1="Clients & Stakeholders" col2="Employees & Freelancers" col3="Team & Founders" />
                                        <TableRow name="Project Access" col1="Read-only (Invited)" col2="Unlimited Access" col3="Unlimited Access" />
                                        <TableRow name="Chat" col1={true} col2={true} col3={true} />
                                        <TableRow name="Create & Edit Content" col1={false} col2={true} col3={true} />
                                        <TableRow name="Time Tracking" col1={false} col2={true} col3={true} />
                                        <TableRow name="Kanban Management" col1={false} col2={true} col3={true} />
                                        <TableRow name="Invite Users" col1={false} col2={false} col3={true} />
                                        <TableRow name="Financial Overview" col1={false} col2={false} col3={true} />
                                        <TableRow name="Workspace Settings" col1={false} col2={false} col3={true} />
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                </div>

                {}
                <div className="bg-blue-50/30 py-16 md:py-24">
                    <div className="container mx-auto px-4">
                        <div className="max-w-3xl mx-auto">
                            <h2 className="text-3xl md:text-4xl font-bold mb-10 md:mb-12 text-center text-gray-900">Frequently Asked Questions</h2>
                            <div className="grid gap-4">
                                <FaqItem
                                    q="Can I stay on the Free plan forever?"
                                    a="Yes! The Free plan is not a trial. It offers full access to the entire platform and is designed for small teams to get real work done. You get 1 owner + 2 team members + 5 freelancers = up to 50 GB of storage, completely free."
                                />
                                <FaqItem
                                    q="How does storage work?"
                                    a="Your storage grows with your team. Each owner/admin adds 10 GB, each freelancer adds 4 GB. Need more? Add 1 TB for just $10/month anytime. No surprise overage charges — when you hit your limit, uploads simply pause until you free up space or add more storage."
                                />
                                <FaqItem
                                    q="What happens if I exceed the Free plan limits?"
                                    a="If you exceed the limits of the Free plan (more than 2 Team Members or 5 Freelancers), you will be prompted to upgrade to the Pro plan to continue using kloudboard."
                                />
                                <FaqItem
                                    q="Can I change my plan later?"
                                    a="Yes, you can upgrade or downgrade your plan at any time from your Account settings. Changes will be prorated accordingly."
                                />
                                <FaqItem
                                    q="What payment methods do you accept?"
                                    a="We accept all major credit cards, PayPal, and Apple Pay."
                                />
                            </div>
                        </div>
                    </div>
                </div>
            </main>

            {}
            <footer className="bg-gray-50 border-t border-gray-200 py-8">
                <div className="container mx-auto px-4 text-center">
                    <p className="text-sm text-gray-500">© 2025 kloudboard, 124 City Road, London, EC1V 2NX, United Kingdom</p>
                </div>
            </footer>
        </div>
    );
}

function FeatureItem({ text, icon }: { text: string, icon?: React.ReactNode }) {
    return (
        <li className="flex items-start gap-3 text-sm">
            {icon || <Check className="h-4 w-4 text-blue-600 mt-0.5 shrink-0" />}
            <span className="text-gray-600">{text}</span>
        </li>
    );
}

function TableRow({ name, col1, col2, col3 }: { name: string, col1: string | boolean, col2: string | boolean, col3: string | boolean }) {
    const renderCell = (val: string | boolean) => {
        if (typeof val === 'boolean') {
            return val ? <Check className="h-5 w-5 mx-auto text-blue-600" /> : <Minus className="h-5 w-5 mx-auto text-gray-300" />;
        }
        return val;
    };

    return (
        <tr className="hover:bg-gray-50 transition-colors">
            <td className="py-4 px-4 md:px-6 font-medium text-gray-900 text-sm">{name}</td>
            <td className="py-4 px-4 md:px-6 text-center text-gray-500 text-sm">{renderCell(col1)}</td>
            <td className="py-4 px-4 md:px-6 text-center text-gray-500 text-sm">{renderCell(col2)}</td>
            <td className="py-4 px-4 md:px-6 text-center font-medium text-gray-900 text-sm">{renderCell(col3)}</td>
        </tr>
    );
}

function FaqItem({ q, a }: { q: string, a: string }) {
    return (
        <div className="bg-white rounded-xl border border-gray-200 p-6 hover:shadow-md transition-shadow">
            <h3 className="font-semibold text-lg mb-3 text-gray-900">{q}</h3>
            <p className="text-gray-500 leading-relaxed">{a}</p>
        </div>
    );
}
