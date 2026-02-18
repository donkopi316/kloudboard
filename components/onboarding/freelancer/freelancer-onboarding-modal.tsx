"use client";

import { useState, useCallback } from "react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { LINKABLE_COUNTRY_CODES, getPhonePlaceholder, formatPhoneInput, getForeignTaxIdPlaceholder, formatForeignTaxId } from "@/lib/linkable-countries";
import { Loader2, Camera, User, Image, CreditCard, Users } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { createClient } from "@/lib/supabase/client";
import { apiFetch, getBackendUrl } from "@/lib/api-client";
import { AvatarImage } from "@/components/ui/avatar-image";

interface FreelancerOnboardingModalProps {
  open: boolean;
  token: string;
  projectName?: string | null;
  initialStatus: { steps: { name: boolean; avatar: boolean; bankDetails: boolean } };
  /** When user returns from Dots bank flow we redirect with ?step=3; pass 3 so modal opens on Connect bank details. */
  initialStep?: number;
  onComplete: () => void;
  onAcceptInvitation: () => Promise<void>;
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
}: FreelancerOnboardingModalProps) {
  const [step, setStep] = useState(initialStep ?? 1);
  const [fullName, setFullName] = useState("");
  const [savingName, setSavingName] = useState(false);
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
  const { toast } = useToast();
  const supabase = createClient();

  const step1Valid = (() => {
    const trimmed = fullName.trim();
    if (!trimmed) return false;
    if (/\d/.test(trimmed)) return false;
    return trimmed.split(/\s+/).filter(Boolean).length >= 2;
  })();

  const step2Valid = !!avatarUrl;
  const step3Valid = bankCompleted || bankSkipped;
  const canProceed =
    (step === 1 && step1Valid) ||
    (step === 2 && (step2Valid || true)) ||
    (step === 3 && step3Valid) ||
    step === 4;

  const handleSaveName = useCallback(async () => {
    const trimmed = fullName.trim();
    if (!step1Valid) return;
    setSavingName(true);
    try {
      const { error } = await supabase.auth.updateUser({ data: { full_name: trimmed } });
      if (error) throw error;
      const session = (await supabase.auth.getSession()).data.session;
      if (session?.access_token) {
        await apiFetch("/api/auth/update-profile", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ full_name: trimmed }),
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
  }, [fullName, step1Valid, supabase.auth, toast]);

  const handleAvatarUpload = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file || !file.type.startsWith("image/")) {
        toast({ title: "Invalid file", description: "Please choose an image file.", variant: "destructive" });
        return;
      }
      setUploadingAvatar(true);
      try {
        const formData = new FormData();
        formData.append("file", file);
        const session = (await supabase.auth.getSession()).data.session;
        if (!session?.access_token) throw new Error("Not authenticated");
        const res = await fetch(`${getBackendUrl()}/api/uploads/avatar`, {
          method: "POST",
          headers: { Authorization: `Bearer ${session.access_token}` },
          body: formData,
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.message || err.error || "Upload failed");
        }
        const data = await res.json();
        setAvatarUrl(data.url || data.avatar_url || data.data?.url);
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
    [supabase.auth, toast]
  );

  const handleRecipientSubmit = useCallback(async () => {
    setBankError(null);
    setBankSubmitting(true);
    try {
      const res = await apiFetch("/api/onboarding/dots-recipient", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          countryCode: recipientCountryCode || undefined,
          phoneNumber: recipientPhone.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message ?? data.error ?? "Failed to create recipient");
      setBankSubStep(2);
      setVerificationSent(false);
      setVerificationCode("");
      toast({ title: "Saved", description: "Next: verify your phone." });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Something went wrong";
      setBankError(msg);
      toast({ title: "Error", description: msg, variant: "destructive" });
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
      setBankError(msg);
      const isRateLimit =
        /daily limit|try again tomorrow|maximum number of messages/i.test(msg);
      if (isRateLimit) setVerificationRateLimitHit(true);
      toast({
        title: "Error",
        description: isRateLimit
          ? "You've reached the daily limit for verification codes. Please try again tomorrow."
          : msg,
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
      setBankSubStep(3);
      toast({ title: "Verified", description: "Next: tax information." });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Something went wrong";
      setBankError(msg);
      toast({ title: "Error", description: msg, variant: "destructive" });
    } finally {
      setBankSubmitting(false);
    }
  }, [verificationCode, toast]);

  const handleComplianceSubmit = useCallback(async () => {
    setBankError(null);
    if (complianceType === "w9" && complianceW9.taxId.trim()) {
      const tinDigits = complianceW9.taxId.replace(/\D/g, "");
      if (tinDigits.length !== 9) {
        setBankError("SSN/EIN must be exactly 9 digits.");
        toast({ title: "Invalid SSN/EIN", description: "Enter a 9-digit SSN or EIN (e.g. 123-45-6789).", variant: "destructive" });
        return;
      }
    }
    if (complianceType === "w8ben" && !complianceW8ben.dateOfBirth.trim()) {
      setBankError("Date of birth is required for W-8BEN.");
      toast({ title: "Date of birth required", description: "Please enter your date of birth.", variant: "destructive" });
      return;
    }
    if (complianceType === "w8ben" && !complianceW8ben.taxId.trim()) {
      setBankError("Foreign tax ID is required for W-8BEN.");
      toast({ title: "Foreign tax ID required", description: "Please enter your national tax identification number.", variant: "destructive" });
      return;
    }
    if (complianceType === "w8ben" && !complianceW8ben.signature.trim()) {
      setBankError("Signature is required for W-8BEN.");
      toast({ title: "Signature required", description: "Please sign by typing your full name.", variant: "destructive" });
      return;
    }
    setBankSubmitting(true);
    try {
      const payload =
        complianceType === "w9"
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
      toast({ title: "Saved", description: "Next: bank account." });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Something went wrong";
      setBankError(msg);
      toast({ title: "Error", description: msg, variant: "destructive" });
    } finally {
      setBankSubmitting(false);
    }
  }, [complianceType, complianceW9, complianceW8ben, toast]);

  const [dotsFlowLoading, setDotsFlowLoading] = useState(false);
  // Countries that should use the inline (white-label) bank form instead of redirecting to Dots.
  // Dots does not support ACH payouts for all countries (e.g. CA), so we currently limit this to US only.
  const usesInlineBankForm = recipientCountryCode === "US";

  const handleOpenDotsCompliancePayouts = useCallback(async () => {
    setBankError(null);
    setDotsFlowLoading(true);
    try {
      const redirectUrl = typeof window !== "undefined" && token
        ? `${window.location.origin}/invite/${token}?step=3`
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
        window.location.href = url;
      } else {
        throw new Error("No redirect URL returned");
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Something went wrong";
      setBankError(msg);
      toast({ title: "Error", description: msg, variant: "destructive" });
    } finally {
      setDotsFlowLoading(false);
    }
  }, [token, toast]);

  const handleOpenDotsManagePayouts = useCallback(async () => {
    setBankError(null);
    setDotsFlowLoading(true);
    try {
      const redirectUrl = typeof window !== "undefined" && token
        ? `${window.location.origin}/invite/${token}?step=3`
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
        window.location.href = url;
      } else {
        throw new Error("No redirect URL returned");
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Something went wrong";
      setBankError(msg);
      toast({ title: "Error", description: msg, variant: "destructive" });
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
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Something went wrong";
      setBankError(msg);
      toast({ title: "Error", description: msg, variant: "destructive" });
    } finally {
      setBankSubmitting(false);
    }
  }, [bankDetails, recipientCountryCode, toast]);

  const handleJoinProject = useCallback(async () => {
    setJoining(true);
    try {
      await onAcceptInvitation();
      onComplete();
    } finally {
      setJoining(false);
    }
  }, [onAcceptInvitation, onComplete]);

  const handleNext = () => {
    if (step === 1 && step1Valid) handleSaveName().then(() => setStep(2));
    else if (step === 2) setStep(3);
    else if (step === 3) setStep(4);
    else if (step === 4) handleJoinProject();
  };

  const handleBack = () => {
    if (step > 1) setStep(step - 1);
  };

  return (
    <Dialog open={open} onOpenChange={() => { }}>
      <DialogContent className="p-0 gap-0 max-w-xl overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl max-h-[85vh] flex flex-col" onPointerDownOutside={(e) => e.preventDefault()}>
        <DialogTitle className="sr-only">Complete your profile</DialogTitle>
        <DialogDescription className="sr-only">Finish onboarding steps</DialogDescription>

        {/* Header — matches member modal */}
        <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB] shrink-0">
          <AvatarImage
            src={avatarUrl}
            alt={fullName || "You"}
            fallbackText={fullName || "?"}
            size="md"
            className="h-9 w-9"
          />
          <div className="flex-1">
            <h2 className="text-lg font-semibold text-gray-900">Complete your profile</h2>
            <p className="text-sm text-gray-500">
              {projectName ? `You're joining "${projectName}". ` : ""}
              Finish these steps to get started.
            </p>
          </div>
        </div>

        {/* Tabs — matches member modal (Role, Permissions, Payout) */}
        <Tabs value={String(step)} onValueChange={(v) => setStep(Number(v))} className="flex-1 flex flex-col min-h-0">
          <div className="px-5 pt-4 shrink-0">
            <TabsList className="w-full h-auto p-1 grid grid-cols-4 gap-1">
              <TabsTrigger value="1" className="py-2 text-sm" disabled={step < 1}>Name</TabsTrigger>
              <TabsTrigger value="2" className="py-2 text-sm" disabled={step < 2}>Photo</TabsTrigger>
              <TabsTrigger value="3" className="py-2 text-sm" disabled={step < 3}>Bank</TabsTrigger>
              <TabsTrigger value="4" className="py-2 text-sm" disabled={step < 4}>Join</TabsTrigger>
            </TabsList>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto h-[420px] px-5 py-4">
            <TabsContent value="1" className="mt-0 space-y-4">
              <div className="flex items-center gap-2 text-sm font-medium text-gray-900">
                <div className="h-12 w-12 rounded-2xl bg-gray-50 border border-[#E4E7EB] flex items-center justify-center shrink-0">
                  <User className="h-5 w-5 text-gray-500" />
                </div>
                Full name
              </div>
              <div>
                <Label htmlFor="freelancer-fullname" className="text-[11px] font-medium text-muted-foreground/50 uppercase tracking-wide">First and last name</Label>
                <Input
                  id="freelancer-fullname"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Jane Smith"
                  className="mt-1.5 h-11 border-[#E4E7EB] rounded-xl"
                />
                <p className="text-xs text-gray-500 mt-1.5">No numbers; at least first and last name.</p>
              </div>
            </TabsContent>

            <TabsContent value="2" className="mt-0 space-y-4">
              <div className="flex items-center gap-2 text-sm font-medium text-gray-900">
                <div className="h-12 w-12 rounded-2xl bg-gray-50 border border-[#E4E7EB] flex items-center justify-center shrink-0">
                  <Image className="h-5 w-5 text-gray-500" />
                </div>
                Profile picture
              </div>
              <div className="flex flex-col items-center gap-3">
                <div className="relative">
                  <AvatarImage
                    src={avatarUrl}
                    alt={fullName || "You"}
                    fallbackText={fullName || "?"}
                    size="xl"
                  />
                  {uploadingAvatar && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/50 rounded-full">
                      <Loader2 className="h-6 w-6 animate-spin text-white" />
                    </div>
                  )}
                  <label className="absolute bottom-0 right-0 flex h-8 w-8 items-center justify-center rounded-full bg-gray-900 text-white cursor-pointer hover:bg-gray-800 transition-colors">
                    <Camera className="h-4 w-4" />
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleAvatarUpload}
                      disabled={uploadingAvatar}
                    />
                  </label>
                </div>
                <p className="text-xs text-gray-500">Optional. You can skip and add later.</p>
              </div>
            </TabsContent>

            <TabsContent value="3" className="mt-0 space-y-4">
              <div className="flex items-center gap-2 text-sm font-medium text-gray-900">
                <div className="h-12 w-12 rounded-2xl bg-gray-50 border border-[#E4E7EB] flex items-center justify-center shrink-0">
                  <CreditCard className="h-5 w-5 text-gray-500" />
                </div>
                Connect bank details
              </div>
              <p className="text-sm text-gray-500">
                Connect your bank account so you can receive payments for this project.
              </p>
              {bankCompleted ? (
                <p className="text-sm text-green-600 font-medium">Bank details connected.</p>
              ) : (
                <div className="space-y-4">
                  {bankError && (
                    <p className="text-sm text-destructive">{bankError}</p>
                  )}
                  {bankSubStep === 1 && (
                    <div className="space-y-3">
                      <p className="text-xs text-muted-foreground">Country and optional phone for payment setup.</p>
                      <div>
                        <Label htmlFor="bank-country">Country code</Label>
                        <Select
                          value={recipientCountryCode}
                          onValueChange={(code) => {
                            const prev = recipientCountryCode;
                            setRecipientCountryCode(code);
                            if (recipientPhone)
                              setRecipientPhone(formatPhoneInput(recipientPhone, code, prev));
                          }}
                        >
                          <SelectTrigger id="bank-country" className="mt-1">
                            <SelectValue placeholder="Select country" />
                          </SelectTrigger>
                          <SelectContent className="max-h-60 overflow-y-scroll">
                            {LINKABLE_COUNTRY_CODES.map(({ code, name }) => (
                              <SelectItem key={code} value={code}>
                                {code} – {name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label htmlFor="bank-phone">Phone (optional)</Label>
                        <Input
                          id="bank-phone"
                          type="tel"
                          value={recipientPhone}
                          onChange={(e) =>
                            setRecipientPhone(formatPhoneInput(e.target.value, recipientCountryCode))
                          }
                          placeholder={getPhonePlaceholder(recipientCountryCode)}
                          className="mt-1"
                        />
                      </div>
                      <Button type="button" variant="dark" size="sm" onClick={handleRecipientSubmit} disabled={bankSubmitting}>
                        {bankSubmitting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Saving... </> : "Continue"}
                      </Button>
                    </div>
                  )}
                  {bankSubStep === 2 && (
                    <div className="space-y-3">
                      <p className="text-xs text-muted-foreground">Dots requires phone verification before tax compliance. We’ll send a code to the number you provided.</p>
                      {verificationRateLimitHit && (
                        <p className="text-sm text-amber-600 dark:text-amber-500">
                          Daily limit reached. You can request a new code tomorrow.
                        </p>
                      )}
                      {!verificationSent ? (
                        <Button type="button" variant="dark" size="sm" className="bg-gray-600 hover:bg-gray-500 shadow-sm" onClick={handleSendVerificationToken} disabled={bankSubmitting || verificationRateLimitHit}>
                          {bankSubmitting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Sending... </> : "Send verification code"}
                        </Button>
                      ) : (
                        <>
                          <div>
                            <Label htmlFor="verify-code">Verification code</Label>
                            <Input
                              id="verify-code"
                              value={verificationCode}
                              onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, "").slice(0, 8))}
                              placeholder="123456"
                              className="mt-1"
                              maxLength={8}
                            />
                          </div>
                          <div className="flex gap-2">
                            <Button type="button" variant="outline" size="sm" onClick={handleSendVerificationToken} disabled={bankSubmitting || verificationRateLimitHit}>
                              Resend code
                            </Button>
                            <Button type="button" variant="dark" size="sm" onClick={handleVerifySubmit} disabled={bankSubmitting || !verificationCode.trim()}>
                              {bankSubmitting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Verifying... </> : "Verify"}
                            </Button>
                          </div>
                        </>
                      )}
                      <Button type="button" variant="ghost" size="sm" onClick={() => { setBankSubStep(1); setBankError(null); setVerificationRateLimitHit(false); }}>
                        Back
                      </Button>
                    </div>
                  )}
                  {bankSubStep === 3 && (
                    <div className="space-y-3">
                      <Tabs value={complianceType} onValueChange={(v) => { setComplianceType(v as "w9" | "w8ben"); setBankError(null); }}>
                        <TabsList className="w-full h-auto p-1 grid grid-cols-2 gap-1 bg-gray-100/80 rounded-xl">
                          <TabsTrigger value="w9" className="py-2 text-sm">W-9 (US)</TabsTrigger>
                          <TabsTrigger value="w8ben" className="py-2 text-sm">W-8BEN (non-US)</TabsTrigger>
                        </TabsList>
                      </Tabs>
                      {complianceType === "w9" && (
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
                      {complianceType === "w8ben" && (
                        <>
                          <div>
                            <Label htmlFor="w8-country">Country of citizenship</Label>
                            <Select
                              value={complianceW8ben.countryOfCitizenship || undefined}
                              onValueChange={(v) =>
                                setComplianceW8ben((p) => ({
                                  ...p,
                                  countryOfCitizenship: v,
                                  taxId: p.countryOfCitizenship === v ? p.taxId : "",
                                }))
                              }
                            >
                              <SelectTrigger id="w8-country" className="mt-1">
                                <SelectValue placeholder="Select country" />
                              </SelectTrigger>
                              <SelectContent className="max-h-60 overflow-y-scroll">
                                {LINKABLE_COUNTRY_CODES.filter((c) => c.code !== "US").map(({ code, name }) => (
                                  <SelectItem key={code} value={code}>
                                    {code} – {name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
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
                            <Select
                              value={complianceW8ben.country || complianceW8ben.countryOfCitizenship || undefined}
                              onValueChange={(v) => setComplianceW8ben((p) => ({ ...p, country: v }))}
                            >
                              <SelectTrigger id="w8-country-addr" className="mt-1">
                                <SelectValue placeholder="Select country" />
                              </SelectTrigger>
                              <SelectContent className="max-h-60 overflow-y-scroll">
                                {LINKABLE_COUNTRY_CODES.filter((c) => c.code !== "US").map(({ code, name }) => (
                                  <SelectItem key={code} value={code}>
                                    {code} – {name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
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
                        <Button type="button" variant="outline" size="sm" onClick={() => { setBankSubStep(2); setBankError(null); }}>Back</Button>
                        <Button type="button" variant="dark" size="sm" onClick={handleComplianceSubmit} disabled={bankSubmitting}>
                          {bankSubmitting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Saving... </> : "Continue"}
                        </Button>
                      </div>
                    </div>
                  )}
                  {bankSubStep === 4 && (
                    <div className="space-y-3">
                      {!usesInlineBankForm ? (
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
            </TabsContent>

            <TabsContent value="4" className="mt-0 space-y-4">
              <div className="flex items-center gap-2 text-sm font-medium text-gray-900">
                <div className="h-12 w-12 rounded-2xl bg-gray-50 border border-[#E4E7EB] flex items-center justify-center shrink-0">
                  <Users className="h-5 w-5 text-gray-500" />
                </div>
                Join project
              </div>
              <p className="text-sm text-gray-500">
                You're all set. Click below to join the project and start working.
              </p>
            </TabsContent>
          </div>
        </Tabs>

        {/* Footer — matches member modal (Cancel / Save Changes) */}
        <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-between shrink-0">
          <Button type="button" variant="ghost" size="sm" onClick={handleBack} disabled={step === 1}>
            Back
          </Button>
          <Button
            type="button"
            variant="dark"
            size="sm"
            onClick={handleNext}
            disabled={
              (step === 1 && !step1Valid) ||
              (step === 3 && !step3Valid) ||
              (step === 4 && joining)
            }
          >
            {step === 4 && joining ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Joining...
              </>
            ) : step === 4 ? (
              "Join project"
            ) : (
              "Next"
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
