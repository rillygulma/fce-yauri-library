
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;

    const fileUrl = searchParams.get("url");
    const requestedFilename = searchParams.get("filename");

    if (!fileUrl) {
      return NextResponse.json(
        {
          success: false,
          message: "PDF URL is required.",
        },
        { status: 400 }
      );
    }

    let parsedUrl: URL;

    try {
      parsedUrl = new URL(fileUrl);
    } catch {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid PDF URL.",
        },
        { status: 400 }
      );
    }

    // Validate Cloudinary URL
    if (
      parsedUrl.protocol !== "https:" ||
      parsedUrl.hostname !== "res.cloudinary.com" ||
      !parsedUrl.pathname.includes("/raw/upload/")
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid Cloudinary PDF URL.",
        },
        { status: 400 }
      );
    }

    // Prevent malformed URLs
    if (
      parsedUrl.pathname.includes("\\") ||
      !parsedUrl.pathname.toLowerCase().endsWith(".pdf")
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid PDF file path. Check the uploaded file URL.",
        },
        { status: 400 }
      );
    }

    console.log("CLOUDINARY DOWNLOAD URL:", parsedUrl.toString());

    // Fetch PDF from Cloudinary
    const cloudinaryResponse = await fetch(parsedUrl.toString(), {
      method: "GET",
      cache: "no-store",
      redirect: "follow",
    });

    console.log("CLOUDINARY STATUS:", cloudinaryResponse.status);
    console.log(
      "CLOUDINARY CONTENT TYPE:",
      cloudinaryResponse.headers.get("content-type")
    );

    // Check Cloudinary response
    if (!cloudinaryResponse.ok || !cloudinaryResponse.body) {
      const errorDetails = await cloudinaryResponse
        .text()
        .catch(() => "");

      console.error("CLOUDINARY ERROR:", {
        status: cloudinaryResponse.status,
        statusText: cloudinaryResponse.statusText,
        details: errorDetails.slice(0, 1000),
      });

      return NextResponse.json(
        {
          success: false,
          message: "Cloudinary could not retrieve this PDF.",
          cloudinaryStatus: cloudinaryResponse.status,
          details: errorDetails.slice(0, 500),
        },
        { status: 502 }
      );
    }

    // Verify final URL after redirects
    const finalUrl = new URL(cloudinaryResponse.url);

    if (
      finalUrl.protocol !== "https:" ||
      finalUrl.hostname !== "res.cloudinary.com"
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid file destination.",
        },
        { status: 502 }
      );
    }

    const contentType =
      cloudinaryResponse.headers.get("content-type") || "";

    if (
      !contentType.toLowerCase().includes("application/pdf") &&
      !contentType.toLowerCase().includes("application/octet-stream")
    ) {
      await cloudinaryResponse.body.cancel();

      return NextResponse.json(
        {
          success: false,
          message: "The requested file is not a valid PDF.",
          contentType,
        },
        { status: 415 }
      );
    }

    // Safe filename
    const filename = (
      requestedFilename || "library-resource"
    )
      .replace(/\.pdf$/i, "")
      .replace(/[^a-zA-Z0-9_-]/g, "_");

    return new Response(cloudinaryResponse.body, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}.pdf"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("PDF DOWNLOAD ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to download PDF. Please try again.",
      },
      { status: 500 }
    );
  }
}
