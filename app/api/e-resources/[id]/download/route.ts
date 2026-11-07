
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import { connectDB } from "@/lib/mongodb";
import EResource from "@/models/EResource";

import {
  getAuthenticatedUser,
  canDownload,
} from "@/lib/eresource-auth";

export const runtime = "nodejs";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(
  request: NextRequest,
  { params }: RouteContext
) {
  try {
    await connectDB();

    // AUTHENTICATION
    const user = await getAuthenticatedUser(request);

    if (!canDownload(user)) {
      return NextResponse.json(
        {
          success: false,
          message: "Please log in to download this resource.",
        },
        { status: 401 }
      );
    }

    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid resource ID." },
        { status: 400 }
      );
    }

    // FIND PUBLISHED RESOURCE
    const resource = await EResource.findOne({
      _id: id,
      status: "published",
    });

    if (!resource) {
      return NextResponse.json(
        { success: false, message: "Resource not found." },
        { status: 404 }
      );
    }

    // FETCH PDF FROM CLOUDINARY
    const pdfResponse = await fetch(resource.pdfUrl, {
      method: "GET",
      cache: "no-store",
      signal: AbortSignal.timeout(60000),
    });

    if (!pdfResponse.ok || !pdfResponse.body) {
      console.error(
        "CLOUDINARY DOWNLOAD ERROR:",
        pdfResponse.status,
        pdfResponse.statusText
      );

      return NextResponse.json(
        {
          success: false,
          message: "Unable to retrieve PDF from Cloudinary.",
        },
        { status: 502 }
      );
    }

    const fileName =
      resource.originalFileName ||
      `${resource.title}.pdf`;

    // INCREMENT DOWNLOAD COUNT
    await EResource.findByIdAndUpdate(id, {
      $inc: { downloads: 1 },
    });

    // STREAM PDF TO BROWSER
    return new NextResponse(pdfResponse.body, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",

        "Content-Disposition":
          `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,

        "Content-Length":
          pdfResponse.headers.get("content-length") || "",

        "Cache-Control": "private, no-store, max-age=0",

        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("E-RESOURCE DOWNLOAD ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message:
          error instanceof Error &&
          error.name === "TimeoutError"
            ? "Cloudinary download timed out. Please try again."
            : "Failed to download library resource.",
      },
      { status: 500 }
    );
  }
}
