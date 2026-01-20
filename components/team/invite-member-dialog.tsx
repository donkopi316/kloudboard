"use client";

import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Checkbox } from "@/components/ui/checkbox";
import { UserPlus, Loader2, Save, Users, UserCheck, User } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { PermissionEditor } from "@/components/permissions";
import { createClient } from "@/lib/supabase/client";
import {
  PermissionKey,
  Permissions,
  getDefaultPermissions,
  fromDbPermissions,
  toDbPermissions,
} from "@/lib/permissions";
import { IS_BETA } from "@/lib/pricing";

interface TemplateData {
  role: string;
  role_tier: 'admin' | 'freelancer' | 'guest';
  permissions: any;
}

interface InviteMemberDialogProps {
  projectId: string;
  onInviteSent: () => void;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function InviteMemberDialog({ 
  projectId, 
  onInviteSent, 
  open: controlledOpen, 
  onOpenChange 
}: InviteMemberDialogProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;
  
  const [email, setEmail] = useState("");
  const [templates, setTemplates] = useState<TemplateData[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [saveAsTemplate, setSaveAsTemplate] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const [userType, setUserType] = useState<'admin' | 'freelancer' | 'guest'>('freelancer');
  const [permissions, setPermissions] = useState<Partial<Permissions>>(() => 
    getDefaultPermissions('freelancer')
  );
  const { toast } = useToast();
  const supabase = createClient();

  const getAuthHeaders = useCallback(async () => {
    try {
      const { data: { session }, error } = await supabase.auth.getSession();
      let currentSession = session;

      if (
        currentSession?.expires_at &&
        currentSession.expires_at <= Math.floor(Date.now() / 1000) + 60
      ) {
        const { data, error: refreshError } = await supabase.auth.refreshSession();
        if (refreshError) {
          console.error("Error refreshing session:", refreshError);
        } else {
          currentSession = data.session ?? currentSession;
        }
      }

      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (currentSession?.access_token) {
        headers.Authorization = `Bearer ${currentSession.access_token}`;
      } else if (error) {
        console.error("Error getting session:", error);
      }
      return headers;
    } catch (error) {
      console.error("Error in getAuthHeaders:", error);
      return { "Content-Type": "application/json" };
    }
  }, [supabase]);

  const loadTemplates = useCallback(async () => {
    setLoadingTemplates(true);
    try {
      const response = await fetch(`/api/projects/${projectId}/permissions`, {
        headers: await getAuthHeaders(),
      });
      if (!response.ok) return;
      
      const data = await response.json();
      const templateData = (data.roles || [])
        .filter((r: any) => r.role !== "Owner" && r.permissions?.is_template === true)
        .map((r: any) => ({
          role: r.role,
          role_tier: r.permissions?.role_tier || 'freelancer',
          permissions: r.permissions,
        }));
      setTemplates(templateData);
    } catch (error) {
      console.error("Error loading templates:", error);
    } finally {
      setLoadingTemplates(false);
    }
  }, [projectId, getAuthHeaders]);

  useEffect(() => {
    if (open && projectId) {
      loadTemplates();
    }
  }, [open, projectId, loadTemplates]);

  useEffect(() => {
    setPermissions(getDefaultPermissions(userType));
  }, [userType]);

  const applyTemplate = useCallback((templateRole: string) => {
    setSelectedTemplate(templateRole);
    const template = templates.find(t => t.role === templateRole);
    if (template) {
      setUserType(template.role_tier);
      const newPerms = fromDbPermissions(template.permissions);
      setPermissions(newPerms);
    }
  }, [templates]);

  const handlePermissionChange = useCallback((key: PermissionKey, value: boolean) => {
    setPermissions(prev => ({ ...prev, [key]: value }));
  }, []);

  const handleBulkPermissionChange = useCallback((updates: Partial<Permissions>) => {
    setPermissions(prev => ({ ...prev, ...updates }));
  }, []);

  const handleSaveAsTemplate = useCallback(async () => {
    if (!templateName.trim()) {
      toast({
        title: "Error",
        description: "Please enter a template name",
        variant: "destructive",
      });
      return;
    }

    setSavingTemplate(true);
    try {
      const dbPermissions = toDbPermissions(permissions, userType);
      const response = await fetch(`/api/projects/${projectId}/permissions`, {
        method: "POST",
        headers: await getAuthHeaders(),
        body: JSON.stringify({
          role: templateName,
          role_tier: userType,
          permissions: dbPermissions,
        }),
      });

      if (response.ok) {
        toast({
          title: "Template saved!",
          description: `"${templateName}" has been saved.`,
        });
        setSaveAsTemplate(false);
        setTemplateName("");
        loadTemplates();
      } else {
        const data = await response.json();
        toast({
          title: "Error",
          description: data?.error || data?.message || "Failed to save template",
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "An error occurred",
        variant: "destructive",
      });
    } finally {
      setSavingTemplate(false);
    }
  }, [templateName, permissions, userType, projectId, toast, loadTemplates]);

  const handleInvite = useCallback(async () => {
    if (!email) {
      toast({
        title: "Error",
        description: "Please enter an email address",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);
    try {
      const dbPermissions = toDbPermissions(permissions, userType);
      const rawBase =
        process.env.NEXT_PUBLIC_BACKEND_URL ||
        process.env.NEXT_PUBLIC_BASE_URL ||
        "http://localhost:5000";
      const base = rawBase.replace(/\/$/, "").replace(/\/api$/, "");
      const url = `${base}/api/projects/${projectId}/team/invite`;

      const response = await fetch(url, {
        method: "POST",
        headers: await getAuthHeaders(),
        body: JSON.stringify({ 
          email, 
          user_type: userType,
          permissions: dbPermissions,
        }),
      });

      const data = await response.json();

      if (response.ok) {
        const inviteLink = `${window.location.origin}/invite/${data.invitation.token}`;
        
        try {
          await navigator.clipboard.writeText(inviteLink);
          toast({
            title: "Invitation created!",
            description: `Invitation link copied to clipboard. Share it with ${email}`,
            duration: 5000,
          });
        } catch (clipboardError) {
          toast({
            title: "Invitation created!",
            description: `Invitation link: ${inviteLink}`,
            duration: 10000,
          });
        }
        
        setEmail("");
        setUserType('freelancer');
        setPermissions(getDefaultPermissions('freelancer'));
        setSelectedTemplate("");
        setSaveAsTemplate(false);
        setTemplateName("");
        setOpen(false);
        onInviteSent();
      } else {
        toast({
          title: "Error",
          description: data?.error || data?.message || "Failed to send invitation",
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "An error occurred",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, [email, permissions, userType, projectId, toast, setOpen, onInviteSent]);

  const isGuest = userType === 'guest';

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {!isControlled && (
        <DialogTrigger asChild>
          <Button className="rounded-full bg-[#2463EB] text-white hover:bg-[#3B82F6] active:bg-[#1D4ED8] shadow-sm hover:shadow-md transition-all font-semibold px-5">
            <UserPlus className="mr-2 h-4 w-4" />
            Invite Member
          </Button>
        </DialogTrigger>
      )}
      <DialogContent className="sm:max-w-[900px] max-h-[85vh] overflow-y-auto overscroll-y-contain bg-[hsl(210deg_20%_98.04%)] p-[25px] [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-gray-300 [&::-webkit-scrollbar-thumb]:rounded-full">
        <DialogHeader>
          <DialogTitle>Invite Team Member</DialogTitle>
          <DialogDescription>
            Send an invitation to add a new member to your project team.
          </DialogDescription>
        </DialogHeader>
        
        <div className="space-y-6 py-4">
          <div className="space-y-2">
            <Label htmlFor="email">Email Address</Label>
            <Input
              id="email"
              type="email"
              placeholder="member@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={loading}
            />
          </div>

          <div className="space-y-2">
            <Label>Apply Template (optional)</Label>
            <Select 
              value={selectedTemplate} 
              onValueChange={applyTemplate} 
              disabled={loading || loadingTemplates}
            >
              <SelectTrigger>
                <SelectValue placeholder={loadingTemplates ? "Loading..." : "Choose a template..."} />
              </SelectTrigger>
              <SelectContent>
                {templates.map((t) => (
                  <SelectItem key={t.role} value={t.role}>
                    {t.role}
                  </SelectItem>
                ))}
                {templates.length === 0 && !loadingTemplates && (
                  <div className="px-2 py-1.5 text-sm text-muted-foreground">
                    No templates yet
                  </div>
                )}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Templates pre-fill permissions. You can still customize below.
            </p>
          </div>

          <Separator />

          <div className="space-y-3">
            <Label>User Type</Label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setUserType('admin')}
                disabled={loading}
                className={`flex flex-col items-center gap-2 p-4 rounded-lg border transition-all ${
                  userType === 'admin'
                    ? 'border-blue-500 bg-blue-50'
                    : 'border-gray-200 hover:border-gray-300 bg-white'
                }`}
              >
                <Users className="h-5 w-5" />
                <span className="font-medium">Team Member</span>
                <span className="text-xs text-muted-foreground">
                  {IS_BETA ? 'Free (Beta)' : '$19/mo'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setUserType('freelancer')}
                disabled={loading}
                className={`flex flex-col items-center gap-2 p-4 rounded-lg border transition-all ${
                  userType === 'freelancer'
                    ? 'border-blue-500 bg-blue-50'
                    : 'border-gray-200 hover:border-gray-300 bg-white'
                }`}
              >
                <UserCheck className="h-5 w-5" />
                <span className="font-medium">Freelancer</span>
                <span className="text-xs text-muted-foreground">
                  {IS_BETA ? 'Free (Beta)' : '$5/mo'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setUserType('guest')}
                disabled={loading}
                className={`flex flex-col items-center gap-2 p-4 rounded-lg border transition-all ${
                  userType === 'guest'
                    ? 'border-blue-500 bg-blue-50'
                    : 'border-gray-200 hover:border-gray-300 bg-white'
                }`}
              >
                <User className="h-5 w-5" />
                <span className="font-medium">Guest</span>
                <span className="text-xs text-muted-foreground">Free</span>
              </button>
            </div>
          </div>

          <Separator />

          {isGuest ? (
            <div className="text-center py-8 text-muted-foreground">
              <User className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p className="font-medium">Guest permissions are fixed</p>
              <p className="text-sm mt-1">
                Guests can only view content and send messages in invited channels.
              </p>
            </div>
          ) : (
            <PermissionEditor
              permissions={permissions}
              tier={userType}
              onChange={handlePermissionChange}
              onBulkChange={handleBulkPermissionChange}
              disabled={loading}
            />
          )}

          {!isGuest && (
            <>
              <Separator />
              <div className="space-y-2">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="saveTemplate"
                    checked={saveAsTemplate}
                    onCheckedChange={(checked) => setSaveAsTemplate(checked === true)}
                    disabled={loading || savingTemplate}
                  />
                  <label htmlFor="saveTemplate" className="text-sm font-medium cursor-pointer">
                    Save as template for future invites
                  </label>
                </div>
                {saveAsTemplate && (
                  <div className="flex gap-2">
                    <Input
                      placeholder="Template name (e.g., Editor)"
                      value={templateName}
                      onChange={(e) => setTemplateName(e.target.value)}
                      disabled={loading || savingTemplate}
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleSaveAsTemplate}
                      disabled={loading || savingTemplate || !templateName.trim()}
                    >
                      {savingTemplate ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    </Button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={loading}>
            Cancel
          </Button>
          <Button className="bg-blue-600 hover:bg-blue-700 text-white" onClick={handleInvite} disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Sending...
              </>
            ) : (
              "Send Invitation"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
