import { NotificationPreferences } from "@/lib/types/notification-preferences.types";

export function shouldShowNotification(
  notificationType: string,
  preferences: NotificationPreferences | null,
): boolean {
  if (!preferences) return true;

  const typeMap: Record<string, keyof NotificationPreferences> = {
    chat_mention: "notif_chat_mentions",
    comment_mention: "notif_chat_mentions",
    payment_request: "notif_payment_requests",
    task_assigned: "notif_task_assignments",
    task_completed: "notif_task_assignments",
    added_to_card: "notif_added_to_card",
    card_added: "notif_added_to_card",
    deadline_reminder: "notif_deadline_reminders",
    payment_sent: "notif_payment_confirmations",
    payment_confirmation: "notif_payment_confirmations",
    meeting_invitation: "notif_meeting_invitations",
    meeting_added: "notif_meeting_added",
    project_update: "notif_project_updates",
    project_invitation: "notif_project_updates",
    system_announcement: "notif_system_messages",
    system_message: "notif_system_messages",
    image_review: "notif_chat_mentions",
    file_review: "notif_chat_mentions",
    review_reply: "notif_chat_mentions",
  };

  const prefKey = typeMap[notificationType];
  if (!prefKey) return true;

  return preferences[prefKey] as boolean;
}

export function shouldPlayAudio(
  notificationType: string,
  preferences: NotificationPreferences | null,
): boolean {
  if (!preferences) return true;
  if (!preferences.audio_enabled) return false;

  if (!shouldShowNotification(notificationType, preferences)) return false;

  return true;
}

export function getAudioVolume(
  preferences: NotificationPreferences | null,
): number {
  if (!preferences) return 0.5;
  const volume = preferences.audio_volume;
  if (typeof volume !== "number" || !isFinite(volume)) return 0.5;
  return Math.max(0, Math.min(1, volume));
}

export function shouldSendEmail(
  priority: "high" | "medium" | "low",
  preferences: NotificationPreferences | null,
): boolean {
  if (!preferences) return false;

  switch (priority) {
    case "high":
      return preferences.email_high_priority;
    case "medium":
      return preferences.email_medium_priority;
    case "low":
      return preferences.email_low_priority;
    default:
      return false;
  }
}

export function getNotificationPriority(
  notificationType: string,
): "high" | "medium" | "low" {
  const highPriority = [
    "payment_request",
    "deadline_reminder",
    "chat_mention",
    "comment_mention",
  ];

  const lowPriority = ["system_announcement", "system_message"];

  if (highPriority.includes(notificationType)) return "high";
  if (lowPriority.includes(notificationType)) return "low";
  return "medium";
}

export function getNotificationCategory(
  notificationType: string,
): "chat" | "payment" | "task" | "deadline" | "meeting" | "system" {
  if (
    notificationType.includes("chat") ||
    notificationType.includes("mention")
  ) {
    return "chat";
  }
  if (notificationType.includes("payment")) {
    return "payment";
  }
  if (notificationType.includes("task") || notificationType.includes("card")) {
    return "task";
  }
  if (notificationType.includes("deadline")) {
    return "deadline";
  }
  if (notificationType.includes("meeting")) {
    return "meeting";
  }
  return "system";
}

export function shouldPlayInboxSound(
  inboxItemType:
    | "dm"
    | "mention"
    | "thread_reply"
    | "starred_channel"
    | "message",
  preferences: NotificationPreferences | null,
): boolean {
  if (!preferences) return true;
  if (!preferences.audio_enabled) return false;

  const pref = preferences.chat_audio_preference;

  if (pref === "none") return false;

  if (pref === "all") return true;

  if (pref === "mentions_replies") {
    return ["dm", "mention", "thread_reply"].includes(inboxItemType);
  }

  return false;
}

export function shouldPlayChatAudio(
  messageContext: {
    isDirectMessage?: boolean;
    isMentioned?: boolean;
    isReply?: boolean;
    isStarredChannel?: boolean;
    isOwnMessage?: boolean;
  },
  preferences: NotificationPreferences | null,
): boolean {
  if (!preferences) return true;
  if (!preferences.audio_enabled) return false;

  if (messageContext.isOwnMessage) return false;

  const pref = preferences.chat_audio_preference;

  if (pref === "none") return false;

  if (pref === "all") return true;

  if (pref === "mentions_replies") {
    return !!(
      messageContext.isDirectMessage ||
      messageContext.isMentioned ||
      messageContext.isReply
    );
  }

  return false;
}

// Singleton audio element that's preloaded and ready
let audioElement: HTMLAudioElement | null = null;
let audioContext: AudioContext | null = null;
let audioUnlocked = false;
let audioContextUnlocked = false;

// Initialize audio on first user interaction (must be called during user gesture)
function unlockAudio() {
  if (audioUnlocked && audioContextUnlocked) return;
  
  // Create and preload audio element
  if (!audioElement) {
    audioElement = new Audio("/chatsound.mp3");
    audioElement.preload = "auto";
    audioElement.volume = 0.5;
  }
  
  // Unlock audio element by playing and pausing (must be during user gesture)
  if (!audioUnlocked) {
    const unlockPromise = audioElement.play();
    if (unlockPromise !== undefined) {
      unlockPromise
        .then(() => {
          audioElement?.pause();
          audioElement!.currentTime = 0;
          audioUnlocked = true;
          console.log("🔊 Audio element unlocked successfully");
        })
        .catch((err) => {
          console.warn("🔊 Failed to unlock audio element:", err);
        });
    }
  }
  
  // Initialize and unlock audio context (must be during user gesture)
  if (!audioContext) {
    try {
      audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
      if (audioContext.state === 'suspended') {
        audioContext.resume().then(() => {
          audioContextUnlocked = true;
          console.log("🔊 Audio context unlocked");
        }).catch((err) => {
          console.warn("🔊 Failed to resume audio context:", err);
        });
      } else {
        audioContextUnlocked = true;
        console.log("🔊 Audio context ready");
      }
    } catch (err) {
      console.warn("🔊 Failed to create audio context:", err);
    }
  } else if (!audioContextUnlocked && audioContext.state === 'suspended') {
    audioContext.resume().then(() => {
      audioContextUnlocked = true;
      console.log("🔊 Audio context resumed");
    }).catch((err) => {
      console.warn("🔊 Failed to resume audio context:", err);
    });
  }
}

