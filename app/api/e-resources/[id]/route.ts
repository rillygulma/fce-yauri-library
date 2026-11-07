
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import { connectDB } from "@/lib/mongodb";
import EResource from "@/models/EResource";
import cloudinary from "@/lib/cloudinary";
import { uploadToCloudinary } from "@/lib/uploadToCloudinary";

import {
  getAuthenticatedUser,
  isLibrarian,
} from "@/lib/eresource-auth";

export const runtime = "nodejs";

const MAX_FILE_SIZE = 25 * 1024 * 1024;

type RouteContext = {
  params: Promise<{ id: string }>;
};

// GET SINGLE RESOURCE
export async function GET(
  request: NextRequest,
  { params }: RouteContext
) {
  try {
    await connectDB();

    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid resource ID." },
        { status: 400 }
      );
    }

    const resource = await EResource.findOne({
      _id: id,
      status: "published",
    }).select("-cloudinaryPublicId");

    if (!resource) {
      return NextResponse.json(
        { success: false, message: "Resource not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      resource,
    });
  } catch (error) {
    console.error("GET SINGLE RESOURCE ERROR:", error);

    return NextResponse.json(
      { success: false, message: "Failed to retrieve resource." },
      { status: 500 }
    );
  }
}

// UPDATE RESOURCE
export async function PATCH(
  request: NextRequest,
  { params }: RouteContext
) {
  let newPublicId: string | null = null;

  try {
    await connectDB();

    const user = await getAuthenticatedUser(request);

    if (!isLibrarian(user)) {
      return NextResponse.json(
        { success: false, message: "Unauthorized access." },
        { status: 403 }
      );
    }

    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid resource ID." },
        { status: 400 }
      );
    }

    const resource = await EResource.findById(id);

    if (!resource) {
      return NextResponse.json(
        { success: false, message: "Resource not found." },
        { status: 404 }
      );
    }

    const formData = await request.formData();

    const fields = [
      "title",
      "author",
      "subject",
      "department",
      "description",
      "publisher",
      "isbn",
      "volume",
      "issue",
    ] as const;

    for (const field of fields) {
      const value = formData.get(field);

      if (typeof value === "string") {
        resource[field] = value.trim();
      }
    }

    const type = formData.get("type");

    if (type !== null) {
      if (type !== "ebook" && type !== "journal") {
        return NextResponse.json(
          { success: false, message: "Invalid resource type." },
          { status: 400 }
        );
      }

      resource.type = type;
    }

    const status = formData.get("status");

    if (status !== null) {
      if (status !== "draft" && status !== "published") {
        return NextResponse.json(
          { success: false, message: "Invalid resource status." },
          { status: 400 }
        );
      }

      resource.status = status;
    }

    const publicationYear = formData.get("publicationYear");

    if (publicationYear !== null) {
      const year = Number(publicationYear);

      if (
        !Number.isInteger(year) ||
        year < 1000 ||
        year > 2100
      ) {
        return NextResponse.json(
          { success: false, message: "Invalid publication year." },
          { status: 400 }
        );
      }

      resource.publicationYear = year;
    }

    const keywordsValue = formData.get("keywords");

    if (typeof keywordsValue === "string") {
      resource.keywords = keywordsValue
        .split(",")
        .map((keyword) => keyword.trim())
        .filter(Boolean);
    }

    // OPTIONAL PDF REPLACEMENT
    const file = formData.get("file");

    if (file instanceof File && file.size > 0) {
      if (
        file.type !== "application/pdf" &&
        !file.name.toLowerCase().endsWith(".pdf")
      ) {
        return NextResponse.json(
          { success: false, message: "Only PDF files are allowed." },
          { status: 400 }
        );
      }

      if (file.size > MAX_FILE_SIZE) {
        return NextResponse.json(
          { success: false, message: "PDF cannot exceed 25MB." },
          { status: 400 }
        );
      }

      const buffer = Buffer.from(await file.arrayBuffer());

      const upload = await uploadToCloudinary(
        buffer,
        "library-resources",
        "raw"
      );

      newPublicId = upload.public_id;

      const oldPublicId = resource.cloudinaryPublicId;

      resource.pdfUrl = upload.secure_url;
      resource.cloudinaryPublicId = upload.public_id;
      resource.originalFileName = file.name;
      resource.fileSize = upload.bytes;

      await resource.save();

      // Delete old PDF only after successful database update.
      try {
        await cloudinary.uploader.destroy(oldPublicId, {
          resource_type: "raw",
        });
      } catch (cleanupError) {
        console.error("OLD PDF CLEANUP ERROR:", cleanupError);
      }

      newPublicId = null;

      return NextResponse.json({
        success: true,
        message: "Resource and PDF updated successfully.",
        resource,
      });
    }

    await resource.save();

    return NextResponse.json({
      success: true,
      message: "Resource updated successfully.",
      resource,
    });
  } catch (error) {
    console.error("UPDATE E-RESOURCE ERROR:", error);

    if (newPublicId) {
      try {
        await cloudinary.uploader.destroy(newPublicId, {
          resource_type: "raw",
        });
      } catch (cleanupError) {
        console.error("NEW PDF CLEANUP ERROR:", cleanupError);
      }
    }

    return NextResponse.json(
      { success: false, message: "Failed to update resource." },
      { status: 500 }
    );
  }
}

// DELETE RESOURCE
export async function DELETE(
  request: NextRequest,
  { params }: RouteContext
) {
  try {
    await connectDB();

    const user = await getAuthenticatedUser(request);

    if (!isLibrarian(user)) {
      return NextResponse.json(
        { success: false, message: "Unauthorized access." },
        { status: 403 }
      );
    }

    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid resource ID." },
        { status: 400 }
      );
    }

    const resource = await EResource.findById(id);

    if (!resource) {
      return NextResponse.json(
        { success: false, message: "Resource not found." },
        { status: 404 }
      );
    }

    // DELETE PDF FROM CLOUDINARY
    await cloudinary.uploader.destroy(
      resource.cloudinaryPublicId,
      {
        resource_type: "raw",
        invalidate: true,
      }
    );

    await EResource.findByIdAndDelete(id);

    return NextResponse.json({
      success: true,
      message: "Resource and PDF deleted successfully.",
    });
  } catch (error) {
    console.error("DELETE E-RESOURCE ERROR:", error);

    return NextResponse.json(
      { success: false, message: "Failed to delete resource." },
      { status: 500 }
    );
  }
}
