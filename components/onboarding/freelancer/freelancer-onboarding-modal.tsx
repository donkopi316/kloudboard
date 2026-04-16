"use client";

import { useState, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CountryCombobox } from "@/components/ui/country-combobox";
import { LINKABLE_COUNTRY_CODES, getPhonePlaceholder, formatPhoneInput, getForeignTaxIdPlaceholder, formatForeignTaxId } from "@/lib/linkable-countries";
import { Loader2, Camera, Users, Landmark, X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { createClient } from "@/lib/supabase/client";
import { apiFetch } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { AvatarImage } from "@/components/ui/avatar-image";
import { AvailabilityStep } from "@/components/profile-onboarding/steps/availability-step";
import { DEFAULT_AVAILABILITY } from "@/components/profile-onboarding/config";
import type { ProfileOnboardingFormData } from "@/components/profile-onboarding/types";

function PayPalIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M15.607 4.653H8.941L6.645 19.251H1.82L4.862 0h7.995c3.754 0 6.375 2.294 6.473 5.513-.648-.478-2.105-.86-3.722-.86m6.57 5.546c0 3.41-3.01 6.853-6.958 6.853h-2.493L11.595 24H6.74l1.845-11.538h3.592c4.208 0 7.346-3.634 7.153-6.949a5.24 5.24 0 0 1 2.848 4.686M9.653 5.546h6.408c.907 0 1.942.222 2.363.541-.195 2.741-2.655 5.483-6.441 5.483H8.714Z" />
    </svg>
  );
}

function VenmoIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M20.3 1.2c1.05 1.7 1.52 3.46 1.52 5.67 0 7.06-6.03 12.9-10.9 17.53H3.66L0 2.48l7.05-.65 2.12 16.94c1.96-3.2 4.39-8.22 4.39-11.66 0-2.12-.37-3.56-1-4.73L20.3 1.2Z" />
    </svg>
  );
}

function CashAppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M23.59 3.475a5.1 5.1 0 00-3.05-3.05c-1.31-.42-2.5-.42-4.92-.42H8.36c-2.4 0-3.61 0-4.9.4a5.1 5.1 0 00-3.05 3.06C0 4.765 0 5.965 0 8.365v7.27c0 2.41 0 3.6.4 4.9a5.1 5.1 0 003.05 3.05c1.3.41 2.5.41 4.9.41h7.28c2.41 0 3.61 0 4.9-.4a5.1 5.1 0 003.06-3.06c.41-1.3.41-2.5.41-4.9v-7.25c0-2.41 0-3.61-.41-4.91zm-6.17 4.63l-.93.93a.5.5 0 01-.67.01 5 5 0 00-3.22-1.18c-.97 0-1.94.32-1.94 1.21 0 .9 1.04 1.2 2.24 1.65 2.1.7 3.84 1.58 3.84 3.64 0 2.24-1.74 3.78-4.58 3.95l-.26 1.2a.49.49 0 01-.48.39H9.63l-.09-.01a.5.5 0 01-.38-.59l.28-1.27a6.54 6.54 0 01-2.88-1.57v-.01a.48.48 0 010-.68l1-.97a.49.49 0 01.67 0c.91.86 2.13 1.34 3.39 1.32 1.3 0 2.17-.55 2.17-1.42 0-.87-.88-1.1-2.54-1.72-1.76-.63-3.43-1.52-3.43-3.6 0-2.42 2.01-3.6 4.39-3.71l.25-1.23a.48.48 0 01.48-.38h1.78l.1.01c.26.06.43.31.37.57l-.27 1.37c.9.3 1.75.77 2.48 1.39l.02.02c.19.2.19.5 0 .68z" />
    </svg>
  );
}

/** Turns API/backend error messages into short, user-friendly text for toasts and inline errors. */
function formatPayoutErrorMessage(raw: string): string {
  const msg = raw.trim();
  if (/not supported for user's country|not available in your country/i.test(msg)) {
    return "This payout method isn't available in your country. Try PayPal or bank transfer.";
  }
  if (/Venmo.*country|country.*Venmo/i.test(msg)) {
    return "Venmo isn't available in your country. Try PayPal or bank transfer instead.";
  }
  if (/postcode.*required|postal code.*required/i.test(msg)) {
    return "Please enter your postal code to continue.";
  }
  if (/unable to change already verified ssn/i.test(msg)) {
    return "Your tax information is already on file. You can continue to the next step.";
  }
  const dotsPayoutMatch = msg.match(/Dots add [\s\S]*? payout method failed \(\d+\):\s*(.+)/i);
  if (dotsPayoutMatch) {
    const reason = dotsPayoutMatch[1].trim();
    return reason || "We couldn't add this payout method. Try again or choose another option.";
  }
  if (/Dots submit compliance failed \(\d+\):/i.test(msg)) {
    const afterColon = msg.replace(/^.*:\s*/, "").trim();
    if (/postcode|postal code/i.test(afterColon)) return "Please enter your postal code to continue.";
    return "We couldn't save your tax details. Check the form and try again.";
  }
  return msg;
}

interface FreelancerOnboardingModalProps {
  open: boolean;
  token: string;
  projectName?: string | null;
  initialStatus: { steps: { name: boolean; avatar: boolean; bankDetails: boolean } };
  /** When user returns from Dots bank flow we redirect with ?step=3; pass 3 so modal opens on Connect bank details. */
  initialStep?: number;
  onComplete: () => void;
  onAcceptInvitation: () => Promise<void>;
  /** Optional: when true, hide Profile/Schedule/Join tabs and use this modal only for selecting a payout method (used from My Earnings). */
  payoutOnly?: boolean;
  /** Optional: notify caller when a payout method has been successfully connected (used to update My Earnings pill immediately). */
  onPayoutMethodConnected?: (method: "bank" | "paypal" | "venmo" | "cashapp") => void;
  /** Optional: called when the user closes the modal (e.g. X button or Escape). Parent should set open to false. */
  onClose?: () => void;
}

const TOTAL_STEPS = 4;

