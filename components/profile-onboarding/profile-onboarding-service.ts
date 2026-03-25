import { createClient } from "@/lib/supabase/client";
import { compressImage } from "@/lib/utils/compress-image";
import { tokenCall } from "@/lib/axios";
import type { ProfileOnboardingFormData } from "./types";

export class ProfileOnboardingService {
  async uploadAvatar(file: File): Promise<string | null> {
    const compressedBlob = await compressImage(file);
    const compressedFile = new File([compressedBlob], file.name, {
      type: "image/jpeg",
    });

    const formData = new FormData();
    formData.append("file", compressedFile);

    const response = await fetch("/api/upload-avatar", {
      method: "POST",
      body: formData,
      credentials: "include",
    });

    if (!response.ok) {
      let errorMessage = "Upload failed";
      try {
        const error = await response.json();
        errorMessage = error.error || error.message || errorMessage;
      } catch {
        errorMessage = response.statusText || errorMessage;
      }
      throw new Error(errorMessage);
    }

    const data = await response.json();
    return data.avatar_url || data.url || null;
  }

  async updateName(firstName: string, lastName: string): Promise<void> {
    const fullName = [firstName, lastName].filter(Boolean).join(" ");
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({
      data: { full_name: fullName, first_name: firstName, last_name: lastName },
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
    await this.updateName(formData.firstName, formData.lastName);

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
