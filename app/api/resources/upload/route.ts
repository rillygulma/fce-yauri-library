import { NextRequest, NextResponse } from "next/server";
import { uploadToCloudinary } from "@/lib/uploadToCloudinary";

export const runtime = "nodejs";

const MAX_FILE_SIZE = 25 * 1024 * 1024; // 25 MB

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();

    const file = formData.get("file");
    const resourceType = formData.get("resourceType");

    if (!(file instanceof File)) {
      return NextResponse.json(
        {
          success: false,
          message: "Please select a PDF file.",
        },
        { status: 400 }
      );
    }

    if (
      resourceType !== "ebook" &&
      resourceType !== "journal"
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Only E-Books and Journals are supported.",
        },
        { status: 400 }
      );
    }

    if (file.size === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "The selected PDF is empty.",
        },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        {
          success: false,
          message: "PDF file cannot exceed 25 MB.",
        },
        { status: 400 }
      );
    }

    if (
      file.type !== "application/pdf" &&
      !file.name.toLowerCase().endsWith(".pdf")
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Only PDF files are allowed.",
        },
        { status: 400 }
      );
    }

    // Verify the actual PDF signature.
    const buffer = Buffer.from(await file.arrayBuffer());

    if (buffer.subarray(0, 5).toString() !== "%PDF-") {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid PDF file.",
        },
        { status: 400 }
      );
    }

    const folder =
      resourceType === "ebook"
        ? "library-resources/ebooks"
        : "library-resources/journals";

    const result = await uploadToCloudinary(
      buffer,
      folder,
      "raw",
      file.name
    );

    if (!result.secure_url || !result.public_id) {
      return NextResponse.json(
        {
          success: false,
          message: "Cloudinary upload was unsuccessful.",
        },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: "PDF uploaded successfully.",
        file: {
          digitalFile: result.secure_url,
          cloudinaryPublicId: result.public_id,
          originalFileName: file.name,
          fileSize: result.bytes,
          format: result.format,
          resourceType: result.resource_type,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("PDF UPLOAD ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to upload PDF to Cloudinary.",
      },
      { status: 500 }
    );
  }
}