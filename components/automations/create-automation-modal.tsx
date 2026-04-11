"use client";

import { useState } from "react";
import { Workflow } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface CreateAutomationModalProps {
  open: boolean;
  onClose: () => void;
}

const TRIGGER_OPTIONS = [
  { value: "video_uploaded", label: "Video uploaded" },
  { value: "deadline_approaching", label: "Deadline approaching" },
  { value: "new_team_member", label: "New team member" },
  { value: "comment_added", label: "Comment added" },
];

const ACTION_OPTIONS = [
  { value: "send_notification", label: "Send notification" },
  { value: "assign_reviewer", label: "Assign reviewer" },
  { value: "create_task", label: "Create task" },
  { value: "send_slack_message", label: "Send Slack message" },
];

export function CreateAutomationModal({ open, onClose }: CreateAutomationModalProps) {
  const [name, setName] = useState("");
  const [trigger, setTrigger] = useState("");
  const [action, setAction] = useState("");

  const handleClose = () => {
    setName("");
    setTrigger("");
    setAction("");
    onClose();
  };

  const handleCreate = () => {
    // Mock — no API call
    handleClose();
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="p-0 gap-0 max-w-md overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
        <DialogTitle className="sr-only">Create Automation</DialogTitle>
        <DialogDescription className="sr-only">
          Set up a new automation workflow
        </DialogDescription>

        {/* Header */}
        <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
          <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
            <Workflow className="h-4 w-4 text-gray-500" />
          </div>
          <div className="flex-1">
            <h2 className="text-lg font-semibold text-gray-900">Create Automation</h2>
            <p className="text-sm text-gray-500">Set up a trigger and action</p>
          </div>
        </div>

        {/* Content */}
        <div className="px-5 py-4 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="automation-name" className="text-xs text-gray-500 font-medium">
              Name
            </label>
            <Input
              id="automation-name"
              placeholder="e.g. Auto-assign reviewer"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-gray-500 font-medium">Trigger</label>
            <Select value={trigger} onValueChange={setTrigger}>
              <SelectTrigger>
                <SelectValue placeholder="Select a trigger" />
              </SelectTrigger>
              <SelectContent>
                {TRIGGER_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-gray-500 font-medium">Action</label>
            <Select value={action} onValueChange={setAction}>
              <SelectTrigger>
                <SelectValue placeholder="Select an action" />
              </SelectTrigger>
              <SelectContent>
                {ACTION_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={handleClose}>
            Cancel
          </Button>
          <Button
            size="sm"
            className="bg-gray-900 text-white hover:bg-gray-800"
            disabled={!name || !trigger || !action}
            onClick={handleCreate}
          >
            Create
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