export function FreelancerOnboardingModal({
  open,
  token,
  projectName,
  initialStatus,
  initialStep,
  onComplete,
  onAcceptInvitation,
  payoutOnly = false,
  onPayoutMethodConnected,
  onClose,
}: FreelancerOnboardingModalProps) {
  // initialStep: 1|2 = Profile/Schedule, 3 = Bank, 4 = Join
  const [step, setStep] = useState(initialStep ?? 1);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [savingName, setSavingName] = useState(false);
  const [profileSubStep, setProfileSubStep] = useState<1 | 2>(1); // 1 = name/avatar/country/phone, 2 = verify phone
  const [recipientCreated, setRecipientCreated] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [bankCompleted, setBankCompleted] = useState(initialStatus.steps.bankDetails);
  const [bankSkipped, setBankSkipped] = useState(false);
  const [bankSubStep, setBankSubStep] = useState<1 | 2 | 3 | 4>(1);
  const [bankSubmitting, setBankSubmitting] = useState(false);
  const [bankError, setBankError] = useState<string | null>(null);
  const [verificationCode, setVerificationCode] = useState("");
  const [verificationSent, setVerificationSent] = useState(false);
  const [verificationRateLimitHit, setVerificationRateLimitHit] = useState(false);
  const [recipientCountryCode, setRecipientCountryCode] = useState<string>("US");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [complianceType, setComplianceType] = useState<"w9" | "w8ben">("w9");
  const [complianceW9, setComplianceW9] = useState({ name: "", taxId: "", addressLine1: "", city: "", state: "", postalCode: "", country: "US" });
  const [complianceW8ben, setComplianceW8ben] = useState({ countryOfCitizenship: "", name: "", dateOfBirth: "", taxId: "", signature: "", addressLine1: "", city: "", postalCode: "", country: "" });
  const [bankDetails, setBankDetails] = useState({ routingNumber: "", accountNumber: "", accountType: "checking" as "checking" | "savings", accountHolderName: "" });
  const [joining, setJoining] = useState(false);
  const [nextLoading, setNextLoading] = useState(false);
  const [payoutMethodView, setPayoutMethodView] = useState<"select" | "bank" | "paypal" | "venmo" | "cashapp">("select");
  const [selectedPayout, setSelectedPayout] = useState<"bank" | "paypal" | "venmo" | "cashapp" | null>(null);
  const [altPayoutDetails, setAltPayoutDetails] = useState({ paypalEmail: "", venmoPhone: "", cashTag: "" });
  const [timezone, setTimezone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York");
  const [availability, setAvailability] = useState<Record<string, { enabled: boolean; start: string; end: string }>>(() => ({ ...DEFAULT_AVAILABILITY }));
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const supabase = createClient();

  const formatVenmoPhone = (value: string): string => {
    const digits = value.replace(/\D/g, "").slice(0, 10);
    if (!digits) return "";
    if (digits.length <= 3) return `(${digits}`;
    if (digits.length <= 6) return `(${digits.slice(0, 3)}) ${digits.slice(3)}`;
    return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  };

  const step1Valid = (() => {
    const first = firstName.trim();
    const last = lastName.trim();
    if (!first || !last) return false;
    if (/\d/.test(first) || /\d/.test(last)) return false;
    const phoneDigits = recipientPhone.replace(/^\+\d+\s*/, "").replace(/\D/g, "");
    if (!phoneDigits) return false;
    return true;
  })();

  const step3Valid = bankCompleted || bankSkipped; // Bank completed/skipped or alternate method chosen (handled via bankSkipped on Complete/Skip)
  const canProceed =
    (step === 1 && step1Valid) ||
    step === 2 || // Schedule (timezone/working hours) — no validation required
    (step === 3 && step3Valid) ||
    step === 4;

  const handleSaveName = useCallback(async () => {
    if (!step1Valid) return;
    const fullName = [firstName.trim(), lastName.trim()].filter(Boolean).join(" ");
    setSavingName(true);
    try {
      const { error } = await supabase.auth.updateUser({ data: { full_name: fullName, first_name: firstName.trim(), last_name: lastName.trim() } });
      if (error) throw error;
      const session = (await supabase.auth.getSession()).data.session;
      if (session?.access_token) {
        await apiFetch("/api/auth/update-profile", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ full_name: fullName }),
        });
      }
      toast({ title: "Name saved", description: "Your name has been updated." });
    } catch (e: unknown) {
      toast({
        title: "Error",
        description: e instanceof Error ? e.message : "Failed to save name",
        variant: "destructive",
      });
    } finally {
      setSavingName(false);
    }
  }, [firstName, lastName, step1Valid, supabase.auth, toast]);

  const ALLOWED_AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
  const MAX_AVATAR_SIZE = 5 * 1024 * 1024; // 5MB

  const handleAvatarUpload = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
        toast({ title: "Invalid file type", description: "Please upload a JPEG, PNG, or WebP image.", variant: "destructive" });
        return;
      }
      if (file.size > MAX_AVATAR_SIZE) {
        toast({ title: "File too large", description: "Maximum file size is 5MB.", variant: "destructive" });
        return;
      }
      setUploadingAvatar(true);
      try {
        const formData = new FormData();
        formData.append("file", file);
        const res = await fetch("/api/upload-avatar", {
          method: "POST",
          body: formData,
          credentials: "include",
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || err.message || "Upload failed");
        }
        const data = await res.json();
        setAvatarUrl(data.avatar_url || data.url);
        toast({ title: "Photo updated", description: "Profile picture saved." });
      } catch (e: unknown) {
        toast({
          title: "Upload failed",
          description: e instanceof Error ? e.message : "Failed to upload",
          variant: "destructive",
        });
      } finally {
        setUploadingAvatar(false);
      }
    },
    [toast]
  );

  const handleRemoveAvatar = useCallback(async () => {
    setUploadingAvatar(true);
    try {
      const res = await fetch("/api/upload-avatar", { method: "DELETE", credentials: "include" });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to remove photo");
      }
      setAvatarUrl(null);
      toast({ title: "Photo removed", description: "Profile picture cleared." });
    } catch (e: unknown) {
      toast({
        title: "Failed to remove",
        description: e instanceof Error ? e.message : "Could not remove photo",
        variant: "destructive",
      });
    } finally {
      setUploadingAvatar(false);
    }
  }, [toast]);

  const handleRecipientSubmit = useCallback(async () => {
    setBankError(null);
    const nationalDigitsCheck = recipientPhone.replace(/^\+\d+\s*/, "").replace(/\D/g, "");
    if (!nationalDigitsCheck) {
      setBankError("Phone number is required");
      return;
    }
    setBankSubmitting(true);
    try {
      const res = await apiFetch("/api/onboarding/dots-recipient", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          countryCode: recipientCountryCode || undefined,
          phoneNumber: (() => {
            const dialCode = LINKABLE_COUNTRY_CODES.find(c => c.code === recipientCountryCode)?.dialCode || "1";
            // recipientPhone is formatted as "+{dialCode} {national}" by formatPhoneInput
            // Extract national digits by stripping the "+{dialCode} " prefix, then removing non-digits
            const nationalPart = recipientPhone.replace(/^\+\d+\s*/, "");
            const nationalDigits = nationalPart.replace(/\D/g, "");
            if (!nationalDigits) return undefined;
            return `+${dialCode}${nationalDigits}`;
          })(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message ?? data.error ?? "Failed to create recipient");
      setRecipientCreated(true);
      setProfileSubStep(2);
      setVerificationSent(false);
      setVerificationCode("");
      toast({ title: "Saved", description: "Next: verify your phone." });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Something went wrong";
      const friendly = formatPayoutErrorMessage(msg);
      setBankError(friendly);
      toast({ title: "Error", description: friendly, variant: "destructive" });
    } finally {
      setBankSubmitting(false);
    }
  }, [recipientCountryCode, recipientPhone, toast]);

  const handleSendVerificationToken = useCallback(async () => {
    setBankError(null);
    setVerificationRateLimitHit(false);
    setBankSubmitting(true);
    try {
      const res = await apiFetch("/api/onboarding/dots-send-verification-token", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message ?? data.error ?? "Failed to send code");
      setVerificationSent(true);
      toast({ title: "Code sent", description: "Check your phone for the verification code." });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Something went wrong";
      const friendly = formatPayoutErrorMessage(msg);
      setBankError(friendly);
      const isRateLimit =
        /daily limit|try again tomorrow|maximum number of messages/i.test(msg);
      if (isRateLimit) setVerificationRateLimitHit(true);
      toast({
        title: "Error",
        description: isRateLimit
          ? "You've reached the daily limit for verification codes. Please try again tomorrow."
          : friendly,
        variant: "destructive",
      });
    } finally {
      setBankSubmitting(false);
    }
  }, [toast]);

  const handleVerifySubmit = useCallback(async () => {
    const code = verificationCode.trim();
    if (!code) {
      setBankError("Enter the code from your phone.");
      return;
    }
    setBankError(null);
    setBankSubmitting(true);
    try {
      const res = await apiFetch("/api/onboarding/dots-verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message ?? data.error ?? "Verification failed");
      toast({ title: "Verified", description: "Phone verified successfully." });
      setStep(2);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Something went wrong";
      const friendly = formatPayoutErrorMessage(msg);
      setBankError(friendly);
      toast({ title: "Error", description: friendly, variant: "destructive" });
    } finally {
      setBankSubmitting(false);
    }
  }, [verificationCode, toast]);

  const handleComplianceSubmit = useCallback(async () => {
    setBankError(null);
    const useW9Only = payoutMethodView === "venmo" || payoutMethodView === "cashapp";
    if ((complianceType === "w9" || useW9Only) && complianceW9.taxId.trim()) {
      const tinDigits = complianceW9.taxId.replace(/\D/g, "");
      if (tinDigits.length !== 9) {
        setBankError("SSN/EIN must be exactly 9 digits.");
        toast({ title: "Invalid SSN/EIN", description: "Enter a 9-digit SSN or EIN (e.g. 123-45-6789).", variant: "destructive" });
        return;
      }
    }
    if (!useW9Only && complianceType === "w8ben" && !complianceW8ben.dateOfBirth.trim()) {
      setBankError("Date of birth is required for W-8BEN.");
      toast({ title: "Date of birth required", description: "Please enter your date of birth.", variant: "destructive" });
      return;
    }
    if (!useW9Only && complianceType === "w8ben" && !complianceW8ben.taxId.trim()) {
      setBankError("Foreign tax ID is required for W-8BEN.");
      toast({ title: "Foreign tax ID required", description: "Please enter your national tax identification number.", variant: "destructive" });
      return;
    }
    if (!useW9Only && complianceType === "w8ben" && !complianceW8ben.signature.trim()) {
      setBankError("Signature is required for W-8BEN.");
      toast({ title: "Signature required", description: "Please sign by typing your full name.", variant: "destructive" });
      return;
    }
    setBankSubmitting(true);
    try {
      // Ensure the Dots recipient exists before submitting compliance. The backend
      // expects a recipient user (dots_user_id); if it's missing, compliance calls
      // will fail with "Complete the previous step (recipient) first.".
      try {
        const ensureRes = await apiFetch("/api/onboarding/dots-recipient", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            countryCode: recipientCountryCode || undefined,
            phoneNumber: (() => {
              const dialCode = LINKABLE_COUNTRY_CODES.find(c => c.code === recipientCountryCode)?.dialCode || "1";
              const nationalPart = recipientPhone.replace(/^\+\d+\s*/, "");
              const nationalDigits = nationalPart.replace(/\D/g, "");
              if (!nationalDigits) return undefined;
              return `+${dialCode}${nationalDigits}`;
            })(),
          }),
        });
        const ensureData = await ensureRes.json().catch(() => ({}));
        if (!ensureRes.ok) {
          throw new Error(ensureData.message ?? ensureData.error ?? "Failed to create recipient");
        }
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : "Something went wrong";
        const friendly = formatPayoutErrorMessage(msg);
        setBankError(friendly);
        toast({ title: "Error", description: friendly, variant: "destructive" });
        return;
      }

      const payload =
        complianceType === "w9" || useW9Only
          ? {
            type: "w9" as const,
            name: complianceW9.name.trim(),
            taxId: complianceW9.taxId.trim() || undefined,
            addressLine1: complianceW9.addressLine1.trim() || undefined,
            city: complianceW9.city.trim() || undefined,
            state: complianceW9.state.trim() || undefined,
            postalCode: complianceW9.postalCode.trim() || undefined,
            country: complianceW9.country || "US",
          }
          : {
            type: "w8ben" as const,
            countryOfCitizenship: complianceW8ben.countryOfCitizenship.trim(),
            name: complianceW8ben.name.trim() || undefined,
            dateOfBirth: complianceW8ben.dateOfBirth.trim() || undefined,
            taxId: complianceW8ben.taxId.trim() || undefined,
            signature: complianceW8ben.signature.trim() || undefined,
            addressLine1: complianceW8ben.addressLine1.trim() || undefined,
            city: complianceW8ben.city.trim() || undefined,
            postalCode: complianceW8ben.postalCode.trim() || undefined,
            country: complianceW8ben.country.trim() || complianceW8ben.countryOfCitizenship.trim() || undefined,
          };
      const res = await apiFetch("/api/onboarding/dots-compliance", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message ?? data.error ?? "Failed to submit compliance");
      setBankSubStep(4);
      const nextMsg = payoutMethodView === "paypal" ? "Next: add your PayPal email." : payoutMethodView === "venmo" ? "Next: add your Venmo phone." : "Next: bank account.";
      toast({ title: "Saved", description: nextMsg });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Something went wrong";
      const friendly = formatPayoutErrorMessage(msg);
      setBankError(friendly);
      toast({ title: "Error", description: friendly, variant: "destructive" });
    } finally {
      setBankSubmitting(false);
    }
  }, [complianceType, complianceW9, complianceW8ben, payoutMethodView, toast]);

  const [dotsFlowLoading, setDotsFlowLoading] = useState(false);
  // Countries that should use the inline (white-label) bank form instead of redirecting to Dots.
  // Dots does not support ACH payouts for all countries (e.g. CA), so we currently limit this to US only.
  const usesInlineBankForm = recipientCountryCode === "US";

  const handleOpenDotsCompliancePayouts = useCallback(async () => {
    setBankError(null);
    setDotsFlowLoading(true);
    try {
      const redirectUrl = typeof window !== "undefined" && token
        ? `${window.location.origin}/invite/${token}?return_from_bank=1`
        : undefined;
      const res = await apiFetch("/api/onboarding/create-compliance-payouts-flow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ redirectUrl }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message ?? data.error ?? "Failed to create setup link");
      const url = data?.url;
      if (typeof url === "string") {
        window.open(url, "_blank", "noopener,noreferrer");
      } else {
        throw new Error("No redirect URL returned");
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Something went wrong";
      const friendly = formatPayoutErrorMessage(msg);
      setBankError(friendly);
      toast({ title: "Error", description: friendly, variant: "destructive" });
    } finally {
      setDotsFlowLoading(false);
    }
  }, [token, toast]);

  const handleOpenDotsManagePayouts = useCallback(async () => {
    setBankError(null);
    setDotsFlowLoading(true);
    try {
      const redirectUrl = typeof window !== "undefined" && token
        ? `${window.location.origin}/invite/${token}?return_from_bank=1`
        : undefined;
      const res = await apiFetch("/api/onboarding/create-manage-payouts-flow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ redirectUrl }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message ?? data.error ?? "Failed to create bank setup link");
      const url = data?.url;
      if (typeof url === "string") {
        window.open(url, "_blank", "noopener,noreferrer");
      } else {
        throw new Error("No redirect URL returned");
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Something went wrong";
      const friendly = formatPayoutErrorMessage(msg);
      setBankError(friendly);
      toast({ title: "Error", description: friendly, variant: "destructive" });
    } finally {
      setDotsFlowLoading(false);
    }
  }, [token, toast]);

  const handlePayoutMethodSubmit = useCallback(async () => {
    setBankError(null);
    if (!bankDetails.routingNumber.trim() || !bankDetails.accountNumber.trim() || !bankDetails.accountHolderName.trim()) {
      setBankError("Please fill in routing number, account number, and account holder name.");
      return;
    }
    setBankSubmitting(true);
    try {
      const res = await apiFetch("/api/onboarding/dots-payout-method", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          routingNumber: bankDetails.routingNumber.trim(),
          accountNumber: bankDetails.accountNumber.trim(),
          accountType: bankDetails.accountType,
          accountHolderName: bankDetails.accountHolderName.trim(),
          countryCode: recipientCountryCode || "US",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message ?? data.error ?? "Failed to add bank account");
      setBankCompleted(true);
      toast({ title: "Bank details connected", description: "You can proceed to the next step." });

      // In payout-only mode (from My Earnings), immediately close and notify parent so UI updates.
      if (payoutOnly && onPayoutMethodConnected) {
        onPayoutMethodConnected("bank");
        onComplete();
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Something went wrong";
      const friendly = formatPayoutErrorMessage(msg);
      setBankError(friendly);
      toast({ title: "Error", description: friendly, variant: "destructive" });
    } finally {
      setBankSubmitting(false);
    }
  }, [bankDetails, recipientCountryCode, toast]);

  const handleAddPayPalPayoutMethod = useCallback(async () => {
    const email = altPayoutDetails.paypalEmail.trim();
    if (!email) {
      setBankError("Enter your PayPal email.");
      toast({ title: "PayPal email required", description: "Enter the email linked to your PayPal account.", variant: "destructive" });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setBankError("Enter a valid email address.");
      toast({ title: "Invalid email", description: "Enter a valid PayPal email address.", variant: "destructive" });
      return;
    }
    setBankError(null);
    setBankSubmitting(true);
    try {
      const res = await apiFetch("/api/onboarding/dots-payout-method-paypal", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paypalEmail: email }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message ?? data.error ?? "Failed to add PayPal");
      setBankCompleted(true);
      toast({ title: "PayPal connected", description: "You can receive payouts via PayPal." });

      if (payoutOnly && onPayoutMethodConnected) {
        onPayoutMethodConnected("paypal");
        onComplete();
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Something went wrong";
      const friendly = formatPayoutErrorMessage(msg);
      setBankError(friendly);
      toast({ title: "Error", description: friendly, variant: "destructive" });
    } finally {
      setBankSubmitting(false);
    }
  }, [altPayoutDetails.paypalEmail, toast]);

  const handleAddVenmoPayoutMethod = useCallback(async () => {
    const raw = altPayoutDetails.venmoPhone.trim();
    const digits = raw.replace(/\D/g, "").slice(0, 10);
    if (digits.length !== 10) {
      setBankError("Enter a valid 10-digit Venmo phone number.");
      toast({
        title: "Venmo phone required",
        description: "Enter the 10-digit US phone number linked to your Venmo account.",
        variant: "destructive",
      });
      return;
    }
    setBankError(null);
    setBankSubmitting(true);
    try {
      const res = await apiFetch("/api/onboarding/dots-payout-method-venmo", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ venmoPhone: digits }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message ?? data.error ?? "Failed to add Venmo");
      setBankCompleted(true);
      toast({ title: "Venmo connected", description: "You can receive payouts via Venmo." });

      if (payoutOnly && onPayoutMethodConnected) {
        onPayoutMethodConnected("venmo");
        onComplete();
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Something went wrong";
      const friendly = formatPayoutErrorMessage(msg);
      setBankError(friendly);
      toast({ title: "Error", description: friendly, variant: "destructive" });
    } finally {
      setBankSubmitting(false);
    }
  }, [altPayoutDetails.venmoPhone, toast]);

  const handleJoinProject = useCallback(async () => {
    setJoining(true);
    try {
      await onAcceptInvitation();
      onComplete();
    } finally {
      setJoining(false);
    }
  }, [onAcceptInvitation, onComplete]);

  const handleSaveSchedule = useCallback(async () => {
    try {
      const res = await apiFetch("/api/users/profile-onboarding", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          timezone,
          availability,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.message ?? data.error ?? "Failed to save schedule");
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Failed to save schedule";
      toast({
        title: "Error",
        description: msg,
        variant: "destructive",
      });
      throw e;
    }
  }, [timezone, availability, toast, queryClient]);

  const handleNext = () => {
    if (step === 1 && step1Valid) {
      handleSaveName().then(() => setStep(2));
    } else if (step === 2) {
      setNextLoading(true);
      const minSpinnerMs = 400;
      const start = Date.now();
      handleSaveSchedule()
        .then(() => setStep(3))
        .finally(() => {
          const elapsed = Date.now() - start;
          const remaining = Math.max(0, minSpinnerMs - elapsed);
          setTimeout(() => setNextLoading(false), remaining);
        });
    } else if (step === 3) setStep(4);
    else if (step === 4) handleJoinProject();
  };

  const handleBack = () => {
    if (step === 1 && profileSubStep === 2) {
      setProfileSubStep(1);
      setBankError(null);
      return;
    }
    if (step === 3) {
      if (payoutMethodView !== "select") {
        if (bankSubStep === 4) { setBankSubStep(3); return; }
        // From compliance (step 3) or initial — go back to method selection
        setPayoutMethodView("select");
        return;
      }
    }
    if (step > 1) setStep(step - 1);
  };

  const [savingPayoutPreference, setSavingPayoutPreference] = useState(false);

  const handlePayoutSkip = () => {
    setBankSkipped(true);
    setStep(4);
  };

  const handlePayoutComplete = useCallback(async () => {
    const isAlternate = payoutMethodView === "paypal" || payoutMethodView === "venmo" || payoutMethodView === "cashapp";
    if (isAlternate) {
      setSavingPayoutPreference(true);
      try {
        if (payoutMethodView === "paypal" || payoutMethodView === "venmo") {
          const payoutDetails: Record<string, string> = {};
          if (payoutMethodView === "paypal" && altPayoutDetails.paypalEmail.trim()) payoutDetails.paypalEmail = altPayoutDetails.paypalEmail.trim();
          if (payoutMethodView === "venmo" && altPayoutDetails.venmoPhone.trim()) payoutDetails.venmoPhone = altPayoutDetails.venmoPhone.trim();
          const res = await apiFetch("/api/onboarding/payout-preference", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ payout_method: payoutMethodView, payout_details: payoutDetails }),
          });
          if (!res.ok) {
            const data = await res.json().catch(() => ({}));
            throw new Error(data.message || data.error || "Failed to save payout preference");
          }
        }
        setBankSkipped(true);
        setStep(4);
        toast({
          title: "Saved",
          description:
            payoutMethodView === "cashapp"
              ? "Cash App has been connected for payouts."
              : "Your payout preference has been saved.",
        });
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Failed to save. You can skip and add later.";
        toast({
          title: "Error",
          description: formatPayoutErrorMessage(msg),
          variant: "destructive",
        });
      } finally {
        setSavingPayoutPreference(false);
      }
    } else {
      setBankSkipped(true);
      setStep(4);
    }
  }, [payoutMethodView, altPayoutDetails, toast]);

  return (
    <Dialog open={open} onOpenChange={(isOpen) => { if (!isOpen) onClose?.(); }}>
      <DialogContent className="p-0 gap-0 max-w-xl overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl max-h-[85vh] flex flex-col" onPointerDownOutside={(e) => e.preventDefault()}>
        <DialogTitle className="sr-only">{payoutOnly ? "Complete Payout Method" : "Complete your profile"}</DialogTitle>
        <DialogDescription className="sr-only">Finish onboarding steps</DialogDescription>

        {/* Header */}
        <div className="px-6 pt-5 pb-4 shrink-0">
          <h2 className="text-[22px] font-semibold text-gray-900 leading-tight">
            {step === 1 && profileSubStep === 1 && "Set up your profile"}
            {step === 1 && profileSubStep === 2 && "Verify your phone"}
            {step === 2 && "Set your availability"}
            {step === 3 && "Add a payout method"}
            {step === 4 && "Ready to join"}
          </h2>
          <p className="text-[13px] text-gray-400 mt-1">
            {step === 1 && profileSubStep === 1 && "Add your details so your team knows who you are."}
            {step === 1 && profileSubStep === 2 && "We need to verify your phone number for payouts."}
            {step === 2 && "Set your timezone and working hours."}
            {step === 3 && "Choose how you'd like to get paid, or skip for now."}
            {step === 4 && (projectName ? `Join "${projectName}" and start collaborating.` : "Join the project and start collaborating.")}
          </p>
          <div className="flex gap-1 mt-4">
            {[1, 2, 3, 4].map((s) => (
              <div
                key={s}
                className={cn(
                  "h-[3px] flex-1 rounded-full transition-all duration-300",
                  s <= step ? "bg-gray-900" : "bg-gray-100",
                )}
              />
            ))}
          </div>
        </div>

        {/* Tabs — Profile → Schedule (timezone/hours) → Payout Method → Join */}
        <Tabs value={String(step)} onValueChange={(v) => setStep(Number(v))} className="flex-1 flex flex-col min-h-0">
          {!payoutOnly && (
            <div className="px-5 pt-4 shrink-0">
              <TabsList className="w-full h-auto p-1 grid grid-cols-4 gap-1">
                <TabsTrigger value="1" className="py-2 text-sm" disabled={step < 1}>Profile</TabsTrigger>
                <TabsTrigger value="2" className="py-2 text-sm" disabled={step < 2}>Schedule</TabsTrigger>
                <TabsTrigger value="3" className="py-2 text-sm" disabled={step < 3}>Payout Method</TabsTrigger>
                <TabsTrigger value="4" className="py-2 text-sm" disabled={step < 4}>Join</TabsTrigger>
              </TabsList>
            </div>
          )}

          <div className="flex-1 min-h-0 overflow-y-auto h-[380px] px-6 py-5 border-t border-gray-100">
            {/* Step 1: Profile — sub-step 1: name/avatar/country/phone, sub-step 2: verify phone */}
            <TabsContent value="1" className="mt-0 space-y-5">
              {profileSubStep === 1 ? (
                <>
                  <div className="flex flex-col items-center gap-4">
                    <div className="relative">
                      <div
                        className="relative group cursor-pointer"
                        onClick={() => !uploadingAvatar && document.getElementById("freelancer-avatar-input")?.click()}
                      >
                        <AvatarImage
                          src={avatarUrl}
                          alt={[firstName, lastName].filter(Boolean).join(" ") || "You"}
                          fallbackText={[firstName, lastName].filter(Boolean).join(" ") || "?"}
                          size="xl"
                          className="h-20 w-20 text-xl"
                        />
                        {uploadingAvatar && (
                          <div className="absolute inset-0 flex items-center justify-center bg-black/50 rounded-full">
                            <Loader2 className="h-6 w-6 animate-spin text-white" />
                          </div>
                        )}
                        <div className="absolute inset-0 flex items-center justify-center bg-black/40 rounded-full opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                          <Camera className="h-5 w-5 text-white" />
                        </div>
                      </div>
                      {avatarUrl && !uploadingAvatar && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveAvatar();
                          }}
                          className="absolute -top-1 -right-1 h-6 w-6 rounded-full bg-white border border-gray-200 shadow-sm flex items-center justify-center hover:bg-red-50 hover:border-red-200 transition-colors"
                        >
                          <X className="h-3.5 w-3.5 text-gray-500 hover:text-red-500" />
                        </button>
                      )}
                      <input
                        id="freelancer-avatar-input"
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        className="hidden"
                        onChange={handleAvatarUpload}
                        disabled={uploadingAvatar}
                      />
                    </div>
                    <p className="text-xs text-gray-400">Click to upload photo (optional)</p>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label htmlFor="freelancer-firstname" className="text-xs font-medium text-gray-500">
                        First name
                      </label>
                      <Input
                        id="freelancer-firstname"
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        placeholder="First name"
                        className="h-10 text-sm border-[#E4E7EB] rounded-lg"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="freelancer-lastname" className="text-xs font-medium text-gray-500">
                        Last name
                      </label>
                      <Input
                        id="freelancer-lastname"
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                        placeholder="Last name"
                        className="h-10 text-sm border-[#E4E7EB] rounded-lg"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-gray-500">Country</label>
                    <CountryCombobox
                      id="profile-country"
                      options={LINKABLE_COUNTRY_CODES}
                      value={recipientCountryCode}
                      onValueChange={(code) => {
                        const prev = recipientCountryCode;
                        setRecipientCountryCode(code);
                        if (recipientPhone)
                          setRecipientPhone(formatPhoneInput(recipientPhone, code, prev));
                      }}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="profile-phone" className="text-xs font-medium text-gray-500">
                      Phone number
                    </label>
                    <div className="flex h-10 rounded-lg border border-[#E4E7EB] bg-white shadow-sm overflow-hidden focus-within:ring-2 focus-within:ring-primary/20 focus-within:border-primary">
                      <span className="flex items-center gap-1.5 pl-3 pr-2 bg-gray-50 border-r border-[#E4E7EB] text-sm text-gray-500 select-none shrink-0">
                        <span className="text-base leading-none">
                          {(() => {
                            const upper = recipientCountryCode.toUpperCase();
                            if (upper.length !== 2) return "";
                            const off = 0x1f1e6 - 65;
                            return String.fromCodePoint(upper.charCodeAt(0) + off, upper.charCodeAt(1) + off);
                          })()}
                        </span>
                        <span className="font-mono text-xs">+{LINKABLE_COUNTRY_CODES.find(c => c.code === recipientCountryCode)?.dialCode || "1"}</span>
                      </span>
                      <input
                        id="profile-phone"
                        type="tel"
                        value={recipientPhone.replace(/^\+\d+\s*/, "")}
                        onChange={(e) =>
                          setRecipientPhone(formatPhoneInput(e.target.value, recipientCountryCode))
                        }
                        placeholder={getPhonePlaceholder(recipientCountryCode).replace(/^\+\d+\s*/, "")}
                        className="flex-1 px-3 text-sm text-gray-900 placeholder:text-gray-400 outline-none bg-transparent"
                      />
                    </div>
                    <p className="text-xs text-gray-400">Used for identity verification to receive payouts.</p>
                  </div>
                  {bankError && <p className="text-xs text-red-500">{bankError}</p>}
                </>
              ) : (
                <div className="space-y-4">
                  <p className="text-sm text-gray-500">
                    We sent a verification code to your phone. Enter it below to continue.
                  </p>
                  {bankError && <p className="text-sm text-red-500">{bankError}</p>}
                  {verificationRateLimitHit && (
                    <p className="text-sm text-amber-600">
                      Daily limit reached. You can request a new code tomorrow.
                    </p>
                  )}
                  {!verificationSent ? (
                    <Button
                      type="button"
                      className="h-9 px-5 text-[13px] font-medium rounded-lg bg-gray-900 text-white hover:bg-gray-800"
                      onClick={handleSendVerificationToken}
                      disabled={bankSubmitting || verificationRateLimitHit}
                    >
                      {bankSubmitting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Sending...</> : "Send verification code"}
                    </Button>
                  ) : (
                    <>
                      <div className="space-y-1.5">
                        <label htmlFor="verify-code-step1" className="text-xs font-medium text-gray-500">
                          Verification code
                        </label>
                        <Input
                          id="verify-code-step1"
                          value={verificationCode}
                          onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, "").slice(0, 8))}
                          placeholder="123456"
                          className="h-10 text-sm border-[#E4E7EB] rounded-lg"
                          maxLength={8}
                        />
                      </div>
                      <div className="flex items-center gap-3">
                        <Button
                          type="button"
                          className="h-9 px-5 text-[13px] font-medium rounded-lg bg-gray-900 text-white hover:bg-gray-800"
                          onClick={handleVerifySubmit}
                          disabled={bankSubmitting || !verificationCode.trim()}
                        >
                          {bankSubmitting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Verifying...</> : "Verify"}
                        </Button>
                        <button
                          type="button"
                          onClick={handleSendVerificationToken}
                          disabled={bankSubmitting || verificationRateLimitHit}
                          className="text-[13px] text-gray-400 hover:text-gray-600 transition-colors disabled:opacity-50"
                        >
                          Resend code
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </TabsContent>

            {/* Step 2: Timezone + Working hours (like second picture) */}
            <TabsContent value="2" className="mt-0">
              <AvailabilityStep
                formData={
                  {
                    firstName: "",
                    lastName: "",
                    avatarFile: null,
                    avatarPreview: null,
                    timezone,
                    role: "",
                    teamSize: "",
                    useCase: "",
                    availability,
                    payoutMethod: null,
                    payoutDetails: {},
                  } as ProfileOnboardingFormData
                }
                updateField={(field, value) => {
                  if (field === "timezone") setTimezone(value as string);
                  if (field === "availability") setAvailability(value as Record<string, { enabled: boolean; start: string; end: string }>);
                }}
              />
            </TabsContent>

            <TabsContent value="3" className="mt-0 space-y-4">
              {payoutMethodView === "select" ? (
                <>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-gray-500">
                      Payout method
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { id: "bank" as const, label: "Bank Transfer", icon: Landmark },
                        { id: "paypal" as const, label: "PayPal", icon: PayPalIcon },
                        { id: "venmo" as const, label: "Venmo", icon: VenmoIcon },
                        { id: "cashapp" as const, label: "Cash App", icon: CashAppIcon },
                      ].map(({ id, label, icon: Icon }) => {
                        const isSelected = selectedPayout === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setSelectedPayout(id)}
                            className={cn(
                              "flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-colors",
                              isSelected
                                ? "bg-gray-900 border-gray-900"
                                : "border-[#E4E7EB] bg-white hover:bg-gray-50",
                            )}
                          >
                            <div className={cn(
                              "h-8 w-8 rounded-full flex items-center justify-center shrink-0",
                              isSelected ? "bg-white/20" : "bg-gray-100",
                            )}>
                              <Icon className={cn("h-3.5 w-3.5", isSelected ? "text-white" : "text-gray-500")} />
                            </div>
                            <span className={cn("text-sm font-medium", isSelected ? "text-white" : "text-gray-600")}>{label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <p className="text-xs text-gray-400">
                    Select a payout method above, or skip to add one later.
                  </p>
                </>
              ) : (payoutMethodView === "bank" || payoutMethodView === "paypal" || payoutMethodView === "venmo" || payoutMethodView === "cashapp") ? (
                <>
                  <div className="flex items-center gap-2 text-sm font-medium text-gray-900">
                    <div className="h-12 w-12 rounded-2xl bg-gray-50 border border-[#E4E7EB] flex items-center justify-center shrink-0">
                      {payoutMethodView === "paypal" && <PayPalIcon className="h-5 w-5 text-gray-500" />}
                      {payoutMethodView === "venmo" && <VenmoIcon className="h-5 w-5 text-gray-500" />}
                      {payoutMethodView === "bank" && <Landmark className="h-5 w-5 text-gray-500" />}
                      {payoutMethodView === "cashapp" && <CashAppIcon className="h-5 w-5 text-gray-500" />}
                    </div>
                    {payoutMethodView === "paypal" && "Connect PayPal"}
                    {payoutMethodView === "venmo" && "Connect Venmo"}
                    {payoutMethodView === "bank" && "Connect bank details"}
                    {payoutMethodView === "cashapp" && "Connect Cash App"}
                  </div>
                  <p className="text-sm text-gray-500">
                    We need to verify your identity before adding a payout method. This is a one-time setup.
                  </p>
                  {bankCompleted ? (
                    <p className="text-sm text-green-600 font-medium">Bank details connected.</p>
                  ) : (
                    <div className="space-y-4">
                      {bankError && (
                        <p className="text-sm text-destructive">{bankError}</p>
                      )}
                      {bankSubStep === 3 && (
                        <div className="space-y-3">
                          {!(payoutMethodView === "venmo" || payoutMethodView === "cashapp") && (
                            <Tabs value={complianceType} onValueChange={(v) => { setComplianceType(v as "w9" | "w8ben"); setBankError(null); }}>
                              <TabsList className="w-full h-auto p-1 grid grid-cols-2 gap-1 bg-gray-100/80 rounded-xl">
                                <TabsTrigger value="w9" className="py-2 text-sm">W-9 (US)</TabsTrigger>
                                <TabsTrigger value="w8ben" className="py-2 text-sm">W-8BEN (non-US)</TabsTrigger>
                              </TabsList>
                            </Tabs>
                          )}
                          {(complianceType === "w9" || payoutMethodView === "venmo" || payoutMethodView === "cashapp") && (
                            <>
                              <div>
                                <Label htmlFor="w9-name">Full name (as on tax form)</Label>
                                <Input id="w9-name" value={complianceW9.name} onChange={(e) => setComplianceW9((p) => ({ ...p, name: e.target.value }))} placeholder="John Smith" className="mt-1" />
                              </div>
                              <div>
                                <Label htmlFor="w9-taxId">SSN or EIN (optional for some)</Label>
                                <Input
                                  id="w9-taxId"
                                  value={complianceW9.taxId}
                                  onChange={(e) => {
                                    const digits = e.target.value.replace(/\D/g, "").slice(0, 9);
                                    const formatted = digits.length <= 3
                                      ? digits
                                      : digits.length <= 5
                                        ? `${digits.slice(0, 3)}-${digits.slice(3)}`
                                        : `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5)}`;
                                    setComplianceW9((p) => ({ ...p, taxId: formatted }));
                                  }}
                                  placeholder="XXX-XX-XXXX"
                                  className="mt-1"
                                />
                              </div>
                              <div>
                                <Label htmlFor="w9-address">Address</Label>
                                <Input id="w9-address" value={complianceW9.addressLine1} onChange={(e) => setComplianceW9((p) => ({ ...p, addressLine1: e.target.value }))} placeholder="Street address" className="mt-1" />
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <Label htmlFor="w9-city">City</Label>
                                  <Input id="w9-city" value={complianceW9.city} onChange={(e) => setComplianceW9((p) => ({ ...p, city: e.target.value }))} className="mt-1" />
                                </div>
                                <div>
                                  <Label htmlFor="w9-state">State</Label>
                                  <Input id="w9-state" value={complianceW9.state} onChange={(e) => setComplianceW9((p) => ({ ...p, state: e.target.value }))} placeholder="CA" className="mt-1" />
                                </div>
                              </div>
                              <div>
                                <Label htmlFor="w9-postal">Postal code</Label>
                                <Input id="w9-postal" value={complianceW9.postalCode} onChange={(e) => setComplianceW9((p) => ({ ...p, postalCode: e.target.value }))} className="mt-1" />
                              </div>
                            </>
                          )}
                          {complianceType === "w8ben" && payoutMethodView !== "venmo" && payoutMethodView !== "cashapp" && (
                            <>
                              <div>
                                <Label htmlFor="w8-country">Country of citizenship</Label>
                                <div className="mt-1">
                                  <CountryCombobox
                                    id="w8-country"
                                    options={LINKABLE_COUNTRY_CODES.filter((c) => c.code !== "US")}
                                    value={complianceW8ben.countryOfCitizenship}
                                    onValueChange={(v) =>
                                      setComplianceW8ben((p) => ({
                                        ...p,
                                        countryOfCitizenship: v,
                                        taxId: p.countryOfCitizenship === v ? p.taxId : "",
                                      }))
                                    }
                                  />
                                </div>
                              </div>
                              <div>
                                <Label htmlFor="w8-name">Full name</Label>
                                <Input id="w8-name" value={complianceW8ben.name} onChange={(e) => setComplianceW8ben((p) => ({ ...p, name: e.target.value }))} placeholder="Jane Doe" className="mt-1" />
                              </div>
                              <div>
                                <Label htmlFor="w8-dob">Date of birth</Label>
                                <Input id="w8-dob" type="date" value={complianceW8ben.dateOfBirth} onChange={(e) => setComplianceW8ben((p) => ({ ...p, dateOfBirth: e.target.value }))} className="mt-1" />
                              </div>
                              <div>
                                <Label htmlFor="w8-taxId">Foreign tax ID</Label>
                                <Input
                                  id="w8-taxId"
                                  value={complianceW8ben.taxId}
                                  onChange={(e) =>
                                    setComplianceW8ben((p) => ({
                                      ...p,
                                      taxId: formatForeignTaxId(e.target.value, p.countryOfCitizenship),
                                    }))
                                  }
                                  placeholder={complianceW8ben.countryOfCitizenship ? getForeignTaxIdPlaceholder(complianceW8ben.countryOfCitizenship) : "Select country first"}
                                  className="mt-1"
                                />
                                <p className="text-xs text-muted-foreground mt-1">Required for most countries. Format depends on your country of citizenship.</p>
                              </div>
                              <div>
                                <Label htmlFor="w8-address">Address</Label>
                                <Input id="w8-address" value={complianceW8ben.addressLine1} onChange={(e) => setComplianceW8ben((p) => ({ ...p, addressLine1: e.target.value }))} placeholder="Street address" className="mt-1" />
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <Label htmlFor="w8-city">City</Label>
                                  <Input id="w8-city" value={complianceW8ben.city} onChange={(e) => setComplianceW8ben((p) => ({ ...p, city: e.target.value }))} className="mt-1" />
                                </div>
                                <div>
                                  <Label htmlFor="w8-postal">Postal code</Label>
                                  <Input id="w8-postal" value={complianceW8ben.postalCode} onChange={(e) => setComplianceW8ben((p) => ({ ...p, postalCode: e.target.value }))} className="mt-1" />
                                </div>
                              </div>
                              <div>
                                <Label htmlFor="w8-country-addr">Country (address)</Label>
                                <div className="mt-1">
                                  <CountryCombobox
                                    id="w8-country-addr"
                                    options={LINKABLE_COUNTRY_CODES.filter((c) => c.code !== "US")}
                                    value={complianceW8ben.country || complianceW8ben.countryOfCitizenship}
                                    onValueChange={(v) => setComplianceW8ben((p) => ({ ...p, country: v }))}
                                  />
                                </div>
                              </div>
                              <div>
                                <Label htmlFor="w8-signature">Signature</Label>
                                <Input
                                  id="w8-signature"
                                  value={complianceW8ben.signature}
                                  onChange={(e) => setComplianceW8ben((p) => ({ ...p, signature: e.target.value }))}
                                  placeholder="Type your full name to sign"
                                  className="mt-1"
                                />
                                <p className="text-xs text-muted-foreground mt-1">
                                  By typing your name, you certify under penalty of perjury that the information provided is correct.
                                </p>
                              </div>
                            </>
                          )}
                          <div className="flex gap-2">
                            <Button type="button" variant="outline" size="sm" onClick={() => { setPayoutMethodView("select"); setBankError(null); }}>Back</Button>
                            <Button type="button" variant="dark" size="sm" onClick={handleComplianceSubmit} disabled={bankSubmitting}>
                              {bankSubmitting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Saving... </> : "Continue"}
                            </Button>
                          </div>
                        </div>
                      )}
                      {bankSubStep === 4 && (
                        <div className="space-y-3">
                          {payoutMethodView === "paypal" ? (
                            <>
                              <p className="text-sm text-gray-600">Add your PayPal email to receive payouts.</p>
                              <div>
                                <Label htmlFor="paypal-email-dots">PayPal email</Label>
                                <Input
                                  id="paypal-email-dots"
                                  type="email"
                                  placeholder="your@email.com"
                                  value={altPayoutDetails.paypalEmail}
                                  onChange={(e) => setAltPayoutDetails((p) => ({ ...p, paypalEmail: e.target.value }))}
                                  className="mt-1"
                                />
                              </div>
                              {bankError && <p className="text-sm text-red-600">{bankError}</p>}
                              <div className="flex gap-2">
                                <Button type="button" variant="outline" size="sm" onClick={() => { setBankSubStep(3); setBankError(null); }}>Back</Button>
                                <Button type="button" variant="dark" size="sm" onClick={handleAddPayPalPayoutMethod} disabled={bankSubmitting}>
                                  {bankSubmitting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Adding... </> : "Add PayPal"}
                                </Button>
                              </div>
                            </>
                          ) : payoutMethodView === "venmo" ? (
                            <>
                              <p className="text-sm text-gray-600">Add your Venmo phone number to receive payouts.</p>
                              <div>
                                <Label htmlFor="venmo-phone-dots">Venmo phone number</Label>
                                <Input
                                  id="venmo-phone-dots"
                                  type="tel"
                                  placeholder="(555) 123-4567"
                                  value={altPayoutDetails.venmoPhone}
                                  onChange={(e) =>
                                    setAltPayoutDetails((p) => ({
                                      ...p,
                                      venmoPhone: formatVenmoPhone(e.target.value),
                                    }))
                                  }
                                  className="mt-1"
                                />
                                <p className="text-xs text-muted-foreground mt-1">
                                  Use the phone number linked to your Venmo account (and the one you verified above, if possible).
                                </p>
                              </div>
                              {bankError && <p className="text-sm text-red-600">{bankError}</p>}
                              <div className="flex gap-2">
                                <Button type="button" variant="outline" size="sm" onClick={() => { setBankSubStep(3); setBankError(null); }}>Back</Button>
                                <Button type="button" variant="dark" size="sm" onClick={handleAddVenmoPayoutMethod} disabled={bankSubmitting}>
                                  {bankSubmitting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Adding... </> : "Add Venmo"}
                                </Button>
                              </div>
                            </>
                          ) : payoutMethodView === "cashapp" ? (
                            <>
                              <p className="text-sm text-gray-600">
                                You'll be redirected to our payment partner to add Cash App as a payout method.
                              </p>
                              {bankError && <p className="text-sm text-red-600">{bankError}</p>}
                              <div className="flex gap-2">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    setBankSubStep(3);
                                    setBankError(null);
                                  }}
                                >
                                  Back
                                </Button>
                                <Button
                                  type="button"
                                  variant="dark"
                                  size="sm"
                                  onClick={handleOpenDotsManagePayouts}
                                  disabled={dotsFlowLoading}
                                >
                                  {dotsFlowLoading ? (
                                    <>
                                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                      Opening...
                                    </>
                                  ) : (
                                    "Open Cash App setup"
                                  )}
                                </Button>
                              </div>
                            </>
                          ) : !usesInlineBankForm ? (
                            <>
                              <p className="text-sm text-gray-600">
                                Bank payouts for your country are handled through our payment partner. You will be redirected to connect your bank account, set up wire transfer, or add another payout method.
                              </p>
                              <div className="flex gap-2">
                                <Button type="button" variant="outline" size="sm" onClick={() => { setBankSubStep(3); setBankError(null); }}>Back</Button>
                                <Button type="button" variant="dark" size="sm" onClick={handleOpenDotsManagePayouts} disabled={dotsFlowLoading}>
                                  {dotsFlowLoading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Opening... </> : "Connect bank account"}
                                </Button>
                              </div>
                            </>
                          ) : (
                            <>
                              <div>
                                <Label htmlFor="bank-routing">Routing number</Label>
                                <Input
                                  id="bank-routing"
                                  value={bankDetails.routingNumber}
                                  onChange={(e) =>
                                    setBankDetails((p) => ({
                                      ...p,
                                      routingNumber: e.target.value.replace(/\D/g, "").slice(0, 9),
                                    }))
                                  }
                                  placeholder="9 digits"
                                  className="mt-1"
                                  maxLength={9}
                                />
                              </div>
                              <div>
                                <Label htmlFor="bank-account">Account number</Label>
                                <Input id="bank-account" type="password" value={bankDetails.accountNumber} onChange={(e) => setBankDetails((p) => ({ ...p, accountNumber: e.target.value.replace(/\D/g, "") }))} placeholder="Account number" className="mt-1" />
                              </div>
                              <div>
                                <Label htmlFor="bank-type">Account type</Label>
                                <select
                                  id="bank-type"
                                  value={bankDetails.accountType}
                                  onChange={(e) => setBankDetails((p) => ({ ...p, accountType: e.target.value as "checking" | "savings" }))}
                                  className="mt-1 flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
                                >
                                  <option value="checking">Checking</option>
                                  <option value="savings">Savings</option>
                                </select>
                              </div>
                              <div>
                                <Label htmlFor="bank-holder">Account holder name</Label>
                                <Input id="bank-holder" value={bankDetails.accountHolderName} onChange={(e) => setBankDetails((p) => ({ ...p, accountHolderName: e.target.value }))} placeholder="Name on account" className="mt-1" />
                              </div>
                              <div className="flex gap-2">
                                <Button type="button" variant="outline" size="sm" onClick={() => { setBankSubStep(3); setBankError(null); }}>Back</Button>
                                <Button type="button" variant="dark" size="sm" onClick={handlePayoutMethodSubmit} disabled={bankSubmitting}>
                                  {bankSubmitting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Saving... </> : "Connect bank account"}
                                </Button>
                              </div>
                            </>
                          )}
                        </div>
                      )}
                      <Button type="button" variant="ghost" size="sm" className="w-full" onClick={() => setBankSkipped(true)}>
                        Skip for now
                      </Button>
                    </div>
                  )}
                </>
              ) : null}
            </TabsContent>

            <TabsContent value="4" className="mt-0">
              <div className="flex flex-col items-center text-center py-6">
                <div className="h-14 w-14 rounded-full bg-green-50 border border-green-100 flex items-center justify-center mb-4">
                  <Users className="h-6 w-6 text-green-600" />
                </div>
                <p className="text-sm text-gray-500 max-w-xs">
                  Your profile is ready. Click <span className="font-medium text-gray-700">Join project</span> below to start collaborating.
                </p>
              </div>
            </TabsContent>
          </div>
        </Tabs>

        {/* Footer */}
        <div className="px-6 py-4 flex items-center justify-between shrink-0">
          {(step > 1 || (step === 1 && profileSubStep === 2)) ? (
            <button
              type="button"
              onClick={handleBack}
              className="text-[13px] font-medium text-gray-400 hover:text-gray-600 transition-colors"
            >
              Back
            </button>
          ) : (
            <div />
          )}
          <div className="flex items-center gap-3">
            {step === 3 && payoutMethodView === "select" && (
              <button
                type="button"
                onClick={handlePayoutSkip}
                disabled={savingPayoutPreference}
                className="text-[13px] font-medium text-gray-400 hover:text-gray-600 transition-colors disabled:opacity-50"
              >
                Skip
              </button>
            )}
            {step === 3 && payoutMethodView === "select" && (
              <Button
                type="button"
                className="h-9 px-5 text-[13px] font-medium rounded-lg bg-gray-900 text-white hover:bg-gray-800"
                onClick={() => {
                  if (selectedPayout) {
                    setPayoutMethodView(selectedPayout);
                    setBankSubStep(3);
                    setBankError(null);
                    if (selectedPayout === "venmo" || selectedPayout === "cashapp") setComplianceType("w9");
                  } else {
                    handlePayoutComplete();
                  }
                }}
                disabled={savingPayoutPreference || !selectedPayout}
              >
                {savingPayoutPreference ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  "Continue"
                )}
              </Button>
            )}
            {!(step === 3 && payoutMethodView === "select") && !(step === 1 && profileSubStep === 2) && (
              <Button
                type="button"
                className="h-9 px-5 text-[13px] font-medium rounded-lg bg-gray-900 text-white hover:bg-gray-800"
                onClick={handleNext}
                disabled={
                  (step === 1 && !step1Valid) ||
                  (step === 1 && bankSubmitting) ||
                  (step === 3 && !step3Valid) ||
                  (step === 4 && joining)
                }
              >
                {(step === 1 && bankSubmitting) ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : step === 4 && joining ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Joining...
                  </>
                ) : step === 4 ? (
                  "Join project"
                ) : (
                  "Continue"
                )}
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
