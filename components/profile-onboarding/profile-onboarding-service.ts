import { createClient } from "@/lib/supabase/client";
import { compressImage } from "@/lib/utils/compress-image";
import { tokenCall } from "@/lib/axios";
import type { ProfileOnboardingFormData } from "./types";

export class ProfileOnboardingService {
  async uploadAvatar(file: File): Promise<string | null> {
    const supabase = createClient();

    const compressedBlob = await compressImage(file);
    const compressedFile = new File([compressedBlob], file.name, {
      type: "image/jpeg",
    });

    const formData = new FormData();
    formData.append("file", compressedFile);

    const {
      data: { session },
      error: sessionError,
    } = await supabase.auth.getSession();

    if (sessionError || !session?.access_token) {
      throw new Error("No authentication token available. Please log in again.");
    }

    const backendUrl =
      process.env.NEXT_PUBLIC_BACKEND_URL ||
      process.env.NEXT_PUBLIC_BASE_URL ||
      "";
    let normalizedBackendUrl = backendUrl.replace(/\/$/, "");
    if (normalizedBackendUrl.endsWith("/api")) {
      normalizedBackendUrl = normalizedBackendUrl.replace(/\/api$/, "");
    }

    const url = `${normalizedBackendUrl}/api/uploads/avatar`;

    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${session.access_token}`,
      },
      body: formData,
    });

    if (!response.ok) {
      let errorMessage = "Upload failed";
      try {
        const error = await response.json();
        errorMessage = error.message || error.error || errorMessage;
      } catch {
        errorMessage = response.statusText || errorMessage;
      }
      throw new Error(errorMessage);
    }

    const data = await response.json();
    return data.url || data.avatar_url || data.data?.url || null;
  }

  async updateName(fullName: string): Promise<void> {
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({
      data: { full_name: fullName },
    });
    if (error) throw error;
  }

  async saveProfileOnboarding(
    formData: ProfileOnboardingFormData,
    isInvitedUser: boolean,
  ): Promise<void> {
    // Upload avatar if provided
    if (formData.avatarFile) {
      await this.uploadAvatar(formData.avatarFile);
    }

    // Update name via Supabase
    await this.updateName(formData.fullName);

    // Build payload — timezone + availability always included
    const payload: Record<string, any> = {
      timezone: formData.timezone,
      availability: formData.availability,
    };

    if (isInvitedUser) {
      if (formData.payoutMethod) {
        payload.payout_method = formData.payoutMethod;
        payload.payout_details = formData.payoutDetails;
      }
    } else {
      payload.role = formData.role;
      payload.team_size = formData.teamSize;
      payload.use_case = formData.useCase;
    }

    // Save profile onboarding data via backend
    await tokenCall.patch("/users/profile-onboarding", payload);
  }
}
