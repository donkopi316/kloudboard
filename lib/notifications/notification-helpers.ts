import { NotificationPreferences } from "@/lib/types/notification-preferences.types";

let sharedAudioContext: AudioContext | null = null;

/** Coerce preference value to boolean; handles string "false" from API/DB. */
export function toBool(v: unknown): boolean {
  if (v === true || v === "true") return true;
  if (v === false || v === "false" || v == null || v === "") return false;
  return Boolean(v);
}

/**
 * Unlock audio for playback. Call this from a user gesture (e.g. click) before
 * playing sounds so the browser allows playback. Safe to call multiple times.
 */
export function unlockAudioForPlayback(): void {
  if (typeof window === "undefined") return;
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    if (!sharedAudioContext) sharedAudioContext = new Ctx();
    if (sharedAudioContext.state === "suspended") {
      sharedAudioContext.resume();
    }
  } catch {
    // Ignore
  }
}

export function shouldShowNotification(
  notificationType: string,
  preferences: NotificationPreferences | null
): boolean {
  if (!preferences) return true;

  const typeMap: Record<string, keyof NotificationPreferences> = {
    'chat_mention': 'notif_chat_mentions',
    'comment_mention': 'notif_chat_mentions',
    'payment_request': 'notif_payment_requests',
    'task_assigned': 'notif_task_assignments',
    'added_to_card': 'notif_added_to_card',
    'card_added': 'notif_added_to_card',
    'deadline_reminder': 'notif_deadline_reminders',
    'payment_sent': 'notif_payment_confirmations',
    'payment_confirmation': 'notif_payment_confirmations',
    'meeting_invitation': 'notif_meeting_invitations',
    'meeting_added': 'notif_meeting_invitations',
    'project_update': 'notif_project_updates',
    'system_announcement': 'notif_system_messages',
    'system_message': 'notif_system_messages',
  };

  const prefKey = typeMap[notificationType];
  if (!prefKey) return true;

  return preferences[prefKey] as boolean;
}

export function shouldPlayAudio(
  notificationType: string,
  preferences: NotificationPreferences | null
): boolean {
  if (!preferences) return false;
  if (!toBool(preferences.audio_enabled)) return false;

  if (!shouldShowNotification(notificationType, preferences)) return false;

  return true;
}

export function getAudioVolume(preferences: NotificationPreferences | null): number {
  if (!preferences) return 0.5;
  const volume = preferences.audio_volume;
  if (typeof volume !== 'number' || !isFinite(volume)) return 0.5;
  return Math.max(0, Math.min(1, volume));
}

export function shouldSendEmail(
  priority: 'high' | 'medium' | 'low',
  preferences: NotificationPreferences | null
): boolean {
  if (!preferences) return false;

  switch (priority) {
    case 'high':
      return preferences.email_high_priority;
    case 'medium':
      return preferences.email_medium_priority;
    case 'low':
      return preferences.email_low_priority;
    default:
      return false;
  }
}

export function getNotificationPriority(
  notificationType: string
): 'high' | 'medium' | 'low' {
  const highPriority = [
    'payment_request',
    'deadline_reminder',
    'chat_mention',
    'comment_mention',
  ];

  const lowPriority = [
    'system_announcement',
    'system_message',
  ];

  if (highPriority.includes(notificationType)) return 'high';
  if (lowPriority.includes(notificationType)) return 'low';
  return 'medium';
}

export function getNotificationCategory(
  notificationType: string
): 'chat' | 'payment' | 'task' | 'deadline' | 'meeting' | 'system' {
  if (notificationType.includes('chat') || notificationType.includes('mention')) {
    return 'chat';
  }
  if (notificationType.includes('payment')) {
    return 'payment';
  }
  if (notificationType.includes('task') || notificationType.includes('card')) {
    return 'task';
  }
  if (notificationType.includes('deadline')) {
    return 'deadline';
  }
  if (notificationType.includes('meeting')) {
    return 'meeting';
  }
  return 'system';
}

/** True if at least one chat audio type is enabled; use as extra guard. */
export function hasAnyChatSoundEnabled(
  preferences: NotificationPreferences | null
): boolean {
  if (!preferences) return false;
  if (toBool(preferences.chat_audio_all_messages)) return true;
  return (
    toBool(preferences.chat_audio_replies) ||
    toBool(preferences.chat_audio_mentions) ||
    toBool(preferences.chat_audio_starred_channels) ||
    toBool(preferences.chat_audio_direct_messages)
  );
}

