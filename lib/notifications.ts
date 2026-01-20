import { createClient } from '@/lib/supabase/server';
import { CreateNotificationParams, Notification } from '@/lib/types/notification.types';
import { sendNotificationEmail } from '@/lib/email';


export async function createNotification(params: CreateNotificationParams): Promise<Notification | null> {
  const supabase = await createClient();
  
  const { data, error } = await supabase
    .from('notifications')
    .insert({
      user_id: params.user_id,
      type: params.type,
      title: params.title,
      message: params.message,
      link: params.link,
      metadata: params.metadata || {},
      email_sent: false,
    })
    .select()
    .single();

  if (error) {
    return null;
  }

  if (params.send_email && data) {
    try {
      const { data: userData } = await supabase.auth.admin.getUserById(params.user_id);
      if (userData?.user?.email) {
        await sendNotificationEmail({
          to: userData.user.email,
          title: params.title,
          message: params.message,
          link: params.link,
        });

        await supabase
          .from('notifications')
          .update({ email_sent: true })
          .eq('id', data.id);
      }
    } catch {
    }
  }

  return data;
}


export async function getUserNotifications(userId: string, limit = 50): Promise<Notification[]> {
  const supabase = await createClient();
  
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    return [];
  }

  return data || [];
}


export async function getUnreadCount(userId: string): Promise<number> {
  const supabase = await createClient();
  
  const { count, error } = await supabase
    .from('notifications')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('read', false);

  if (error) {
    return 0;
  }

  return count || 0;
}


export async function markAsRead(notificationId: string): Promise<boolean> {
  const supabase = await createClient();
  
  const { error } = await supabase
    .from('notifications')
    .update({ read: true })
    .eq('id', notificationId);

  if (error) {
    console.error('Error marking notification as read:', error);
    return false;
  }

  return true;
}


export async function markAllAsRead(userId: string): Promise<boolean> {
  const supabase = await createClient();
  
  const { error } = await supabase
    .from('notifications')
    .update({ read: true })
    .eq('user_id', userId)
    .eq('read', false);

  if (error) {
    return false;
  }

  return true;
}


export async function deleteNotification(notificationId: string): Promise<boolean> {
  const supabase = await createClient();
  
  const { error } = await supabase
    .from('notifications')
    .delete()
    .eq('id', notificationId);

  if (error) {
    console.error('Error deleting notification:', error);
    return false;
  }

  return true;
}


export async function deleteReadNotifications(userId: string): Promise<boolean> {
  const supabase = await createClient();
  
  const { error } = await supabase
    .from('notifications')
    .delete()
    .eq('user_id', userId)
    .eq('read', true);

  if (error) {
    return false;
  }

  return true;
}
