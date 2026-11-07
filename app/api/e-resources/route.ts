
import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { uploadToCloudinary } from "@/lib/uploadToCloudinary";
import EResource from "@/models/EResource";

import {
  getAuthenticatedUser,
  isLibrarian,
} from "@/lib/eresource-auth";

export const runtime = "nodejs";

const MAX_FILE_SIZE = 25 * 1024 * 1024;

const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// GET ALL E-RESOURCES
export async function GET(request: NextRequest) {
  try {
    await connectDB();

    const { searchParams } = new URL(request.url);

    const query = searchParams.get("query")?.trim() || "";
    const type = searchParams.get("type") || "";
    const subject = searchParams.get("subject") || "";
    const page = Math.max(
      1,
      Number(searchParams.get("page")) || 1
    );
    const limit = Math.min(
      100,
      Math.max(1, Number(searchParams.get("limit")) || 10)
    );

    const includeDrafts =
      searchParams.get("includeDrafts") === "true";

    // Only librarians can retrieve drafts.
    if (includeDrafts) {
      const user = await getAuthenticatedUser(request);

      if (!isLibrarian(user)) {
        return NextResponse.json(
          { success: false, message: "Unauthorized access." },
          { status: 403 }
        );
      }
    }

    const filter: Record<string, unknown> = {};

    if (!includeDrafts) {
      filter.status = "published";
    }

    if (type && ["ebook", "journal"].includes(type)) {
      filter.type = type;
    }

    if (subject) {
      filter.subject = new RegExp(escapeRegex(subject), "i");
    }

    if (query) {
      const searchRegex = new RegExp(
        escapeRegex(query),
        "i"
      );

      filter.$or = [
        { title: searchRegex },
        { author: searchRegex },
        { subject: searchRegex },
        { department: searchRegex },
        { description: searchRegex },
        { publisher: searchRegex },
        { keywords: searchRegex },
      ];
    }

    const skip = (page - 1) * limit;

    const [resources, total] = await Promise.all([
      EResource.find(filter)
        .select("-cloudinaryPublicId")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      EResource.countDocuments(filter),
    ]);

    return NextResponse.json({
      success: true,
      resources,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        hasNextPage: page * limit < total,
        hasPreviousPage: page > 1,
      },
    });
  } catch (error) {
    console.error("GET E-RESOURCES ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to retrieve library resources.",
      },
      { status: 500 }
    );
  }
}

// ADD NEW E-RESOURCE
export async function POST(request: NextRequest) {
  let uploadedPublicId: string | null = null;

  try {
    await connectDB();

    const user = await getAuthenticatedUser(request);

    if (!isLibrarian(user)) {
      return NextResponse.json(
        { success: false, message: "Only librarians can add resources." },
        { status: 403 }
      );
    }

    const formData = await request.formData();

    const title = String(formData.get("title") || "").trim();
    const rawType = String(formData.get("type") || "").trim();
    const type: "ebook" | "journal" | null =
      rawType === "ebook" || rawType === "journal" ? rawType : null;
    const file = formData.get("file");

    if (!title || !type) {
      return NextResponse.json(
        { success: false, message: "Valid title and resource type are required." },
        { status: 400 }
      );
    }

    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json(
        { success: false, message: "Please upload a PDF file." },
        { status: 400 }
      );
    }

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

    // UPLOAD PDF TO CLOUDINARY
    const upload = await uploadToCloudinary(
      buffer,
      "library-resources",
      "raw"
    );

    uploadedPublicId = upload.public_id;

    const keywordsValue = String(
      formData.get("keywords") || ""
    );

    const keywords = keywordsValue
      .split(",")
      .map((keyword) => keyword.trim())
      .filter(Boolean);

    const publicationYear = formData.get("publicationYear");

    const resource = await EResource.create({
      title,
      type,
      author: String(formData.get("author") || ""),
      subject: String(formData.get("subject") || ""),
      department: String(formData.get("department") || ""),
      description: String(formData.get("description") || ""),
      publisher: String(formData.get("publisher") || ""),
      publicationYear: publicationYear
        ? Number(publicationYear)
        : undefined,
      isbn: String(formData.get("isbn") || ""),
      volume: String(formData.get("volume") || ""),
      issue: String(formData.get("issue") || ""),
      keywords,

      pdfUrl: upload.secure_url,
      cloudinaryPublicId: upload.public_id,
      originalFileName: file.name,
      fileSize: upload.bytes,

      status:
        formData.get("status") === "draft"
          ? "draft"
          : "published",

      createdBy: user!._id,
    });

    return NextResponse.json(
      {
        success: true,
        message: "Library resource added successfully.",
        resource,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("ADD E-RESOURCE ERROR:", error);

    // Remove uploaded file if database creation fails.
    if (uploadedPublicId) {
      try {
        const cloudinary = (await import("@/lib/cloudinary")).default;

        await cloudinary.uploader.destroy(uploadedPublicId, {
          resource_type: "raw",
        });
      } catch (cleanupError) {
        console.error("CLOUDINARY CLEANUP ERROR:", cleanupError);
      }
    }

    return NextResponse.json(
      {
        success: false,
        message: "Failed to add library resource.",
      },
      { status: 500 }
    );
  }
}
