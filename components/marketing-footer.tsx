import Link from "next/link";
import Image from "next/image";

export function MarketingFooter() {
  return (
    <footer className="px-4 sm:px-6 pb-6 pt-16">
      <div className="max-w-6xl mx-auto bg-[#2563eb] rounded-2xl px-8 sm:px-12 py-12">
        <div className="flex flex-col lg:flex-row gap-12 lg:gap-16">
          {/* Logo + tagline */}
          <div className="lg:w-48 flex-shrink-0">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <Image
                src="/logo-inverted.png"
                alt="kloudboard"
                width={28}
                height={28}
                className="object-contain"
              />
              <span className="text-base font-semibold text-white">kloudboard</span>
            </Link>
            <p className="mt-3 text-sm text-white/80 leading-relaxed">
              The workspace for creative teams.
            </p>
          </div>

          {/* Link columns */}
          <div className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-8">
            {/* Product */}
            <div>
              <h3 className="text-xs font-semibold text-white/60 uppercase tracking-wider mb-4">Product</h3>
              <ul className="space-y-3">
                <li>
                  <Link href="/#features" className="text-sm text-white/90 hover:text-white transition-colors">
                    Features
                  </Link>
                </li>
                <li>
                  <Link href="/pricing" className="text-sm text-white/90 hover:text-white transition-colors">
                    Pricing
                  </Link>
                </li>
                <li>
                  <Link href="/roadmap" className="text-sm text-white/90 hover:text-white transition-colors">
                    Roadmap
                  </Link>
                </li>
                <li>
                  <Link href="/blog" className="text-sm text-white/90 hover:text-white transition-colors">
                    Blog
                  </Link>
                </li>
              </ul>
            </div>

            {/* Company */}
            <div>
              <h3 className="text-xs font-semibold text-white/60 uppercase tracking-wider mb-4">Company</h3>
              <ul className="space-y-3">
                <li>
                  <Link href="/careers" className="text-sm text-white/90 hover:text-white transition-colors">
                    Careers
                  </Link>
                </li>
                <li>
                  <Link href="/contact" className="text-sm text-white/90 hover:text-white transition-colors">
                    Contact
                  </Link>
                </li>
              </ul>
            </div>

            {/* Legal */}
            <div>
              <h3 className="text-xs font-semibold text-white/60 uppercase tracking-wider mb-4">Legal</h3>
              <ul className="space-y-3">
                <li>
                  <Link href="/privacy" className="text-sm text-white/90 hover:text-white transition-colors">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link href="/terms" className="text-sm text-white/90 hover:text-white transition-colors">
                    Terms of Service
                  </Link>
                </li>
                <li>
                  <Link href="/refund" className="text-sm text-white/90 hover:text-white transition-colors">
                    Refund Policy
                  </Link>
                </li>
              </ul>
            </div>

            {/* Community */}
            <div>
              <h3 className="text-xs font-semibold text-white/60 uppercase tracking-wider mb-4">Community</h3>
              <ul className="space-y-3">
                <li>
                  <a href="https://discord.gg/XZh4aYH4D7" target="_blank" rel="noopener noreferrer" className="text-sm text-white/90 hover:text-white transition-colors">
                    Discord
                  </a>
                </li>
                <li>
                  <a href="https://twitter.com/kloudboard" target="_blank" rel="noopener noreferrer" className="text-sm text-white/90 hover:text-white transition-colors">
                    X / Twitter
                  </a>
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="mt-10 pt-6 border-t border-white/15 flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-xs text-white/80">
            &copy; {new Date().getFullYear()} kloudboard, 124 City Road, London, EC1V 2NX, United Kingdom
          </p>
        </div>
      </div>
    </footer>
  );
}
