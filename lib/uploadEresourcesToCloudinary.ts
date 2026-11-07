
import type { UploadApiResponse } from "cloudinary";
import cloudinary from "./cloudinary";

export async function uploadToCloudinary(
  file: Buffer,
  folder: string,
  resourceType: "image" | "raw" = "image"
): Promise<UploadApiResponse> {
  return new Promise<UploadApiResponse>((resolve, reject) => {
    cloudinary.uploader
      .upload_stream(
        {
          folder,
          resource_type: resourceType,

          // Explicitly use normal upload delivery.
          type: "upload",

          // Preserve the original filename.
          use_filename: true,
          unique_filename: true,

          // Prevent unnecessary transformations.
          ...(resourceType === "raw"
            ? {
                access_mode: "public",
              }
            : {}),
        },
        (error, result) => {
          if (error) {
            console.error("CLOUDINARY UPLOAD ERROR:", error);
            reject(error);
            return;
          }

          if (!result) {
            reject(
              new Error(
                "Cloudinary returned no upload result."
              )
            );
            return;
          }

          resolve(result);
        }
      )
      .end(file);
  });
}
