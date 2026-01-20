import { NotificationPreferences } from "@/lib/types/notification-preferences.types";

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
    'deadline_reminder': 'notif_deadline_reminders',
    'payment_sent': 'notif_payment_confirmations',
    'payment_confirmation': 'notif_payment_confirmations',
    'meeting_invitation': 'notif_meeting_invitations',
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
  if (!preferences) return true;
  if (!preferences.audio_enabled) return false;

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

export function shouldPlayInboxSound(
  inboxItemType: 'dm' | 'mention' | 'thread_reply' | 'starred_channel' | 'message',
  preferences: NotificationPreferences | null
): boolean {
  if (!preferences) return true; 
  if (!preferences.audio_enabled) return false;

  const pref = preferences.chat_audio_preference;

  if (pref === 'none') return false;

  if (pref === 'all') return true;

  if (pref === 'mentions_replies') {
    return ['dm', 'mention', 'thread_reply'].includes(inboxItemType);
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
  preferences: NotificationPreferences | null
): boolean {
  if (!preferences) return true;
  if (!preferences.audio_enabled) return false;

  if (messageContext.isOwnMessage) return false;

  const pref = preferences.chat_audio_preference;

  if (pref === 'none') return false;

  if (pref === 'all') return true;

  if (pref === 'mentions_replies') {
    return !!(messageContext.isDirectMessage || messageContext.isMentioned || messageContext.isReply);
  }

  return false;
}

export function playChatSound(preferences: NotificationPreferences | null) {
  try {
    if (preferences && preferences.audio_enabled === false) {
      console.log('🔇 Sound disabled by user preferences');
      return;
    }

    let volume = preferences ? getAudioVolume(preferences) : 0.5;
    if (typeof volume !== 'number' || !isFinite(volume)) {
      volume = 0.5;
    }
    console.log('🔊 Playing notification sound at volume:', volume);

    const audio = new Audio('/chatsound.mp3');
    audio.volume = volume;

    audio.addEventListener('canplaythrough', () => {
      console.log('🔊 Audio loaded and ready to play');
    });

    audio.addEventListener('playing', () => {
      console.log('🔊 Audio is now playing');
    });

    audio.addEventListener('error', (e) => {
      console.error('🔊 Audio error event:', e);
    });

    const playPromise = audio.play();
    
    if (playPromise !== undefined) {
      playPromise
        .then(() => {
          console.log('🔊 Audio playback started successfully');
        })
        .catch((error) => {
          console.error('🔊 Error playing chat sound:', error.message);
          playFallbackTone(volume);
        });
    }
  } catch (error) {
    console.error('🔊 Error in playChatSound:', error);
  }
}

function playFallbackTone(volume: number = 0.3) {
  try {
    console.log('🔊 Playing fallback tone...');
    const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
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
    console.log('🔊 Fallback tone played');
  } catch (fallbackError) {
    console.error('🔊 Fallback sound also failed:', fallbackError);
  }
}
