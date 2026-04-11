import { createClient } from "@/lib/supabase/client";
import { apiFetch } from "@/lib/api-client";
import {
  CONTENT_FORMAT_OPTIONS,
  PLATFORM_OPTIONS,
  PAYMENT_APP_OPTIONS,
  AVAILABLE_TOOLS,
} from "./config";
import type { OnboardingFormData } from "./types";
import { getIndependentProjectCreationEligibility } from "@/lib/project-creation-eligibility";

export class OnboardingService {
  private supabase = createClient();

  async createProject(formData: OnboardingFormData, isFirstProject: boolean) {
    const { data: { user } } = await this.supabase.auth.getUser();
    if (!user) throw new Error("Not authenticated");

    const eligibility = await getIndependentProjectCreationEligibility(this.supabase, user.id);
    if (!eligibility.allowed) {
      if (eligibility.reason === "member_only") {
        throw new Error(
          "Team members cannot create their own workspace. Contact a project owner if you need one.",
        );
      }
      throw new Error(eligibility.message ?? "Could not verify workspace permissions.");
    }

    const { data: project, error: projectError } = await this.supabase
      .from("projects")
      .insert({
        user_id: user.id,
        name: formData.projectName,
        description: "",
        payout_mode: "accrual",
      })
      .select()
      .single();

    if (projectError) throw projectError;

    // So project APIs (templates, permissions, etc.) recognize the creator as a member
    await this.supabase
      .from("project_members")
      .insert({
        project_id: project.id,
        user_id: user.id,
        role: "Owner",
        role_tier: "admin",
      })
      .then((r) => { if (r.error) console.warn("project_members insert:", r.error.message); });

    if (isFirstProject) {
      try {
        await this.saveOnboardingAnswers(user.id, project.id, formData);
      } catch (e) {
        console.warn("Failed to save onboarding answers (non-fatal):", e);
      }
    }

    localStorage.setItem("selectedProjectId", project.id);

    return project.id;
  }

  private async saveOnboardingAnswers(
    userId: string,
    projectId: string,
    formData: OnboardingFormData
  ) {
    const formatsData = this.prepareFormatsData(formData.selectedFormats);
    const platformsData = this.preparePlatformsData(
      formData.selectedPlatforms,
      formData.otherPlatformText
    );
    const paymentData = this.preparePaymentData(formData);
    const toolsData = this.prepareToolsData(
      formData.selectedTools,
      formData.otherToolText
    );

    const res = await apiFetch("/api/onboarding/answers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId,
        projectId,
        usageType: { value: formData.usageType },
        contentFormats: formatsData,
        platforms: platformsData,
        teamSize: { value: formData.teamSize },
        tools: toolsData,
        paymentMethods: paymentData,
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error((err as { message?: string }).message || "Failed to save onboarding answers");
    }
  }

  private prepareFormatsData(selectedFormats: string[]) {
    return selectedFormats.map((id) => {
      const format = CONTENT_FORMAT_OPTIONS.find((f) => f.id === id);
      return {
        id: id,
        name: format?.name || id,
        description: format?.description || "",
      };
    });
  }

  private preparePlatformsData(
    selectedPlatforms: string[],
    otherPlatformText: string
  ) {
    return selectedPlatforms
      .map((id) => {
        const platform = PLATFORM_OPTIONS.find((p) => p.id === id);
        if (id === "other" && otherPlatformText) {
          const customPlatforms = otherPlatformText
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean);
          return customPlatforms.map((customPlatform) => ({
            id: `custom_${customPlatform.toLowerCase().replace(/\s+/g, "_")}`,
            name: customPlatform,
            custom: true,
          }));
        }
        return {
          id: id,
          name: platform?.name || id,
          custom: false,
        };
      })
      .flat();
  }

  private preparePaymentData(formData: OnboardingFormData) {
    return {
      method: formData.paymentMethod,
      apps:
        formData.paymentMethod === "manual"
          ? formData.selectedPaymentApps.map((id) => {
              const app = PAYMENT_APP_OPTIONS.find((a) => a.id === id);
              return {
                id: id,
                name: app?.name || id,
              };
            })
          : [],
      automation_description:
        formData.paymentMethod === "automated"
          ? formData.automationDescription
          : undefined,
    };
  }

  private prepareToolsData(selectedTools: string[], otherToolText: string) {
    return selectedTools
      .map((id) => {
        const tool = AVAILABLE_TOOLS.find((t) => t.id === id);
        if (id === "other" && otherToolText) {
          const customTools = otherToolText
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean);
          return customTools.map((customTool) => ({
            id: `custom_${customTool.toLowerCase().replace(/\s+/g, "_")}`,
            name: customTool,
            custom: true,
          }));
        }
        return {
          id: id,
          name: tool?.name || id,
          custom: false,
        };
      })
      .flat();
  }
}
