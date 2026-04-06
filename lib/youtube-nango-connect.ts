import Nango from "@nangohq/frontend";

/**
 * Nango Connect UI uses iframe `id="connect-ui"` (@nangohq/frontend). In rare cases `ui.close()`
 * does not remove the overlay (race, SDK quirk). Force-remove any leftover node so the skeleton
 * cannot sit on top of the app for minutes after success.
 */
function forceDismissNangoConnectUi(ui: { close: () => void }): void {
  try {
    ui.close();
  } catch {
    /* ignore */
  }
  const leftover = document.getElementById("connect-ui");
  if (leftover?.parentNode) {
    try {
      leftover.parentNode.removeChild(leftover);
    } catch {
      /* ignore */
    }
  }
  document.body.style.overflow = "";
}

function scheduleExtraDismiss(ui: { close: () => void }): void {
  requestAnimationFrame(() => forceDismissNangoConnectUi(ui));
  setTimeout(() => forceDismissNangoConnectUi(ui), 200);
  setTimeout(() => forceDismissNangoConnectUi(ui), 1500);
}

/**
 * Open Nango Connect UI for YouTube (session from POST /api/social/youtube/nango/connect-session).
 *
 * Important: dismiss the modal **before** awaiting `onConnect`. If we awaited first, a slow or
 * hanging `/youtube/nango/complete` would keep dismissal from running and the user could get
 * stuck on Nango’s loading/skeleton screen after success.
 */
export function openYoutubeNangoConnect(
  sessionToken: string,
  handlers: {
    onConnect: (payload: { connectionId: string; providerConfigKey: string }) => void | Promise<void>;
    onError?: (message: string) => void;
  },
): void {
  const nango = new Nango({});
  const ui = nango.openConnectUI({
    sessionToken,
    onEvent: async (event) => {
      if (event.type === "connect") {
        const payload = {
          connectionId: event.payload.connectionId,
          providerConfigKey: event.payload.providerConfigKey,
        };
        forceDismissNangoConnectUi(ui);
        nango.clear();
        scheduleExtraDismiss(ui);
        try {
          await handlers.onConnect(payload);
        } catch {
          /* caller shows toast / handles */
        } finally {
          forceDismissNangoConnectUi(ui);
        }
      } else if (event.type === "error") {
        handlers.onError?.(event.payload.errorMessage);
        forceDismissNangoConnectUi(ui);
        nango.clear();
        scheduleExtraDismiss(ui);
      } else if (event.type === "close") {
        forceDismissNangoConnectUi(ui);
        nango.clear();
      }
    },
  });
  ui.open();
}
