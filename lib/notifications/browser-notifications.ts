/**
 * Browser (OS-level) notification helpers for chat.
 * Show native notifications when "Desktop Notifications" is enabled and the tab is in the background.
 */

export function isNotificationSupported(): boolean {
  if (typeof window === "undefined") return false;
  return "Notification" in window;
}

export function getNotificationPermission(): NotificationPermission {
  if (!isNotificationSupported()) return "denied";
  return Notification.permission;
}

export function isNotificationPermissionGranted(): boolean {
  return getNotificationPermission() === "granted";
}

/**
 * Request browser notification permission. Call from a user gesture (e.g. toggling the setting ON).
 * Returns the resulting permission state.
 */
export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (!isNotificationSupported()) return "denied";
  if (Notification.permission === "granted") return "granted";
  if (Notification.permission === "denied") return "denied";
  try {
    const permission = await Notification.requestPermission();
    return permission;
  } catch {
    return "denied";
  }
}

/**
 * True when the page is in the background (user won't see in-app toasts).
 * Use this to show native notifications only when the tab is hidden.
 */
export function isDocumentHidden(): boolean {
  if (typeof document === "undefined") return false;
  return document.visibilityState === "hidden";
}

/**
 * Show a native browser notification for chat, if supported and permitted.
 * Call this when chat_desktop_enabled is true and (optionally) document is hidden.
 */
export function showChatBrowserNotification(title: string, body: string): void {
  if (typeof window === "undefined") return;
  if (!isNotificationSupported() || !isNotificationPermissionGranted()) return;
  try {
    const n = new Notification(title, {
      body,
      icon: "/favicon.ico",
      tag: "kloud-chat",
      requireInteraction: false,
    });
    n.onclick = () => {
      window.focus();
      n.close();
    };
    // Auto-close after 6 seconds
    setTimeout(() => n.close(), 6000);
  } catch {
    // Ignore
  }
}
