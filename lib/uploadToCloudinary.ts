import type { UploadApiResponse } from "cloudinary";
import cloudinary from "./cloudinary";

export async function uploadToCloudinary(
  file: Buffer,
  folder: string,
  resourceType: "image" | "raw" = "image",
  originalFileName?: string
): Promise<UploadApiResponse> {
  return new Promise((resolve, reject) => {
    const uploadOptions = {
      folder,
      resource_type: resourceType,
      type: "upload" as const,
      use_filename: true,
      unique_filename: true,
      overwrite: false,
      ...(resourceType === "raw"
        ? {
            access_mode: "public" as const,
            filename_override: originalFileName,
          }
        : {}),
    };

    const stream = cloudinary.uploader.upload_stream(
      uploadOptions,
      (error, result) => {
        if (error) {
          console.error("CLOUDINARY UPLOAD ERROR:", error);
          reject(error);
          return;
        }

        if (!result) {
          reject(new Error("Cloudinary returned no upload result."));
          return;
        }

        resolve(result);
      }
    );

    stream.end(file);
  });
}