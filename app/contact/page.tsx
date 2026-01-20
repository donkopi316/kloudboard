import Link from "next/link";
import Image from "next/image";
import { Mail } from "lucide-react";

export default function ContactPage() {
  return (
    <div className="min-h-screen h-screen overflow-y-auto">
      <section className="relative overflow-hidden min-h-screen flex flex-col">
        <div className="absolute inset-0 bg-gradient-to-b from-[#2563eb] via-[#3b82f6] to-[#60a5fa]" />
        
        <div className="absolute bottom-0 left-0 right-0">
          <svg viewBox="0 0 1440 120" className="w-full" preserveAspectRatio="none" style={{ height: '60px' }}>
            <path fill="#f9fafb" d="M0,60 C240,100 480,20 720,60 C960,100 1200,20 1440,60 L1440,120 L0,120 Z" />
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

        <div className="relative z-10 flex-1 flex items-center justify-center px-6" style={{ paddingBottom: '10vh' }}>
          <div className="max-w-2xl mx-auto text-center">
            <h1 className="text-4xl sm:text-5xl md:text-6xl text-white leading-[1.1] tracking-tight mb-6" style={{ textShadow: '0 2px 10px rgba(0, 0, 0, 0.1)' }}>
              <span className="font-light italic">Need help?</span> <span className="font-semibold">Contact us</span>
            </h1>
            
            <p className="text-lg md:text-xl text-white/90 mb-10">
              We&apos;re here to help with any questions or feedback.
            </p>

            <a 
              href="mailto:support@kloudboard.com"
              className="inline-flex items-center gap-3 bg-white text-blue-600 px-8 py-4 rounded-full font-semibold text-lg hover:bg-white/90 transition-colors shadow-lg shadow-blue-900/20"
            >
              <Mail className="h-5 w-5" />
              support@kloudboard.com
            </a>

            <p className="text-white/70 text-sm mt-8">
              We typically respond within 24 hours
            </p>
          </div>
        </div>
      </section>

      {}
      <footer className="bg-gray-50 border-t border-gray-200 py-8">
        <div className="container mx-auto px-4 text-center">
          <p className="text-sm text-gray-500">© 2025 kloudboard, 124 City Road, London, EC1V 2NX, United Kingdom</p>
        </div>
      </footer>
    </div>
  );
}