// Set up global event listeners to unlock audio on user interaction
if (typeof window !== 'undefined') {
  const unlockEvents = ['click', 'touchstart', 'keydown', 'mousedown'];
  
  const unlockHandler = (event: Event) => {
    // Only unlock during actual user interaction
    unlockAudio();
  };
  
  // Attach listeners to document and window
  const attachListeners = () => {
    unlockEvents.forEach(event => {
      document.addEventListener(event, unlockHandler, { once: false, passive: true });
      window.addEventListener(event, unlockHandler, { once: false, passive: true });
    });
  };
  
  // Attach listeners when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', attachListeners);
  } else {
    attachListeners();
  }
  
  console.log("🔊 Audio unlock listeners attached - waiting for user interaction");
}

export function playChatSound(preferences: NotificationPreferences | null) {
  try {
    // Check if audio is explicitly disabled
    if (preferences && preferences.audio_enabled === false) {
      console.log("🔇 Sound disabled by user preferences");
      return;
    }

    let volume = preferences ? getAudioVolume(preferences) : 0.5;
    if (typeof volume !== "number" || !isFinite(volume)) {
      volume = 0.5;
    }

    console.log("🔊 Attempting to play chat sound at volume:", volume);

    // Try to use preloaded and unlocked audio element first
    if (audioElement && audioUnlocked) {
      audioElement.volume = volume;
      audioElement.currentTime = 0; // Reset to start
      
      const playPromise = audioElement.play();
      if (playPromise !== undefined) {
        playPromise
          .then(() => {
            console.log("🔊 Audio playback started successfully");
          })
          .catch((error) => {
            console.error("🔊 Error playing preloaded audio:", error.message);
            // Fallback to generated tone only if audio context is unlocked
            if (audioContextUnlocked) {
              playFallbackTone(volume);
            } else {
              console.warn("🔊 Audio not unlocked yet, sound will play after user interaction");
            }
          });
        return; // Exit early if using preloaded audio
      }
    }

    // If audio is not unlocked, try creating a new audio element
    // This might work if the user has interacted with the page
    if (!audioUnlocked) {
      console.warn("🔊 Audio not unlocked yet, attempting direct play");
      const audio = new Audio("/chatsound.mp3");
      audio.volume = volume;

      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise
          .then(() => {
            console.log("🔊 Audio playback started successfully");
            // Update singleton if successful
            audioElement = audio;
            audioUnlocked = true;
          })
          .catch((error) => {
            console.error("🔊 Error playing chat sound:", error.message);
            // Only use fallback if audio context is unlocked
            if (audioContextUnlocked) {
              playFallbackTone(volume);
            } else {
              console.warn("🔊 Audio not unlocked yet, sound will play after user interaction");
            }
          });
        return;
      }
    }

    // Last resort: try fallback tone if audio context is unlocked
    if (audioContextUnlocked) {
      playFallbackTone(volume);
    } else {
      console.warn("🔊 Audio not unlocked yet, sound will play after user interaction");
    }
  } catch (error) {
    console.error("🔊 Error in playChatSound:", error);
    // Last resort fallback only if audio context is unlocked
    if (audioContextUnlocked) {
      try {
        const volume = preferences ? getAudioVolume(preferences) : 0.5;
        playFallbackTone(volume);
      } catch (fallbackError) {
        console.error("🔊 All sound playback methods failed:", fallbackError);
      }
    }
  }
}

function playFallbackTone(volume: number = 0.3) {
  try {
    // Only play if audio context is unlocked
    if (!audioContextUnlocked || !audioContext) {
      console.warn("🔊 Cannot play fallback tone: audio context not unlocked");
      return;
    }
    
    console.log("🔊 Playing fallback tone at volume:", volume);
    
    // Ensure volume is in valid range
    const safeVolume = Math.max(0, Math.min(1, volume));
    
    const ctx = audioContext;
    
    // Resume audio context if suspended
    if (ctx.state === 'suspended') {
      ctx.resume().then(() => {
        console.log("🔊 Audio context resumed");
        audioContextUnlocked = true;
        // Retry playing after resume
        playFallbackTone(volume);
      }).catch(err => {
        console.error("🔊 Failed to resume audio context:", err);
      });
      return; // Will retry after resume
    }
    
    const oscillator = ctx.createOscillator();
    const gainNode = ctx.createGain();

    oscillator.connect(gainNode);
    gainNode.connect(ctx.destination);

    oscillator.frequency.value = 800;
    oscillator.type = "sine";

    gainNode.gain.setValueAtTime(0, ctx.currentTime);
    gainNode.gain.linearRampToValueAtTime(
      safeVolume,
      ctx.currentTime + 0.01,
    );
    gainNode.gain.exponentialRampToValueAtTime(
      0.01,
      ctx.currentTime + 0.3,
    );

    oscillator.start(ctx.currentTime);
    oscillator.stop(ctx.currentTime + 0.3);
    
    console.log("🔊 Fallback tone started");
  } catch (fallbackError) {
    console.error("🔊 Fallback sound also failed:", fallbackError);
  }
}
