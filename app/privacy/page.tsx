import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "Privacy Policy for kloudboard — Learn how we collect, use, and protect your data.",
  openGraph: {
    title: "Privacy Policy | kloudboard",
    description: "Privacy Policy for kloudboard — Learn how we collect, use, and protect your data.",
    images: ["/og-image.png"],
  },
};

export default function PrivacyPage() {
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
              <span className="font-light italic">Privacy</span> <span className="font-semibold">Policy</span>
            </h1>
            <p className="text-white/80 text-sm">Last updated: November 25, 2025</p>
          </div>
        </div>
      </section>

      <main className="bg-white relative z-10">
        <div className="container mx-auto px-4 py-16 max-w-4xl">
          <div className="prose prose-gray max-w-none space-y-8">
          <section>
            <h2 className="text-2xl font-semibold mb-4">1. Introduction</h2>
            <p className="text-muted-foreground leading-relaxed">
              kloudboard ("we," "our," or "us") is committed to protecting your privacy. This Privacy Policy explains how we collect, use, disclose, and safeguard your information when you use our content creation and social media management platform.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">2. Information We Collect</h2>
            
            <h3 className="text-xl font-medium mb-3">2.1 Account Information</h3>
            <p className="text-muted-foreground leading-relaxed mb-4">
              When you create an account, we collect your email address, name, and authentication credentials through our secure authentication provider (Supabase).
            </p>

            <h3 className="text-xl font-medium mb-3">2.2 Social Media Data</h3>
            <p className="text-muted-foreground leading-relaxed mb-4">
              When you connect your social media accounts, we access data through official APIs from the following platforms:
            </p>
            <ul className="list-disc list-inside text-muted-foreground space-y-2 ml-4">
              <li><strong>YouTube:</strong> Channel information, video analytics, subscriber counts, and revenue data (via YouTube Data API and YouTube Analytics API)</li>
              <li><strong>Twitter/X:</strong> Profile information, tweet engagement, and follower data</li>
              <li><strong>Instagram:</strong> Profile information and media engagement metrics</li>
              <li><strong>TikTok:</strong> Profile information and video performance data</li>
              <li><strong>Facebook:</strong> Page information and engagement insights</li>
            </ul>

            <h3 className="text-xl font-medium mb-3 mt-6">2.3 Content Data</h3>
            <p className="text-muted-foreground leading-relaxed">
              We store scripts, content drafts, and other creative materials you create within our platform. This includes AI-generated content and your edits.
            </p>

            <h3 className="text-xl font-medium mb-3 mt-6">2.4 Usage Data</h3>
            <p className="text-muted-foreground leading-relaxed">
              We collect information about how you interact with our platform, including features used, time spent, and actions taken.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">3. How We Use Your Information</h2>
            <ul className="list-disc list-inside text-muted-foreground space-y-2 ml-4">
              <li>Provide and maintain our services</li>
              <li>Display your social media analytics in a unified dashboard</li>
              <li>Generate AI-powered content suggestions and scripts</li>
              <li>Process payments and manage subscriptions</li>
              <li>Send service-related communications</li>
              <li>Improve and optimize our platform</li>
              <li>Comply with legal obligations</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">4. Data Storage and Security</h2>
            <p className="text-muted-foreground leading-relaxed mb-4">
              We implement industry-standard security measures to protect your data:
            </p>
            <ul className="list-disc list-inside text-muted-foreground space-y-2 ml-4">
              <li>All social media OAuth tokens are encrypted at rest using AES-256 encryption</li>
              <li>Data is transmitted using TLS/SSL encryption</li>
              <li>We use Supabase for secure data storage with row-level security</li>
              <li>Payment information is processed securely through Stripe</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">5. Third-Party Services</h2>
            <p className="text-muted-foreground leading-relaxed mb-4">
              We integrate with the following third-party services:
            </p>
            <ul className="list-disc list-inside text-muted-foreground space-y-2 ml-4">
              <li><strong>Supabase:</strong> Authentication and database services</li>
              <li><strong>Stripe:</strong> Payment processing</li>
              <li><strong>Google APIs:</strong> YouTube and Calendar integration</li>
              <li><strong>Twitter API:</strong> Twitter/X integration</li>
              <li><strong>Meta APIs:</strong> Instagram and Facebook integration</li>
              <li><strong>TikTok API:</strong> TikTok integration</li>
              <li><strong>Anthropic/Google AI:</strong> AI content generation</li>
              <li><strong>Resend:</strong> Email communications</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">6. Data Sharing</h2>
            <p className="text-muted-foreground leading-relaxed">
              We do not sell your personal information. We may share data only:
            </p>
            <ul className="list-disc list-inside text-muted-foreground space-y-2 ml-4 mt-4">
              <li>With service providers who assist in operating our platform</li>
              <li>When required by law or to protect our rights</li>
              <li>With your consent or at your direction</li>
              <li>With team members you invite to collaborate (limited to shared workspace data)</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">7. Your Rights</h2>
            <p className="text-muted-foreground leading-relaxed mb-4">
              You have the right to:
            </p>
            <ul className="list-disc list-inside text-muted-foreground space-y-2 ml-4">
              <li>Access your personal data</li>
              <li>Correct inaccurate data</li>
              <li>Delete your account and associated data</li>
              <li>Disconnect social media accounts at any time</li>
              <li>Export your content and data</li>
              <li>Opt out of marketing communications</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">8. Data Retention</h2>
            <p className="text-muted-foreground leading-relaxed">
              We retain your data for as long as your account is active. Upon account deletion, we will delete your personal data within 30 days, except where retention is required by law. Social media tokens are immediately revoked upon disconnection.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">9. Cookies</h2>
            <p className="text-muted-foreground leading-relaxed">
              We use essential cookies for authentication and session management. We do not use third-party tracking cookies for advertising purposes.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">10. Children's Privacy</h2>
            <p className="text-muted-foreground leading-relaxed">
              Our service is not intended for users under 18 years of age. We do not knowingly collect data from children.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">11. Changes to This Policy</h2>
            <p className="text-muted-foreground leading-relaxed">
              We may update this Privacy Policy from time to time. We will notify you of significant changes via email or through our platform.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold mb-4">12. Contact Us</h2>
            <p className="text-muted-foreground leading-relaxed">
              If you have questions about this Privacy Policy, please contact us at:{" "}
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
