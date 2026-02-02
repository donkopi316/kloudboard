"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Bell } from "lucide-react";
import { apiFetch } from "@/lib/api-client";

export function TestNotificationButton() {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  const sendTestNotification = async () => {
    setLoading(true);
    setMessage("");

    try {
      const response = await apiFetch('/api/test-notification', {
        method: 'POST',
      });

      const data = await response.json();

      if (response.ok) {
        setMessage("✅ Test notification sent! Sound should play in a few seconds.");
      } else {
        setMessage(`❌ Error: ${data.error}`);
      }
    } catch (error) {
      setMessage("❌ Failed to send test notification");
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed bottom-4 right-4 z-50 bg-white rounded-lg shadow-lg border p-4 max-w-sm">
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Bell className="h-5 w-5 text-blue-600" />
          <h3 className="font-semibold text-sm">Test Notification Sound</h3>
        </div>

        <Button
          onClick={sendTestNotification}
          disabled={loading}
          className="w-full"
          size="sm"
        >
          {loading ? "Sending..." : "Send Test Notification"}
        </Button>

        {message && (
          <p className="text-xs text-gray-600">{message}</p>
        )}

        <p className="text-xs text-gray-500">
          Click to create a test notification. The sound will play when it arrives.
        </p>
      </div>
    </div>
  );
}
