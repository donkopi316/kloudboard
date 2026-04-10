import { ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { MarketingFooter } from "@/components/marketing-footer";

export default function BlogLayout({ children }: { children: ReactNode }) {
  return (
    <div
      className="flex flex-col bg-white"
      style={{ height: "100%", overflow: "auto" }}
    >
      {/* Navigation */}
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
              className="text-sm font-medium text-white hidden sm:block"
            >
              Blog
            </Link>
            <Link
              href="/pricing"
              className="text-sm text-white/80 hover:text-white transition-colors hidden sm:block"
            >
              Pricing
            </Link>
            <Link
              href="https://app.kloudboard.com/login?mode=signup"
              className="text-sm font-medium bg-white text-[#2563eb] px-3.5 py-1.5 rounded-lg hover:bg-white/90 transition-colors"
            >
              Get started
            </Link>
          </nav>
        </div>
      </header>

      {/* Content — flex-1 ensures footer stays at bottom */}
      <main className="flex-1">{children}</main>

      <MarketingFooter />
    </div>
  );
}
