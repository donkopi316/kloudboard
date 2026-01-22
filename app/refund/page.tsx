import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Refund & Cancellation Policy",
  description: "Refund and Cancellation Policy for kloudboard — Learn about our billing practices and how to cancel your subscription.",
  openGraph: {
    title: "Refund & Cancellation Policy | kloudboard",
    description: "Refund and Cancellation Policy for kloudboard — Learn about our billing practices and how to cancel your subscription.",
    images: ["/og-image.png"],
  },
};

export default function RefundPage() {
  return (
    <div className="min-h-screen h-screen overflow-y-auto">
      {}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-[#2563eb] via-[#3b82f6] to-[#60a5fa]" />
        
        <div className="absolute bottom-0 left-0 right-0">
          <svg viewBox="0 0 1440 120" className="w-full" preserveAspectRatio="none" style={{ height: '60px' }}>
            <path fill="#ffffff" d="M0,60 C240,100 480,20 720,60 C960,100 1200,20 1440,60 L1440,120 L0,120 Z" />
          </svg>
        </div>

        <nav className="relative z-10 w-full px-6 md:px-12 py-6 flex items-center justify-between">
          <Link href="/beta" className="inline-flex items-center gap-2.5">
            <Image src="/logo-inverted.png" alt="kloudboard" width={32} height={32} className="object-contain" />
            <span className="text-lg font-semibold text-white">kloudboard</span>
          </Link>
          <div className="flex items-center gap-6">
            <Link href="/beta" className="text-sm text-white/90 hover:text-white transition-colors hidden sm:block">Home</Link>
            <Link href="/pricing" className="text-sm text-white/90 hover:text-white transition-colors hidden sm:block">Pricing</Link>
          </div>
        </nav>

        <div className="relative z-10 px-6 pt-8 pb-24 md:pt-12 md:pb-32">
          <div className="max-w-4xl mx-auto text-center">
            <h1 className="text-4xl sm:text-5xl md:text-6xl text-white leading-[1.1] tracking-tight mb-4" style={{ textShadow: '0 2px 10px rgba(0, 0, 0, 0.1)' }}>
              <span className="font-light italic">Refund &</span> <span className="font-semibold">Cancellation</span>
            </h1>
            <p className="text-white/80 text-sm">Last updated: December 23, 2025</p>
          </div>
        </div>
      </section>

      <main className="bg-white relative z-10">
        <div className="container mx-auto px-4 py-16 max-w-4xl">
          <div className="prose prose-gray max-w-none space-y-8">
            <section>
              <h2 className="text-2xl font-semibold mb-4">1. Overview</h2>
              <p className="text-gray-600 leading-relaxed">
                At kloudboard, we want you to be completely satisfied with our service. This policy outlines our approach to refunds, cancellations, and billing practices. We strive to be fair and transparent in all our dealings.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mb-4">2. Free Plan</h2>
              <p className="text-gray-600 leading-relaxed">
                Our Free plan is completely free forever with no credit card required. You can use it indefinitely with access to core features including up to 50 GB of storage, 3 active projects, and collaboration with team members and freelancers. There is nothing to cancel or refund on the Free plan.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mb-4">3. Subscription Billing</h2>
              
              <h3 className="text-xl font-medium mb-3">3.1 Billing Cycle</h3>
              <p className="text-gray-600 leading-relaxed mb-4">
                Paid subscriptions are billed in advance on either a monthly or annual basis, depending on your chosen plan. Your billing date is based on when you first upgraded to a paid plan.
              </p>

              <h3 className="text-xl font-medium mb-3">3.2 Per-Seat Pricing</h3>
              <p className="text-gray-600 leading-relaxed mb-4">
                Additional team members and freelancers beyond the free tier are billed per seat. When you add new seats mid-cycle, you will be charged a prorated amount for the remainder of the billing period.
              </p>

              <h3 className="text-xl font-medium mb-3">3.3 Storage Add-ons</h3>
              <p className="text-gray-600 leading-relaxed">
                Extra storage can be added at $10 per TB per month. Storage charges are billed monthly regardless of your subscription cycle.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mb-4">4. Cancellation Policy</h2>
              
              <h3 className="text-xl font-medium mb-3">4.1 How to Cancel</h3>
              <p className="text-gray-600 leading-relaxed mb-4">
                You can cancel your subscription at any time from your Account Settings. Navigate to Settings → Billing → Cancel Subscription. No phone calls or emails required — you have full control.
              </p>

              <h3 className="text-xl font-medium mb-3">4.2 What Happens When You Cancel</h3>
              <ul className="list-disc list-inside text-gray-600 space-y-2 ml-4 mb-4">
                <li>Your subscription remains active until the end of your current billing period</li>
                <li>You retain full access to all features until the period ends</li>
                <li>Your account automatically downgrades to the Free plan after the paid period expires</li>
                <li>All your data and content remains intact on the Free plan</li>
                <li>If you exceed Free plan limits, you'll be prompted to either remove team members/projects or resubscribe</li>
              </ul>

              <h3 className="text-xl font-medium mb-3">4.3 Removing Team Members</h3>
              <p className="text-gray-600 leading-relaxed">
                When you remove paid team members or freelancers, the change takes effect at your next billing cycle. You will not be charged for removed seats in subsequent billing periods.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mb-4">5. Refund Policy</h2>
              
              <h3 className="text-xl font-medium mb-3">5.1 General Policy</h3>
              <p className="text-gray-600 leading-relaxed mb-4">
                We generally do not provide refunds for partial billing periods. When you cancel, you keep access until the end of your paid period, but no refund is issued for the remaining time.
              </p>

              <h3 className="text-xl font-medium mb-3">5.2 Exceptions</h3>
              <p className="text-gray-600 leading-relaxed mb-4">
                We may provide refunds in the following circumstances:
              </p>
              <ul className="list-disc list-inside text-gray-600 space-y-2 ml-4 mb-4">
                <li><strong>Billing errors:</strong> If you were charged incorrectly due to a technical error on our part</li>
                <li><strong>Duplicate charges:</strong> If you were accidentally charged twice for the same period</li>
                <li><strong>New subscriptions:</strong> If you cancel within 7 days of your first paid subscription and have not extensively used the service</li>
                <li><strong>Service unavailability:</strong> If the service was unavailable for an extended period due to issues on our end</li>
              </ul>

              <h3 className="text-xl font-medium mb-3">5.3 Annual Subscriptions</h3>
              <p className="text-gray-600 leading-relaxed">
                Annual subscriptions receive a discount equivalent to 2 months free. If you request a refund on an annual plan after the 7-day window, any refund amount will be calculated based on monthly rates, not the discounted annual rate.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mb-4">6. How to Request a Refund</h2>
              <p className="text-gray-600 leading-relaxed mb-4">
                To request a refund, please contact us at{" "}
                <a href="mailto:support@app.kloudboard.com" className="text-blue-600 hover:underline">
                  support@app.kloudboard.com
                </a>
                {" "}with the following information:
              </p>
              <ul className="list-disc list-inside text-gray-600 space-y-2 ml-4">
                <li>Your account email address</li>
                <li>The date of the charge in question</li>
                <li>The reason for your refund request</li>
                <li>Any relevant screenshots or documentation</li>
              </ul>
              <p className="text-gray-600 leading-relaxed mt-4">
                We aim to respond to all refund requests within 2-3 business days. Approved refunds are typically processed within 5-10 business days and will appear on your original payment method.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mb-4">7. Plan Changes</h2>
              
              <h3 className="text-xl font-medium mb-3">7.1 Upgrading</h3>
              <p className="text-gray-600 leading-relaxed mb-4">
                When you upgrade your plan or add seats, you'll be charged a prorated amount immediately for the remainder of your current billing cycle.
              </p>

              <h3 className="text-xl font-medium mb-3">7.2 Downgrading</h3>
              <p className="text-gray-600 leading-relaxed">
                When you downgrade, the change takes effect at your next billing cycle. You continue to have access to your current plan features until then.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mb-4">8. Beta & Promotional Pricing</h2>
              <p className="text-gray-600 leading-relaxed">
                During our beta period, all features are free. Beta users who sign up for paid plans after launch will receive their promotional discount (50% off forever) for as long as their subscription remains active. Canceling and resubscribing may result in loss of promotional pricing.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mb-4">9. Account Deletion</h2>
              <p className="text-gray-600 leading-relaxed">
                If you wish to delete your account entirely, you can do so from your Account Settings. Account deletion is permanent and cannot be undone. We recommend exporting your data before deletion. Active subscriptions should be canceled before requesting account deletion.
              </p>
            </section>

            <section>
              <h2 className="text-2xl font-semibold mb-4">10. Contact Us</h2>
              <p className="text-gray-600 leading-relaxed">
                If you have any questions about this policy or need assistance with billing, please contact us at:{" "}
                <a href="mailto:support@app.kloudboard.com" className="text-blue-600 hover:underline">
                  support@app.kloudboard.com
                </a>
              </p>
            </section>
          </div>
        </div>
      </main>

      <footer className="bg-gray-50 border-t border-gray-200 py-8">
        <div className="container mx-auto px-4 text-center">
          <p className="text-sm text-gray-500">© 2025 kloudboard, 124 City Road, London, EC1V 2NX, United Kingdom</p>
        </div>
      </footer>
    </div>
  );
}