/**
 * Returns true if sound should play for this inbox item type, based on granular
 * chat audio preferences (chat_audio_all_messages, chat_audio_replies, etc.).
 */
export function shouldPlayInboxSound(
  inboxItemType: 'dm' | 'mention' | 'thread_reply' | 'starred_channel' | 'message',
  preferences: NotificationPreferences | null
): boolean {
  if (!preferences) return false;

  if (toBool(preferences.chat_audio_all_messages)) return true;

  switch (inboxItemType) {
    case 'dm':
      return toBool(preferences.chat_audio_direct_messages);
    case 'thread_reply':
      return toBool(preferences.chat_audio_replies);
    case 'mention':
      return toBool(preferences.chat_audio_mentions);
    case 'starred_channel':
      return toBool(preferences.chat_audio_starred_channels);
    case 'message':
    default:
      return false;
  }
}

/**
 * Returns true if sound should play for this chat message, based on granular
 * chat audio preferences.
 */
export function shouldPlayChatAudio(
  messageContext: {
    isDirectMessage?: boolean;
    isMentioned?: boolean;
    isReply?: boolean;
    isStarredChannel?: boolean;
    isOwnMessage?: boolean;
  },
  preferences: NotificationPreferences | null
): boolean {
  if (!preferences) return false;

  if (messageContext.isOwnMessage) return false;

  if (toBool(preferences.chat_audio_all_messages)) return true;

  if (messageContext.isDirectMessage && toBool(preferences.chat_audio_direct_messages))
    return true;
  if (messageContext.isReply && toBool(preferences.chat_audio_replies)) return true;
  if (messageContext.isMentioned && toBool(preferences.chat_audio_mentions)) return true;
  if (messageContext.isStarredChannel && toBool(preferences.chat_audio_starred_channels))
    return true;

  return false;
}

export function playChatSound(
  preferences: NotificationPreferences | null,
  options?: { forChat?: boolean }
) {
  try {
    if (!preferences) return;
    if (options?.forChat) {
      if (!hasAnyChatSoundEnabled(preferences)) return;
    } else if (!toBool(preferences.audio_enabled)) {
      return;
    }

    if (options?.forChat) {
      const allOff =
        !toBool(preferences.chat_audio_all_messages) &&
        !toBool(preferences.chat_audio_replies) &&
        !toBool(preferences.chat_audio_mentions) &&
        !toBool(preferences.chat_audio_starred_channels) &&
        !toBool(preferences.chat_audio_direct_messages);
      if (allOff) return;
    }

    console.log("[Sound] playChatSound called", { forChat: options?.forChat });
    unlockAudioForPlayback();

    let volume = getAudioVolume(preferences);
    if (typeof volume !== 'number' || !isFinite(volume)) {
      volume = 0.5;
    }

    const audio = new Audio('/chatsound.mp3');
    audio.volume = volume;

    const playPromise = audio.play();

    if (playPromise !== undefined) {
      playPromise
        .then(() => { })
        .catch((error) => {
          const msg = error?.message ?? String(error);
          const isUserGestureRequired = /didn't interact|user didn't interact|interact with the document/i.test(msg);
          if (!isUserGestureRequired) {
            console.error('🔊 Error playing chat sound:', msg);
          }
          console.log("[Sound] playChatSound: mp3 failed, playing fallback tone");
          playFallbackTone(volume);
        });
    }
  } catch (error) {
    console.error('🔊 Error in playChatSound:', error);
  }
}

function playFallbackTone(volume: number = 0.3) {
  console.log("[Sound] playFallbackTone: oscillator beep", { volume });
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const audioContext = sharedAudioContext ?? new Ctx();
    if (!sharedAudioContext) sharedAudioContext = audioContext;

    const playTone = () => {
      try {
        const oscillator = audioContext.createOscillator();
        const gainNode = audioContext.createGain();

        oscillator.connect(gainNode);
        gainNode.connect(audioContext.destination);

        oscillator.frequency.value = 800;
        oscillator.type = 'sine';

        gainNode.gain.setValueAtTime(0, audioContext.currentTime);
        gainNode.gain.linearRampToValueAtTime(volume, audioContext.currentTime + 0.01);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.3);

        oscillator.start(audioContext.currentTime);
        oscillator.stop(audioContext.currentTime + 0.3);
      } catch {
        // Ignore
      }
    };

    if (audioContext.state === 'suspended') {
      audioContext.resume().then(playTone).catch(() => { });
    } else {
      playTone();
    }
  } catch {
    // Ignore
  }
}
