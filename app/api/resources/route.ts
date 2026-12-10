import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import Resource from "@/models/Resource";

export const runtime = "nodejs";

const allowedTypes = ["book", "question-paper", "project"] as const;

export async function GET(request: NextRequest) {
  try {
    await connectDB();

    const searchParams = request.nextUrl.searchParams;

    const query = searchParams.get("query")?.trim() || "";
    const type = searchParams.get("type")?.trim() || "";
    const subject = searchParams.get("subject")?.trim() || "";
    const available = searchParams.get("available")?.trim() || "";

    const page = Math.max(Number(searchParams.get("page")) || 1, 1);

    const limit = Math.min(
      Math.max(Number(searchParams.get("limit")) || 10, 1),
      100,
    );

    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {};

    // GENERAL SEARCH
    if (query) {
      const searchRegex = {
        $regex: query,
        $options: "i",
      };

      filter.$or = [
        { title: searchRegex },
        { author: searchRegex },
        { authors: searchRegex },
        { subject: searchRegex },
        { callNumber: searchRegex },
        { publisher: searchRegex },
        { isbn: searchRegex },
        { issn: searchRegex },
        { volume: searchRegex },
        { volumeNumber: searchRegex },
        { issue: searchRegex },
        { department: searchRegex },
        { description: searchRegex },
        { courseCode: searchRegex },
        { courseTitle: searchRegex },
        { semester: searchRegex },
        { session: searchRegex },
        { college: searchRegex },
        { originalFileName: searchRegex },
      ];
    }

    // RESOURCE TYPE
    if (type && type !== "all") {
      if (!allowedTypes.includes(type as (typeof allowedTypes)[number])) {
        return NextResponse.json(
          {
            success: false,
            message: "Invalid resource type.",
          },
          { status: 400 },
        );
      }

      filter.resourceType = type;
    }

    // SUBJECT FILTER
    if (subject) {
      filter.subject = {
        $regex: subject,
        $options: "i",
      };
    }

    // AVAILABILITY FILTER
    if (available === "true") {
      filter.availableCopies = { $gt: 0 };
    }

    // FETCH RESOURCES, FILTERED TOTAL, AND ALL PHYSICAL BOOK COPIES
    const [resources, total, totalBookCopiesResult] = await Promise.all([
      // PAGINATED RESOURCES
      Resource.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      // TOTAL RECORDS MATCHING CURRENT FILTER
      Resource.countDocuments(filter),

      // TOTAL PHYSICAL BOOK COPIES IN THE ENTIRE DATABASE
      Resource.aggregate([
        {
          $match: {
            resourceType: "book",
          },
        },
        {
          $group: {
            _id: null,
            total: {
              $sum: {
                $ifNull: ["$totalCopies", 1],
              },
            },
          },
        },
      ]),
    ]);

    const totalBookCopies = totalBookCopiesResult[0]?.total || 0;

    return NextResponse.json(
      {
        success: true,
        resources,
        total,
        totalBookCopies,
        page,
        limit,
        pages: Math.ceil(total / limit),
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("GET RESOURCES ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to fetch resources.",
      },
      { status: 500 },
    );
  }
}

/**
 * CREATE RESOURCE
 */
export async function POST(request: NextRequest) {
  try {
    await connectDB();

    const body: unknown = await request.json();

    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid request body.",
        },
        { status: 400 },
      );
    }

    const data = body as Record<string, unknown>;

    const {
      resourceType,
      title,
      authors,
      author,
      subject,
      callNumber,
      edition,
      publicationYear,
      publisher,
      isbn,
      totalCopies,
      volumeNumber,
      volume,
      issue,
      issn,
      courseCode,
      courseTitle,
      semester,
      session,
      college,
      department,
      description,
      graduationYear,
      coverImage,
      digitalFile,

      // CLOUDINARY FILE METADATA
      cloudinaryPublicId,
      originalFileName,
      fileSize,
    } = data;

    // VALIDATE RESOURCE TYPE
    const validatedResourceType =
      typeof resourceType === "string" &&
      allowedTypes.includes(resourceType as (typeof allowedTypes)[number])
        ? (resourceType as (typeof allowedTypes)[number])
        : undefined;

    if (!validatedResourceType) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid resource type.",
        },
        { status: 400 },
      );
    }

    const isNonEmptyString = (value: unknown): value is string =>
      typeof value === "string" && value.trim().length > 0;

    const normalizedAuthors = Array.isArray(authors)
      ? authors
          .filter((item: unknown): item is string => typeof item === "string")
          .map((item) => item.trim())
          .filter(Boolean)
      : [];

    // CLOUDINARY METADATA VALIDATION
    if (
      cloudinaryPublicId !== undefined &&
      typeof cloudinaryPublicId !== "string"
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid Cloudinary public ID.",
        },
        { status: 400 },
      );
    }

    if (
      originalFileName !== undefined &&
      typeof originalFileName !== "string"
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid original file name.",
        },
        { status: 400 },
      );
    }

    if (
      isNonEmptyString(originalFileName) &&
      originalFileName.trim().length > 255
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "File name cannot exceed 255 characters.",
        },
        { status: 400 },
      );
    }

    let parsedFileSize: number | undefined;

    if (fileSize !== undefined && fileSize !== null && fileSize !== "") {
      parsedFileSize = Number(fileSize);

      if (!Number.isSafeInteger(parsedFileSize) || parsedFileSize <= 0) {
        return NextResponse.json(
          {
            success: false,
            message: "Invalid file size.",
          },
          { status: 400 },
        );
      }
    }

    // BOOK VALIDATION
    if (resourceType === "book") {
      if (
        !isNonEmptyString(title) ||
        normalizedAuthors.length === 0 ||
        !isNonEmptyString(subject) ||
        !isNonEmptyString(callNumber) ||
        !isNonEmptyString(edition) ||
        publicationYear === undefined ||
        publicationYear === null ||
        publicationYear === "" ||
        !isNonEmptyString(publisher) ||
        !isNonEmptyString(isbn) ||
        totalCopies === undefined ||
        totalCopies === null ||
        totalCopies === ""
      ) {
        return NextResponse.json(
          {
            success: false,
            message:
              "Author, subject area, title, call number, edition, publication year, publisher, ISBN, and number of copies are required for books.",
          },
          { status: 400 },
        );
      }

      if (!isNonEmptyString(coverImage)) {
        return NextResponse.json(
          {
            success: false,
            message: "Book cover image is required.",
          },
          { status: 400 },
        );
      }
    }

    // E-BOOK VALIDATION
    // E-BOOK VALIDATION
    if (resourceType === "ebook") {
      if (
        !isNonEmptyString(title) ||
        normalizedAuthors.length === 0 ||
        !isNonEmptyString(subject)
      ) {
        return NextResponse.json(
          {
            success: false,
            message:
              "E-Books require a title, at least one author, and a subject.",
          },
          { status: 400 },
        );
      }
    }

    // JOURNAL VALIDATION
    if (resourceType === "journal") {
      if (
        !isNonEmptyString(title) ||
        !isNonEmptyString(author) ||
        !isNonEmptyString(subject) ||
        !isNonEmptyString(publisher) ||
        !isNonEmptyString(volume) ||
        !isNonEmptyString(issue)
      ) {
        return NextResponse.json(
          {
            success: false,
            message:
              "Journal title, author, subject, publisher, volume, and issue are required.",
          },
          { status: 400 },
        );
      }
    }

    // VALIDATE CLOUDINARY PDF
    if (resourceType === "ebook" || resourceType === "journal") {
      if (
        !isNonEmptyString(digitalFile) ||
        !isNonEmptyString(cloudinaryPublicId) ||
        !isNonEmptyString(originalFileName) ||
        !parsedFileSize
      ) {
        return NextResponse.json(
          {
            success: false,
            message: "Upload the PDF before saving the E-Book or Journal.",
          },
          { status: 400 },
        );
      }

      try {
        const pdfUrl = new URL(digitalFile);

        if (
          pdfUrl.protocol !== "https:" ||
          pdfUrl.hostname !== "res.cloudinary.com" ||
          !pdfUrl.pathname.includes("/raw/upload/") ||
          !pdfUrl.pathname.toLowerCase().endsWith(".pdf")
        ) {
          return NextResponse.json(
            {
              success: false,
              message: "Invalid Cloudinary PDF URL.",
            },
            { status: 400 },
          );
        }
      } catch {
        return NextResponse.json(
          {
            success: false,
            message: "Invalid PDF URL.",
          },
          { status: 400 },
        );
      }
    }

    // QUESTION PAPER VALIDATION
    if (resourceType === "question-paper") {
      if (
        !isNonEmptyString(courseCode) ||
        !isNonEmptyString(courseTitle) ||
        !isNonEmptyString(semester) ||
        !isNonEmptyString(session) ||
        !isNonEmptyString(college) ||
        !isNonEmptyString(department)
      ) {
        return NextResponse.json(
          {
            success: false,
            message:
              "Course code, course title, semester, session, college, and department are required for question papers.",
          },
          { status: 400 },
        );
      }

      if (!isNonEmptyString(digitalFile)) {
        return NextResponse.json(
          {
            success: false,
            message: "Question paper file is required.",
          },
          { status: 400 },
        );
      }
    }

    // PROJECT VALIDATION
    if (resourceType === "project") {
      if (
        normalizedAuthors.length === 0 ||
        !isNonEmptyString(title) ||
        graduationYear === undefined ||
        graduationYear === null ||
        graduationYear === "" ||
        !isNonEmptyString(college) ||
        !isNonEmptyString(department)
      ) {
        return NextResponse.json(
          {
            success: false,
            message:
              "Author, title, graduation year, college, and department are required for projects.",
          },
          { status: 400 },
        );
      }

      if (!isNonEmptyString(digitalFile)) {
        return NextResponse.json(
          {
            success: false,
            message: "Project file is required.",
          },
          { status: 400 },
        );
      }
    }

    // NUMERIC VALIDATION: PUBLICATION YEAR
    if (
      publicationYear !== undefined &&
      publicationYear !== null &&
      publicationYear !== ""
    ) {
      const year = Number(publicationYear);

      if (!Number.isInteger(year) || year < 1000) {
        return NextResponse.json(
          {
            success: false,
            message: "Invalid publication year.",
          },
          { status: 400 },
        );
      }
    }

    // NUMERIC VALIDATION: GRADUATION YEAR
    if (
      graduationYear !== undefined &&
      graduationYear !== null &&
      graduationYear !== ""
    ) {
      const year = Number(graduationYear);

      if (!Number.isInteger(year) || year < 1000) {
        return NextResponse.json(
          {
            success: false,
            message: "Invalid graduation year.",
          },
          { status: 400 },
        );
      }
    }

    // VALIDATE PHYSICAL BOOK COPY COUNT
    let parsedTotalCopies = 1;

    if (resourceType === "book") {
      parsedTotalCopies = Number(totalCopies);

      if (!Number.isSafeInteger(parsedTotalCopies) || parsedTotalCopies < 1) {
        return NextResponse.json(
          {
            success: false,
            message:
              "The total number of book copies must be a positive integer.",
          },
          { status: 400 },
        );
      }
    }

    // CHECK DUPLICATE ISBN
    if (isNonEmptyString(isbn)) {
      const existingISBN = await Resource.findOne({
        isbn: isbn.trim(),
      });

      if (existingISBN) {
        return NextResponse.json(
          {
            success: false,
            message: "A resource with this ISBN already exists.",
          },
          { status: 409 },
        );
      }
    }

    // CHECK DUPLICATE ISSN
    if (isNonEmptyString(issn)) {
      const existingISSN = await Resource.findOne({
        issn: issn.trim(),
      });

      if (existingISSN) {
        return NextResponse.json(
          {
            success: false,
            message: "A resource with this ISSN already exists.",
          },
          { status: 409 },
        );
      }
    }

    // CREATE RESOURCE
    const resource = await Resource.create({
      resourceType: validatedResourceType,

      title: isNonEmptyString(title) ? title.trim() : undefined,

      // AUTHORS
      authors: normalizedAuthors,

      // JOURNAL-SPECIFIC AUTHOR
      author:
        resourceType === "journal" && isNonEmptyString(author)
          ? author.trim()
          : undefined,

      subject: isNonEmptyString(subject) ? subject.trim() : undefined,

      description: isNonEmptyString(description)
        ? description.trim()
        : undefined,

      callNumber: isNonEmptyString(callNumber) ? callNumber.trim() : undefined,

      edition: isNonEmptyString(edition) ? edition.trim() : undefined,

      publicationYear:
        publicationYear !== undefined &&
        publicationYear !== null &&
        publicationYear !== ""
          ? Number(publicationYear)
          : undefined,

      publisher: isNonEmptyString(publisher) ? publisher.trim() : undefined,

      isbn: isNonEmptyString(isbn) ? isbn.trim() : undefined,

      // PHYSICAL BOOK COPIES
      totalCopies: parsedTotalCopies,
      availableCopies: parsedTotalCopies,
      borrowedCopies: 0,

      // JOURNAL VOLUME AND ISSUE
      volume: isNonEmptyString(volume) ? volume.trim() : undefined,

      issue: isNonEmptyString(issue) ? issue.trim() : undefined,

      volumeNumber: isNonEmptyString(volumeNumber)
        ? volumeNumber.trim()
        : undefined,

      issn: isNonEmptyString(issn) ? issn.trim() : undefined,

      // QUESTION PAPER
      courseCode: isNonEmptyString(courseCode) ? courseCode.trim() : undefined,

      courseTitle: isNonEmptyString(courseTitle)
        ? courseTitle.trim()
        : undefined,

      semester: isNonEmptyString(semester) ? semester.trim() : undefined,

      session: isNonEmptyString(session) ? session.trim() : undefined,

      // COLLEGE AND DEPARTMENT
      college: isNonEmptyString(college) ? college.trim() : undefined,

      department: isNonEmptyString(department) ? department.trim() : undefined,

      graduationYear:
        graduationYear !== undefined &&
        graduationYear !== null &&
        graduationYear !== ""
          ? Number(graduationYear)
          : undefined,

      // BOOK COVER IMAGE
      coverImage: isNonEmptyString(coverImage) ? coverImage.trim() : undefined,

      // CLOUDINARY DIGITAL FILE URL
      digitalFile: isNonEmptyString(digitalFile)
        ? digitalFile.trim()
        : undefined,

      // DOWNLOAD COUNTER
      downloads: 0,

      status: "available",
    });

    return NextResponse.json(
      {
        success: true,
        message: "Resource added successfully.",
        resource,
      },
      { status: 201 },
    );
  } catch (error: unknown) {
    console.error("CREATE RESOURCE ERROR:", error);

    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "A resource with this ISBN or ISSN already exists.",
        },
        { status: 409 },
      );
    }

    return NextResponse.json(
      {
        success: false,
        message: "Failed to create resource.",
      },
      { status: 500 },
    );
  }
}
