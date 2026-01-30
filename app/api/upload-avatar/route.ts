import { createClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';
import {
  B2_BUCKETS,
  uploadToB2,
  deleteFromB2,
  getPublicUrl,
  fileToBuffer,
} from '@/lib/b2';

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    
    // Check authentication
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // Get form data
    const formData = await request.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json(
        { error: 'No file provided' },
        { status: 400 }
      );
    }

    // Validate file type
    if (!ALLOWED_TYPES.includes(file.type)) {
      return NextResponse.json(
        { error: 'Invalid file type. Only JPEG, PNG, WebP, and GIF are allowed.' },
        { status: 400 }
      );
    }

    // Validate file size
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: 'File too large. Maximum size is 5MB.' },
        { status: 400 }
      );
    }

    // Delete old avatar if exists (only if it's from our B2 bucket)
    const { data: userData } = await supabase
      .from('users')
      .select('avatar_url')
      .eq('id', user.id)
      .single();

    if (userData?.avatar_url?.includes('kloudboard-user-avatars')) {
      // Extract storage path from URL
      const storagePath = `${user.id}/${userData.avatar_url.split('/').pop()}`;
      await deleteFromB2(B2_BUCKETS.USER_AVATARS, storagePath).catch(() => {});
    }

    // Generate unique filename
    const fileExt = file.name.split('.').pop();
    const fileName = `${Date.now()}.${fileExt}`;
    const storagePath = `${user.id}/${fileName}`;

    // Upload to B2
    try {
      const fileBuffer = await fileToBuffer(file);
      await uploadToB2(
        B2_BUCKETS.USER_AVATARS,
        storagePath,
        fileBuffer,
        file.type,
        { cacheControl: 'max-age=31536000', skipTypeValidation: true }
      );
    } catch (uploadError) {
      console.error('Upload error:', uploadError);
      const errorMessage = uploadError instanceof Error ? uploadError.message : 'Failed to upload image';
      return NextResponse.json(
        { error: errorMessage, details: uploadError instanceof Error ? uploadError.stack : undefined },
        { status: 500 }
      );
    }

    // Get public URL from B2
    const publicUrl = getPublicUrl(B2_BUCKETS.USER_AVATARS, storagePath);

    // Update user record and mark avatar as manually set
    const { error: updateError } = await supabase
      .from('users')
      .update({ 
        avatar_url: publicUrl,
        avatar_manually_set: true  // Mark as manually uploaded
      })
      .eq('id', user.id);

    if (updateError) {
      console.error('Update error:', updateError);
      return NextResponse.json(
        { error: 'Failed to update profile' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      avatar_url: publicUrl,
    });

  } catch (error) {
    console.error('Avatar upload error:', error);
    const errorMessage = error instanceof Error ? error.message : 'Internal server error';
    return NextResponse.json(
      { error: errorMessage, details: error instanceof Error ? error.stack : undefined },
      { status: 500 }
    );
  }
}

// Delete avatar
export async function DELETE() {
  try {
    const supabase = await createClient();
    
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // Get current avatar
    const { data: userData } = await supabase
      .from('users')
      .select('avatar_url')
      .eq('id', user.id)
      .single();

    if (userData?.avatar_url?.includes('kloudboard-user-avatars')) {
      // Extract storage path and delete from B2
      const storagePath = `${user.id}/${userData.avatar_url.split('/').pop()}`;
      await deleteFromB2(B2_BUCKETS.USER_AVATARS, storagePath).catch(() => {});
    }

    // Remove avatar URL from database and reset manually set flag
    const { error: updateError } = await supabase
      .from('users')
      .update({ 
        avatar_url: null,
        avatar_manually_set: false  // Reset flag so OAuth can sync avatar again
      })
      .eq('id', user.id);

    if (updateError) {
      return NextResponse.json(
        { error: 'Failed to remove avatar' },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true });

  } catch (error) {
    console.error('Avatar delete error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
