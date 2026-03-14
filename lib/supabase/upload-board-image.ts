import { createClient } from "./client";

const MAX_FILE_SIZE_BYTES = 3 * 1024 * 1024; // 3MB
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
// Name of the Supabase Storage bucket that will hold board cover images.
// Make sure a bucket with this exact name exists in your Supabase project.
const BUCKET_NAME = "board-images";

export interface UploadBoardImageResult {
  url: string;
}

export async function uploadBoardImage(file: File): Promise<UploadBoardImageResult> {
  const supabase = createClient();

  if (!ALLOWED_TYPES.includes(file.type)) {
    throw new Error("Please upload a JPEG, PNG, or WebP image.");
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error("Image is too large. Max size is 3MB.");
  }

  const extension = file.name.split(".").pop() || "jpg";
  const filePath = `covers/${Date.now()}-${Math.random()
    .toString(36)
    .slice(2)}.${extension}`;

  const { error: uploadError } = await supabase.storage
    .from(BUCKET_NAME)
    .upload(filePath, file, {
      cacheControl: "3600",
      upsert: false,
    });

  if (uploadError) {
    const message = uploadError.message || "Failed to upload image";
    if (/bucket.*not found/i.test(message)) {
      throw new Error(
        "Storage bucket 'board-images' not found. Create a public bucket named 'board-images' in Supabase Storage."
      );
    }
    throw new Error(message);
  }

  const {
    data: { publicUrl },
  } = supabase.storage.from(BUCKET_NAME).getPublicUrl(filePath);

  return { url: publicUrl };
}

