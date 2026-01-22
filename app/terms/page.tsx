import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "Terms of Service for kloudboard — Read our terms and conditions for using our platform.",
  openGraph: {
    title: "Terms of Service | kloudboard",
    description: "Terms of Service for kloudboard — Read our terms and conditions for using our platform.",
    images: ["/og-image.png"],
  },
};

export default function TermsPage() {
  return (
    <div className="min-h-screen h-screen overflow-y-auto">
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
              <span className="font-light italic">Terms of</span> <span className="font-semibold">Service</span>
            </h1>
            <p className="text-white/80 text-sm">Last updated: November 25, 2025</p>
          </div>
        </div>
      </section>

      <main className="bg-white relative z-10">
        <div className="container mx-auto px-4 py-16 max-w-4xl">
          <div className="prose prose-gray max-w-none space-y-8">
          <section>
            <h2 className="text-2xl font-semibold mb-4">1. Acceptance of Terms</h2>
            <p className="text-muted-foreground leading-relaxed">
              By accessing or using kloudboard ("the Service"), you agree to be bound by these Terms of Service. If you do not agree to these terms, please do not use our Service.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">2. Description of Service</h2>
            <p className="text-muted-foreground leading-relaxed">
              kloudboard is a content creation and social media management platform that provides:
            </p>
            <ul className="list-disc list-inside text-muted-foreground space-y-2 ml-4 mt-4">
              <li>AI-powered scriptwriting and content generation</li>
              <li>Social media analytics dashboard with connections to YouTube, Twitter/X, Instagram, TikTok, and Facebook</li>
              <li>Team collaboration tools</li>
              <li>Google Calendar integration for scheduling</li>
              <li>Content planning and management features</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">3. Account Registration</h2>
            <p className="text-muted-foreground leading-relaxed mb-4">
              To use our Service, you must:
            </p>
            <ul className="list-disc list-inside text-muted-foreground space-y-2 ml-4">
              <li>Be at least 18 years old</li>
              <li>Provide accurate and complete registration information</li>
              <li>Maintain the security of your account credentials</li>
              <li>Notify us immediately of any unauthorized access</li>
            </ul>
            <p className="text-muted-foreground leading-relaxed mt-4">
              You are responsible for all activities that occur under your account.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">4. Subscription and Payments</h2>
            
            <h3 className="text-xl font-medium mb-3">4.1 Pricing</h3>
            <p className="text-muted-foreground leading-relaxed mb-4">
              kloudboard offers subscription plans as displayed on our pricing page. Prices are subject to change with notice.
            </p>

            <h3 className="text-xl font-medium mb-3">4.2 Billing</h3>
            <p className="text-muted-foreground leading-relaxed mb-4">
              Subscriptions are billed in advance on a monthly or annual basis. Payment is processed securely through Stripe.
            </p>

            <h3 className="text-xl font-medium mb-3">4.3 Cancellation</h3>
            <p className="text-muted-foreground leading-relaxed mb-4">
              You may cancel your subscription at any time. Access continues until the end of your current billing period. We do not provide refunds for partial billing periods.
            </p>

            <h3 className="text-xl font-medium mb-3">4.4 Team Members</h3>
            <p className="text-muted-foreground leading-relaxed">
              Additional team members may be added to your account at the applicable per-seat pricing. Team member access is billed according to their assigned role tier.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">5. Social Media Integrations</h2>
            <p className="text-muted-foreground leading-relaxed mb-4">
              By connecting your social media accounts, you:
            </p>
            <ul className="list-disc list-inside text-muted-foreground space-y-2 ml-4">
              <li>Authorize us to access your account data through official platform APIs</li>
              <li>Agree to comply with each platform's terms of service</li>
              <li>Understand that we display analytics data as provided by each platform</li>
              <li>Can disconnect any account at any time from your dashboard</li>
            </ul>
            <p className="text-muted-foreground leading-relaxed mt-4">
              We are not responsible for changes to third-party API availability or data accuracy.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">6. AI-Generated Content</h2>
            <p className="text-muted-foreground leading-relaxed mb-4">
              Our Service uses AI to generate content suggestions and scripts. You acknowledge that:
            </p>
            <ul className="list-disc list-inside text-muted-foreground space-y-2 ml-4">
              <li>AI-generated content is provided as a starting point and should be reviewed before use</li>
              <li>You are responsible for the final content you publish</li>
              <li>AI outputs may occasionally be inaccurate or inappropriate</li>
              <li>You retain ownership of content you create using our tools</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">7. Acceptable Use</h2>
            <p className="text-muted-foreground leading-relaxed mb-4">
              You agree not to:
            </p>
            <ul className="list-disc list-inside text-muted-foreground space-y-2 ml-4">
              <li>Use the Service for any illegal purpose</li>
              <li>Generate content that is harmful, abusive, or violates others' rights</li>
              <li>Attempt to gain unauthorized access to our systems</li>
              <li>Interfere with or disrupt the Service</li>
              <li>Resell or redistribute the Service without authorization</li>
              <li>Use automated systems to access the Service beyond normal use</li>
              <li>Violate any applicable laws or regulations</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">8. Intellectual Property</h2>
            
            <h3 className="text-xl font-medium mb-3">8.1 Our Property</h3>
            <p className="text-muted-foreground leading-relaxed mb-4">
              The Service, including its design, features, and underlying technology, is owned by kloudboard and protected by intellectual property laws.
            </p>

            <h3 className="text-xl font-medium mb-3">8.2 Your Content</h3>
            <p className="text-muted-foreground leading-relaxed">
              You retain ownership of content you create. By using our Service, you grant us a limited license to store and process your content solely to provide the Service.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">9. Team Collaboration</h2>
            <p className="text-muted-foreground leading-relaxed">
              When you invite team members to your workspace, you are responsible for their actions within your account. Team members may access shared content based on their assigned permissions and role.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">10. Limitation of Liability</h2>
            <p className="text-muted-foreground leading-relaxed">
              TO THE MAXIMUM EXTENT PERMITTED BY LAW, KLOUDBOARD SHALL NOT BE LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES, INCLUDING LOSS OF PROFITS, DATA, OR BUSINESS OPPORTUNITIES, ARISING FROM YOUR USE OF THE SERVICE.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">11. Disclaimer of Warranties</h2>
            <p className="text-muted-foreground leading-relaxed">
              THE SERVICE IS PROVIDED "AS IS" WITHOUT WARRANTIES OF ANY KIND. WE DO NOT GUARANTEE THAT THE SERVICE WILL BE UNINTERRUPTED, ERROR-FREE, OR THAT SOCIAL MEDIA INTEGRATIONS WILL ALWAYS BE AVAILABLE.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">12. Indemnification</h2>
            <p className="text-muted-foreground leading-relaxed">
              You agree to indemnify and hold kloudboard harmless from any claims, damages, or expenses arising from your use of the Service, violation of these Terms, or infringement of any third-party rights.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">13. Termination</h2>
            <p className="text-muted-foreground leading-relaxed">
              We may suspend or terminate your account if you violate these Terms. Upon termination, your right to use the Service ceases immediately. You may request deletion of your data in accordance with our Privacy Policy.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">14. Changes to Terms</h2>
            <p className="text-muted-foreground leading-relaxed">
              We may modify these Terms at any time. We will notify you of material changes via email or through the Service. Continued use after changes constitutes acceptance of the new Terms.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">15. Governing Law</h2>
            <p className="text-muted-foreground leading-relaxed">
              These Terms are governed by the laws of Norway. Any disputes shall be resolved in the courts of Norway.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">16. Contact</h2>
            <p className="text-muted-foreground leading-relaxed">
              For questions about these Terms, please contact us at:{" "}
              <a href="mailto:support@app.kloudboard.com" className="text-primary hover:underline">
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
