import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import jwt, { type JwtPayload } from "jsonwebtoken";

import { connectDB } from "@/lib/mongodb";
import Resource from "@/models/Resource";
import cloudinary from "@/lib/cloudinary";

export const runtime = "nodejs";

const JWT_SECRET = process.env.JWT_SECRET;

function jsonError(message: string, status: number) {
  return NextResponse.json(
    { success: false, message },
    { status }
  );
}

function safeFilename(value?: string) {
  const filename = (value || "library-resource")
    .replace(/\.pdf$/i, "")
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180);

  return `${filename || "library-resource"}.pdf`;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    // AUTHENTICATION
    const token = request.cookies.get("token")?.value;

    if (!token || !JWT_SECRET) {
      return jsonError("Please log in to download this resource.", 401);
    }

    let decoded: JwtPayload;

    try {
      const verified = jwt.verify(token, JWT_SECRET);

      if (typeof verified === "string") {
        return jsonError("Invalid authentication token.", 401);
      }

      decoded = verified;
    } catch {
      return jsonError("Your session has expired.", 401);
    }

    if (
      !["student", "staff", "admin"].includes(
        String(decoded.role)
      )
    ) {
      return jsonError("You are not authorized to download.", 403);
    }

    // RESOURCE ID
    const { id } = await context.params;

    if (!Types.ObjectId.isValid(id)) {
      return jsonError("Invalid resource ID.", 400);
    }

    await connectDB();

    // FIND RESOURCE
    const resource = await Resource.findOne({
      _id: id,
      resourceType: { $in: ["ebook", "journal"] },
      status: "available",
    }).lean();

    if (!resource) {
      return jsonError("Resource not found or unavailable.", 404);
    }

    const cloudinaryPublicId = (
      resource as typeof resource & { cloudinaryPublicId?: string }
    ).cloudinaryPublicId;

    if (!resource.digitalFile || !cloudinaryPublicId) {
      return jsonError("PDF file is not available.", 404);
    }

    // VERIFY CLOUDINARY PUBLIC ID AND URL
    let pdfUrl: URL;

    try {
      pdfUrl = new URL(resource.digitalFile);
    } catch {
      return jsonError("Invalid PDF URL.", 400);
    }

    if (
      pdfUrl.protocol !== "https:" ||
      pdfUrl.hostname !== "res.cloudinary.com" ||
      !pdfUrl.pathname.includes("/raw/upload/")
    ) {
      return jsonError("Invalid Cloudinary resource.", 400);
    }

    // PREPARE ATTACHMENT DELIVERY
    const filename = safeFilename(
      (resource as unknown as { originalFileName?: string | null })
        .originalFileName ?? resource.title ?? undefined
    );

    const downloadUrl = cloudinary.url(
      cloudinaryPublicId,
      {
        resource_type: "raw",
        type: "upload",
        secure: true,
        flags: [`attachment:${filename}`],
      }
    );

    // COUNT SUCCESSFUL DOWNLOAD REQUESTS
    await Resource.updateOne(
      { _id: resource._id },
      { $inc: { downloads: 1 } }
    );

    // BROWSER DOWNLOADS DIRECTLY FROM CLOUDINARY
    return NextResponse.redirect(downloadUrl, 302);
  } catch (error) {
    console.error("RESOURCE DOWNLOAD ERROR:", error);

    return jsonError(
      "Failed to download resource. Please try again.",
      500
    );
  }
}