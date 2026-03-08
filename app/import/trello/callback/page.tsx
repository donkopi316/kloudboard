"use client";

import { useEffect, useState } from "react";

export default function TrelloCallbackPage() {
  const [status, setStatus] = useState<"sending" | "done" | "error">("sending");

  useEffect(() => {
    // Trello returns the token in the URL fragment: #token=...
    const hash = window.location.hash;
    const tokenMatch = hash.match(/token=([^&]+)/);
    const token = tokenMatch?.[1];

    if (token && window.opener) {
      window.opener.postMessage(
        { type: "trello-import-token", token },
        window.location.origin
      );
      setStatus("done");
      window.close();
    } else if (!token) {
      setStatus("error");
    } else {
      // No opener — user navigated here directly
      setStatus("error");
    }
  }, []);

  return (
    <div className="flex items-center justify-center min-h-screen bg-gray-50">
      <div className="text-center p-8">
        {status === "sending" && (
          <p className="text-sm text-gray-500">Connecting to Trello...</p>
        )}
        {status === "done" && (
          <p className="text-sm text-gray-500">
            Connected! This window will close automatically.
          </p>
        )}
        {status === "error" && (
          <div className="space-y-2">
            <p className="text-sm text-red-600">
              Could not complete Trello authorization.
            </p>
            <p className="text-xs text-gray-400">
              Please close this window and try again.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
