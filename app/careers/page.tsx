"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { Loader2, ArrowLeft, ArrowRight } from "lucide-react";
import Image from "next/image";
import { MarketingFooter } from "@/components/marketing-footer";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";

const AREAS = [
  { id: "frontend", label: "Frontend Developer (UI/UX)" },
  { id: "engineering", label: "Engineering / Product" },
  { id: "design", label: "Design" },
  { id: "marketing", label: "Marketing & Growth" },
  { id: "sales", label: "Sales / Partnerships" },
  { id: "operations", label: "Operations" },
  { id: "support", label: "Customer Support / Success" },
  { id: "strategy", label: "Strategy / Business" },
];

const EXPERIENCE_LEVELS = [
  "Just getting started",
  "1–3 years",
  "3–7 years",
  "7+ years",
];

export default function CareersPage() {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [step, setStep] = useState(1);
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
    area: "",
    experience: "",
    proofOfWork: "",
    contributions: "",
    motivation: "",
    availability: "",
    socials: "",
  });
  const { toast } = useToast();

  const handleChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleNext = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (step < 8) {
      if (step === 1 && !formData.name.trim()) return;
      if (step === 2 && !formData.email.trim()) return;
      if (step === 3 && !formData.phone.trim()) return;
      if (step === 4 && !formData.area) return;
      if (step === 5 && !formData.experience) return;
      if (step === 7 && !formData.motivation.trim()) return;
      if (step === 8 && !formData.availability.trim()) return;

      setStep(prev => prev + 1);
    } else {
      handleSubmit();
    }
  };

  const canProceed = () => {
    switch (step) {
      case 1: return formData.name.trim().length > 0;
      case 2: return formData.email.trim().length > 0;
      case 3: return formData.phone.trim().length > 0;
      case 4: return formData.area.length > 0;
      case 5: return formData.experience.length > 0;
      case 6: return true;
      case 7: return formData.motivation.trim().length > 0;
      case 8: return formData.availability.trim().length > 0;
      default: return false;
    }
  };

  const handleBack = () => {
    if (step > 1) setStep(prev => prev - 1);
  };

  const handleSubmit = async () => {
    if (!formData.name || !formData.email || !formData.phone || !formData.area || !formData.experience || !formData.motivation || !formData.availability) {
      toast({
        title: "Missing fields",
        description: "Please check all steps are completed.",
        variant: "destructive",
      });
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetch("/api/careers/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      if (!response.ok) {
        throw new Error("Failed to submit application");
      }

      setIsSubmitted(true);
      toast({
        title: "Application submitted!",
        description: "We'll review your application and get back to you soon.",
      });
    } catch (error) {
      console.error(error);
      toast({
        title: "Something went wrong",
        description: "Please try again later.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isSubmitted) {
    return (
      <div className="min-h-screen h-screen overflow-hidden bg-[#e0e7f1] flex flex-col">
        <section className="relative flex-1 flex flex-col">
          <div className="absolute inset-0 bg-gradient-to-b from-[#2563eb] via-[#3b82f6] to-[#60a5fa]" />

          <div className="absolute bottom-0 left-0 right-0 h-24 md:h-64">
            <div className="absolute bottom-0 w-[200%] h-full wave-container">
              <svg viewBox="0 0 2880 320" className="w-full h-full" preserveAspectRatio="none">
                <path fill="#e0e7f1" d="M0,180 C120,170,240,160,360,165 C480,170,600,185,720,190 C840,195,960,185,1080,180 C1200,175,1320,180,1440,185 C1560,170,1680,160,1800,165 C1920,170,2040,185,2160,190 C2280,195,2400,185,2520,180 C2640,175,2760,180,2880,185 L2880,320 L0,320 Z"></path>
              </svg>
            </div>
            <svg viewBox="0 0 1440 200" className="absolute bottom-0 w-full" style={{ height: '60px' }} preserveAspectRatio="none">
              <path fill="#ffffff" d="M0,85 C120,75,240,65,360,70 C480,75,600,90,720,95 C840,100,960,90,1080,85 C1200,80,1320,85,1440,90 L1440,200 L0,200 Z"></path>
            </svg>
          </div>

          <nav className="relative z-10 w-full px-4 md:px-12 py-4 md:py-6 flex items-center justify-between flex-shrink-0">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <Image src="/logo-inverted.png" alt="kloudboard" width={28} height={28} className="md:w-8 md:h-8 object-contain" />
              <span className="text-base md:text-lg font-semibold text-white">kloudboard</span>
            </Link>
          </nav>

          <div className="relative z-10 flex-1 flex items-center justify-center px-4 md:px-6 pb-32 md:pb-40">
            <div className="text-center max-w-md animate-in fade-in zoom-in duration-500">
              <h1 className="text-3xl md:text-4xl lg:text-5xl font-bold text-white mb-4 md:mb-6 tracking-tight">Application Sent!</h1>
              <p className="text-white/90 text-base md:text-lg mb-8 md:mb-10 leading-relaxed font-light">
                We'll review your profile and reach out if you're a good fit.
              </p>
              <Link href="/">
                <Button className="w-full sm:w-auto bg-white text-blue-600 hover:bg-white/90 rounded-full px-8 md:px-10 h-12 md:h-14 text-base md:text-lg font-medium shadow-lg hover:shadow-xl transition-all hover:-translate-y-0.5">
                  Back to Home
                </Button>
              </Link>
            </div>
          </div>
        </section>
      </div>
    );
  }

  const progress = (step / 8) * 100;

  return (
    <>
      <style jsx global>{`
        @keyframes waveScroll {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
        .wave-container {
          animation: waveScroll 20s linear infinite;
        }
      `}</style>

      <div className="min-h-screen flex flex-col">
        <section className="relative min-h-screen overflow-hidden flex flex-col">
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

            <svg viewBox="0 0 1440 200" className="absolute bottom-0 w-full" style={{ height: '80px' }} preserveAspectRatio="none">
              <path fill="#ffffff" d="M0,85 C120,75,240,65,360,70 C480,75,600,90,720,95 C840,100,960,90,1080,85 C1200,80,1320,85,1440,90 L1440,200 L0,200 Z"></path>
            </svg>
          </div>

          <nav className="relative z-10 w-full px-6 md:px-12 py-6 flex items-center justify-between">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <Image src="/logo-inverted.png" alt="kloudboard" width={32} height={32} className="object-contain" />
              <span className="text-lg font-semibold text-white">kloudboard</span>
            </Link>
          </nav>

          <div className="relative z-10 flex-1 flex items-center justify-center px-6 pb-64 md:pb-72">
            <div className="max-w-4xl mx-auto text-center">
              <h1
                className="text-white leading-[1.1] tracking-tight mb-8 whitespace-nowrap"
                style={{
                  textShadow: '0 2px 10px rgba(0, 0, 0, 0.1)',
                  fontSize: 'clamp(1.75rem, 6vw, 5rem)'
                }}
              >
                <span className="font-light italic">Join the</span>
                {" "}
                <span className="font-semibold">kloudboard team.</span>
              </h1>

              <p
                className="text-lg md:text-xl text-white max-w-xl mx-auto mb-6 font-normal leading-relaxed text-balance"
                style={{ textShadow: '0 1px 8px rgba(0, 0, 0, 0.1)' }}
              >
                Help us build the all-in-one workspace for creative teams.
              </p>

              <div className="w-24 h-px bg-white/30 mx-auto mb-6" />

              <div className="max-w-md mx-auto">
                <div className="w-full">
                  <div className="text-center mb-5">
                    <h2 className="text-2xl font-bold text-white">Apply Now</h2>
                  </div>
                  <div className="flex gap-2 mb-6 justify-center">
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                      <div
                        key={s}
                        className={cn(
                          "h-1.5 w-6 md:w-10 rounded-full transition-all duration-300",
                          s <= step ? "bg-white" : "bg-white/30"
                        )}
                      />
                    ))}
                  </div>

                  <form onSubmit={handleNext} className="space-y-4">
                    <AnimatePresence mode="wait">
                      {step === 1 && (
                        <motion.div
                          key="step1"
                          initial={{ opacity: 0, x: 20 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: -20 }}
                          transition={{ duration: 0.3 }}
                          className="space-y-4"
                        >
                          <Input
                            autoFocus
                            placeholder="What's your name?"
                            value={formData.name}
                            onChange={(e) => handleChange("name", e.target.value)}
                            className="h-12 bg-white border-white/50 text-gray-900 placeholder:text-gray-500 rounded-md"
                          />
                        </motion.div>
                      )}

                      {step === 2 && (
                        <motion.div
                          key="step2"
                          initial={{ opacity: 0, x: 20 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: -20 }}
                          transition={{ duration: 0.3 }}
                          className="space-y-4"
                        >
                          <Input
                            autoFocus
                            type="email"
                            placeholder="Your email address"
                            value={formData.email}
                            onChange={(e) => handleChange("email", e.target.value)}
                            className="h-12 bg-white border-white/50 text-gray-900 placeholder:text-gray-500 rounded-md"
                          />
                        </motion.div>
                      )}

                      {step === 3 && (
                        <motion.div
                          key="step3"
                          initial={{ opacity: 0, x: 20 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: -20 }}
                          transition={{ duration: 0.3 }}
                          className="space-y-4"
                        >
                          <Input
                            autoFocus
                            type="tel"
                            placeholder="Your phone number"
                            value={formData.phone}
                            onChange={(e) => handleChange("phone", e.target.value)}
                            className="h-12 bg-white border-white/50 text-gray-900 placeholder:text-gray-500 rounded-md"
                          />
                        </motion.div>
                      )}

                      {step === 4 && (
                        <motion.div
                          key="step4"
                          initial={{ opacity: 0, x: 20 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: -20 }}
                          transition={{ duration: 0.3 }}
                          className="space-y-4"
                        >
                          <label className="block text-sm font-semibold text-white mb-2">
                            What area would you like to help us with?
                          </label>
                          <select
                            value={formData.area}
                            onChange={(e) => handleChange("area", e.target.value)}
                            className="flex h-12 w-full rounded-md border px-3 py-2 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring bg-white border-white/50 text-gray-900"
                          >
                            <option value="" disabled>Select an option</option>
                            {AREAS.map((area) => (
                              <option key={area.id} value={area.id}>{area.label}</option>
                            ))}
                          </select>
                        </motion.div>
                      )}

                      {step === 5 && (
                        <motion.div
                          key="step5"
                          initial={{ opacity: 0, x: 20 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: -20 }}
                          transition={{ duration: 0.3 }}
                          className="space-y-4"
                        >
                          <label className="block text-sm font-semibold text-white mb-2">
                            Roughly how experienced are you?
                          </label>
                          <select
                            value={formData.experience}
                            onChange={(e) => handleChange("experience", e.target.value)}
                            className="flex h-12 w-full rounded-md border px-3 py-2 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring bg-white border-white/50 text-gray-900"
                          >
                            <option value="" disabled>Select an option</option>
                            {EXPERIENCE_LEVELS.map((level) => (
                              <option key={level} value={level}>{level}</option>
                            ))}
                          </select>
                        </motion.div>
                      )}

                      {step === 6 && (
                        <motion.div
                          key="step6"
                          initial={{ opacity: 0, x: 20 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: -20 }}
                          transition={{ duration: 0.3 }}
                          className="space-y-4"
                        >
                          <label className="block text-sm font-semibold text-white mb-2">
                            Show us what you&apos;ve built (optional)
                          </label>
                          <Input
                            autoFocus
                            placeholder="Portfolio, GitHub, LinkedIn..."
                            value={formData.proofOfWork}
                            onChange={(e) => handleChange("proofOfWork", e.target.value)}
                            className="h-12 bg-white border-white/50 text-gray-900 placeholder:text-gray-500 rounded-md"
                          />
                          <Textarea
                            placeholder="Briefly describe your contributions..."
                            value={formData.contributions}
                            onChange={(e) => handleChange("contributions", e.target.value)}
                            className="min-h-[80px] bg-white border-white/50 text-gray-900 placeholder:text-gray-500 rounded-md resize-y"
                          />
                        </motion.div>
                      )}

                      {step === 7 && (
                        <motion.div
                          key="step7"
                          initial={{ opacity: 0, x: 20 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: -20 }}
                          transition={{ duration: 0.3 }}
                          className="space-y-4"
                        >
                          <label className="block text-sm font-semibold text-white mb-2">
                            Why do you want to join us?
                          </label>
                          <Textarea
                            autoFocus
                            placeholder="What drives you? Why would we be a good match?"
                            value={formData.motivation}
                            onChange={(e) => handleChange("motivation", e.target.value)}
                            className="min-h-[100px] bg-white border-white/50 text-gray-900 placeholder:text-gray-500 rounded-md resize-y"
                          />
                        </motion.div>
                      )}

                      {step === 8 && (
                        <motion.div
                          key="step8"
                          initial={{ opacity: 0, x: 20 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: -20 }}
                          transition={{ duration: 0.3 }}
                          className="space-y-4"
                        >
                          <label className="block text-sm font-semibold text-white mb-2">
                            Last few details
                          </label>
                          <Input
                            autoFocus
                            placeholder="How soon can you start?"
                            value={formData.availability}
                            onChange={(e) => handleChange("availability", e.target.value)}
                            className="h-12 bg-white border-white/50 text-gray-900 placeholder:text-gray-500 rounded-md"
                          />
                          <Input
                            placeholder="Link to your socials (optional)"
                            value={formData.socials}
                            onChange={(e) => handleChange("socials", e.target.value)}
                            className="h-12 bg-white border-white/50 text-gray-900 placeholder:text-gray-500 rounded-md"
                          />
                        </motion.div>
                      )}
                    </AnimatePresence>

                    <div className="flex gap-3 pt-2">
                      {step > 1 && (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={handleBack}
                          className="h-11 bg-white/20 border-white/30 text-white hover:bg-white/30"
                        >
                          <ArrowLeft className="h-4 w-4 mr-2" />
                          Back
                        </Button>
                      )}
                      <Button
                        type="submit"
                        className="flex-1 h-11 font-semibold bg-white text-blue-600 hover:bg-white/90"
                        disabled={isSubmitting || !canProceed()}
                      >
                        {isSubmitting ? (
                          <>
                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                            Sending...
                          </>
                        ) : step === 8 ? (
                          "Submit Application"
                        ) : (
                          <>
                            Continue
                            <ArrowRight className="h-4 w-4 ml-2" />
                          </>
                        )}
                      </Button>
                    </div>
                  </form>
                </div>
              </div>
            </div>
          </div>
        </section>
        <MarketingFooter />
      </div>
    </>
  );
}