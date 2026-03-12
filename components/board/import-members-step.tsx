"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Users,
  Mail,
  UserX,
  Info,
  AlertCircle,
  ArrowRight,
  Send,
  Loader2,
  Check,
} from "lucide-react";
import type { MemberMappingEntry } from "@/lib/csv/types";
import type { ParsedBoard } from "@/lib/csv/types";
import { MAPPING_VALUES } from "@/lib/csv/types";
import type { TeamMemberInfo } from "@/lib/types/team.types";
import { apiFetch } from "@/lib/api-client";
import { useToast } from "@/hooks/use-toast";

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

interface ImportMembersStepProps {
  memberMappings: MemberMappingEntry[];
  onMemberMappingsChange: (mappings: MemberMappingEntry[]) => void;
  existingMembers: TeamMemberInfo[];
  projectId: string;
  showValidation?: boolean;
}

export function ImportMembersStep({
  memberMappings,
  onMemberMappingsChange,
  existingMembers,
  projectId,
  showValidation,
}: ImportMembersStepProps) {
  const hasExistingMembers = existingMembers.length > 0;
  const { toast } = useToast();

  // Track invite status per member: "idle" | "sending" | "sent" | "error"
  const [inviteStatus, setInviteStatus] = useState<Record<string, "idle" | "sending" | "sent" | "error">>({});

  const sendInvite = async (memberName: string, email: string) => {
    setInviteStatus((prev) => ({ ...prev, [memberName]: "sending" }));
    try {
      const res = await apiFetch(`/api/projects/${projectId}/team/invite`, {
        method: "POST",
        body: JSON.stringify({ email, user_type: "member" }),
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        setInviteStatus((prev) => ({ ...prev, [memberName]: "sent" }));
        toast({
          title: "Invitation sent",
          description: `${email} has been invited to your project`,
        });

      } else {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Failed to send invite");
      }
    } catch (err: any) {
      setInviteStatus((prev) => ({ ...prev, [memberName]: "error" }));
      toast({
        title: "Invite failed",
        description: err.message || "Could not send invitation",
        variant: "destructive",
      });
    }
  };

  const updateMemberMapping = (index: number, update: Partial<MemberMappingEntry>) => {
    const next = [...memberMappings];
    next[index] = { ...next[index], ...update };
    onMemberMappingsChange(next);
  };

  const inviteCount = memberMappings.filter((m) => m.action === "invite").length;
  const mapCount = memberMappings.filter((m) => m.action === "map").length;
  const ghostCount = memberMappings.filter((m) => m.action === "ghost").length;
  const invitesWithoutEmail = memberMappings.filter(
    (m) => m.action === "invite" && (!m.inviteEmail || !isValidEmail(m.inviteEmail))
  ).length;

  if (memberMappings.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-8 gap-2">
        <Users className="h-8 w-8 text-gray-300" />
        <p className="text-sm text-gray-500">No members found in the import</p>
        <p className="text-xs text-gray-400">You can add team members after import from Settings</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Info banner */}
      {!hasExistingMembers ? (
        <div className="flex items-start gap-2 p-2.5 rounded-lg bg-blue-50 border border-blue-100">
          <Mail className="h-3.5 w-3.5 text-blue-500 shrink-0 mt-0.5" />
          <p className="text-[11px] text-blue-700 leading-relaxed">
            Your project has no team members yet. <strong>Invite</strong> will send an email invitation to join your project — once they accept, their cards will be assigned to them. <strong>Ghost</strong> keeps their content visible under a placeholder name without sending an invite.
          </p>
        </div>
      ) : (
        <div className="flex items-start gap-2 p-2.5 rounded-lg bg-gray-50 border border-[#E4E7EB]">
          <Info className="h-3.5 w-3.5 text-gray-400 shrink-0 mt-0.5" />
          <p className="text-[11px] text-gray-500 leading-relaxed">
            <strong>Map</strong> links to an existing team member. <strong>Invite</strong> sends an email invitation to join your project. <strong>Ghost</strong> keeps their content visible under a placeholder name.
          </p>
        </div>
      )}

      {/* Validation warning */}
      {showValidation && invitesWithoutEmail > 0 && (
        <div className="flex items-center gap-2 p-2 rounded-lg bg-amber-50 border border-amber-200">
          <AlertCircle className="h-3.5 w-3.5 text-amber-500 shrink-0" />
          <p className="text-[11px] text-amber-700">
            {invitesWithoutEmail} member{invitesWithoutEmail !== 1 ? "s" : ""} set to invite {invitesWithoutEmail !== 1 ? "are" : "is"} missing a valid email address
          </p>
        </div>
      )}

      {/* Member list */}
      <div className="space-y-2 max-h-[45vh] overflow-y-auto">
        {memberMappings.map((mapping, index) => {
          const needsEmail = mapping.action === "invite";
          const hasInvalidEmail = needsEmail && showValidation && (!mapping.inviteEmail || !isValidEmail(mapping.inviteEmail));
          const isGhost = mapping.action === "ghost";

          return (
            <div
              key={mapping.importedName}
              className={`p-3 rounded-lg border space-y-2.5 ${
                hasInvalidEmail
                  ? "bg-amber-50/50 border-amber-200"
                  : isGhost
                    ? "bg-gray-50/50 border-gray-200"
                    : "bg-white border-[#E4E7EB]"
              }`}
            >
              {/* Member name + card count */}
              <div className="flex items-center gap-2.5">
                <div className="h-7 w-7 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
                  <span className="text-xs font-medium text-gray-500">
                    {mapping.importedName.charAt(0).toUpperCase()}
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <span className="text-sm text-gray-700 font-medium truncate block">
                    {mapping.importedName}
                  </span>
                  <span className="text-[11px] text-gray-400">
                    {mapping.cardCount} {mapping.cardCount === 1 ? "card" : "cards"}
                  </span>
                </div>
              </div>

              {/* Action selector */}
              <div className="flex gap-1">
                {hasExistingMembers && (
                  <button
                    type="button"
                    onClick={() => {
                      if (mapping.action !== "map") {
                        updateMemberMapping(index, {
                          action: "map",
                          inviteEmail: undefined,
                          ghostName: undefined,
                        });
                      }
                    }}
                    className={`flex-1 h-7 text-xs rounded-md font-medium transition-colors flex items-center justify-center gap-1 ${
                      mapping.action === "map"
                        ? "bg-gray-900 text-white"
                        : "bg-white text-gray-500 border border-[#E4E7EB] hover:bg-gray-50"
                    }`}
                  >
                    <Users className="h-3 w-3" />
                    Map
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (mapping.action !== "invite") {
                      updateMemberMapping(index, {
                        action: "invite",
                        targetUserId: undefined,
                        targetUserName: undefined,
                        ghostName: undefined,
                      });
                    }
                  }}
                  className={`flex-1 h-7 text-xs rounded-md font-medium transition-colors flex items-center justify-center gap-1 ${
                    mapping.action === "invite"
                      ? "bg-gray-900 text-white"
                      : "bg-white text-gray-500 border border-[#E4E7EB] hover:bg-gray-50"
                  }`}
                >
                  <Mail className="h-3 w-3" />
                  Invite
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (mapping.action !== "ghost") {
                      updateMemberMapping(index, {
                        action: "ghost",
                        targetUserId: undefined,
                        targetUserName: undefined,
                        inviteEmail: undefined,
                        ghostName: mapping.ghostName || mapping.importedName,
                      });
                    }
                  }}
                  className={`flex-1 h-7 text-xs rounded-md font-medium transition-colors flex items-center justify-center gap-1 ${
                    mapping.action === "ghost"
                      ? "bg-gray-900 text-white"
                      : "bg-white text-gray-500 border border-[#E4E7EB] hover:bg-gray-50"
                  }`}
                >
                  <UserX className="h-3 w-3" />
                  Ghost
                </button>
              </div>

              {/* Map: existing member dropdown */}
              {mapping.action === "map" && hasExistingMembers && (
                <Select
                  value={mapping.targetUserId || ""}
                  onValueChange={(v) => {
                    const member = existingMembers.find((m) => m.user_id === v);
                    updateMemberMapping(index, {
                      targetUserId: v,
                      targetUserName: member?.full_name || member?.email || undefined,
                    });
                  }}
                >
                  <SelectTrigger className="h-8 text-xs rounded-md border-[#E4E7EB] bg-white">
                    <SelectValue placeholder="Select team member..." />
                  </SelectTrigger>
                  <SelectContent>
                    {existingMembers.map((member) => (
                      <SelectItem key={member.user_id} value={member.user_id}>
                        <span className="truncate">{member.full_name || member.email}</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {/* Invite: email input + send button */}
              {needsEmail && (() => {
                const status = inviteStatus[mapping.importedName] || "idle";
                const emailValid = mapping.inviteEmail && isValidEmail(mapping.inviteEmail);
                const isSent = status === "sent";
                const isSending = status === "sending";

                return (
                  <div className="space-y-1.5">
                    <div className="flex gap-1.5">
                      <div className="relative flex-1">
                        <Mail className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-gray-400" />
                        <Input
                          type="email"
                          placeholder={`Enter ${mapping.importedName}'s email address`}
                          value={mapping.inviteEmail || ""}
                          onChange={(e) => {
                            updateMemberMapping(index, { inviteEmail: e.target.value });
                            // Reset status if email changes after sending
                            if (status === "sent" || status === "error") {
                              setInviteStatus((prev) => ({ ...prev, [mapping.importedName]: "idle" }));
                            }
                          }}
                          disabled={isSent}
                          className={`h-8 text-xs rounded-md pl-7 ${
                            hasInvalidEmail
                              ? "border-amber-300 focus:border-amber-400 focus:ring-amber-200"
                              : isSent
                                ? "border-green-200 bg-green-50/50"
                                : "border-[#E4E7EB]"
                          }`}
                        />
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        disabled={!emailValid || isSending || isSent}
                        onClick={() => sendInvite(mapping.importedName, mapping.inviteEmail!)}
                        className={`h-8 px-3 text-xs shrink-0 ${
                          isSent
                            ? "bg-green-600 hover:bg-green-600 text-white"
                            : "bg-gray-900 text-white hover:bg-gray-800"
                        }`}
                      >
                        {isSending && <Loader2 className="mr-1.5 h-3 w-3 animate-spin" />}
                        {isSent && <Check className="mr-1.5 h-3 w-3" />}
                        {!isSending && !isSent && <Send className="mr-1.5 h-3 w-3" />}
                        {isSent ? "Sent" : isSending ? "Sending..." : "Send invite"}
                      </Button>
                    </div>
                    {hasInvalidEmail && (
                      <div className="flex items-center gap-1">
                        <AlertCircle className="h-3 w-3 text-amber-500" />
                        <span className="text-[10px] text-amber-600">
                          {!mapping.inviteEmail ? "Email required to send invite" : "Enter a valid email address"}
                        </span>
                      </div>
                    )}
                    {isSent && (
                      <p className="text-[10px] text-green-600">
                        Invitation sent — they&apos;ll be added to the project when they accept
                      </p>
                    )}
                    {status === "error" && (
                      <p className="text-[10px] text-red-500">
                        Failed to send — you can try again or send after import
                      </p>
                    )}
                  </div>
                );
              })()}

              {/* Ghost: name input */}
              {isGhost && (
                <div>
                  <Input
                    type="text"
                    placeholder="Display name for this user"
                    value={mapping.ghostName || ""}
                    onChange={(e) => updateMemberMapping(index, { ghostName: e.target.value })}
                    className="h-8 text-xs rounded-md border-[#E4E7EB]"
                  />
                  <p className="text-[10px] text-gray-400 mt-1">
                    Their content will be visible but attributed to this inactive user
                  </p>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Summary bar */}
      <div className="flex items-center flex-wrap gap-x-3 gap-y-1 text-[11px] text-gray-500 pt-1">
        {mapCount > 0 && (
          <span>{mapCount} mapped</span>
        )}
        {mapCount > 0 && (inviteCount > 0 || ghostCount > 0) && (
          <span className="text-gray-300">|</span>
        )}
        {inviteCount > 0 && (
          <span>{inviteCount} invite{inviteCount !== 1 ? "s" : ""}</span>
        )}
        {inviteCount > 0 && ghostCount > 0 && (
          <span className="text-gray-300">|</span>
        )}
        {ghostCount > 0 && (
          <span>{ghostCount} ghost user{ghostCount !== 1 ? "s" : ""}</span>
        )}
      </div>
    </div>
  );
}

// Check if member mappings have invites missing emails
export function getMemberMappingErrors(mappings: MemberMappingEntry[]): string[] {
  const errors: string[] = [];
  const invitesWithoutEmail = mappings.filter(
    (m) => m.action === "invite" && (!m.inviteEmail || !isValidEmail(m.inviteEmail))
  );
  if (invitesWithoutEmail.length > 0) {
    const names = invitesWithoutEmail.map((m) => m.importedName);
    if (names.length === 1) {
      errors.push(`"${names[0]}" is set to invite but has no valid email`);
    } else {
      errors.push(`${names.length} members are set to invite but missing valid emails`);
    }
  }
  return errors;
}

// Helper to build initial member mappings with auto-matching
// Unmatched members default to "invite" if project has no members, or "ghost" otherwise
export function buildMemberMappings(
  parsed: ParsedBoard,
  existingMembers: TeamMemberInfo[]
): MemberMappingEntry[] {
  return parsed.members.map((memberName) => {
    const cardCount = parsed.cards.filter((c) => c.members.includes(memberName)).length;
    const nameLower = memberName.toLowerCase();
    const match = existingMembers.find(
      (m) =>
        m.full_name?.toLowerCase() === nameLower ||
        m.email?.toLowerCase() === nameLower
    );
    if (match) {
      return {
        importedName: memberName,
        cardCount,
        action: "map" as const,
        targetUserId: match.user_id,
        targetUserName: match.full_name || match.email,
      };
    }
    // Default to invite — pre-fill email if name looks like one
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(memberName);
    return {
      importedName: memberName,
      cardCount,
      action: "invite" as const,
      inviteEmail: isEmail ? memberName : undefined,
    };
  });
}
