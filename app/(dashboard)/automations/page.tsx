"use client";

import { useState } from "react";
import {
  Plus,
  Upload,
  Clock,
  MessageSquare,
  UserPlus,
  Bell,
  Hash,
  Workflow,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageLayout, PageNavbar, PageContent } from "@/components/page-layout";
import { AutomationCard } from "@/components/automations/automation-card";
import { CreateAutomationModal } from "@/components/automations/create-automation-modal";

const MOCK_AUTOMATIONS = [
  {
    name: "Auto-assign Reviewer",
    description:
      "Automatically assigns a team member to review newly uploaded videos.",
    trigger: "Video uploaded",
    action: "Assign team member",
    status: "active" as const,
    lastRun: "2 hours ago",
    triggerIcon: <Upload />,
    actionIcon: <UserPlus />,
  },
  {
    name: "Deadline Reminder",
    description:
      "Sends a notification when a project deadline is approaching within 24 hours.",
    trigger: "Deadline in 24h",
    action: "Send notification",
    status: "active" as const,
    lastRun: "1 day ago",
    triggerIcon: <Clock />,
    actionIcon: <Bell />,
  },
  {
    name: "Slack Notification",
    description:
      "Posts a message to Slack whenever a new comment is added to a video.",
    trigger: "Comment added",
    action: "Send Slack message",
    status: "paused" as const,
    lastRun: "3 days ago",
    triggerIcon: <MessageSquare />,
    actionIcon: <Hash />,
  },
];

export default function AutomationsPage() {
  const [modalOpen, setModalOpen] = useState(false);
  const automations = MOCK_AUTOMATIONS;
  const isEmpty = automations.length === 0;

  return (
    <PageLayout>
      <PageNavbar
        title="Automations"
        actions={
          <Button
            size="sm"
            className="bg-gray-900 text-white hover:bg-gray-800"
            onClick={() => setModalOpen(true)}
          >
            <Plus className="h-4 w-4 mr-1.5" />
            Create Automation
          </Button>
        }
      />
      <PageContent>
        {isEmpty ? (
          <div className="flex-1 flex items-center justify-center py-24">
            <div className="text-center max-w-sm">
              <div className="h-16 w-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-5">
                <Workflow className="h-7 w-7 text-gray-400" />
              </div>
              <h2 className="text-lg font-semibold text-gray-900 mb-2">
                Create your first automation
              </h2>
              <p className="text-sm text-gray-500 mb-5">
                Automate repetitive tasks and create custom workflows to save
                time across your projects.
              </p>
              <Button
                size="sm"
                className="bg-gray-900 text-white hover:bg-gray-800"
                onClick={() => setModalOpen(true)}
              >
                <Plus className="h-4 w-4 mr-1.5" />
                Create Automation
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {automations.map((automation) => (
              <AutomationCard key={automation.name} {...automation} />
            ))}
          </div>
        )}
      </PageContent>

      <CreateAutomationModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
      />
    </PageLayout>
  );
}
