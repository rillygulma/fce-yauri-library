
"use client";

import Image from "next/image";
import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  BookMarked,
  BookOpen,
  Calendar,
  CheckCircle,
  Download,
  FileText,
  User,
  HardDrive,
} from "lucide-react";

import type { Resource } from "@/types/resource";
import toast from "react-hot-toast";

type ResourceWithDownloadMetadata = Resource & {
  cloudinaryPublicId?: string;
  originalFileName?: string;
  fileSize?: number;
  downloads?: number;
};

interface ResourceCardProps {
  resource: ResourceWithDownloadMetadata;
}

interface StoredUser {
  _id?: string;
  id?: string;
  fullName?: string;
  email?: string;
  role?: string;
}

interface ApiResponse {
  success?: boolean;
  message?: string;
}

function getResourceLabel(type: Resource["resourceType"]) {
  switch (type) {
    case "question-paper":
      return "Question Paper";
    case "journal":
      return "Journal";
    case "project":
      return "Project";
    case "book":
      return "Book";
    case "ebook":
      return "E-Book";
    default:
      return String(type).charAt(0).toUpperCase() + String(type).slice(1);
  }
}

function getDownloadFilename(
  originalFileName?: string,
  title?: string
) {
  const source =
    originalFileName?.trim() ||
    title?.trim() ||
    "library-resource";

  const filename = source
    .replace(/\.pdf$/i, "")
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, "")
    .trim()
    .replace(/\s+/g, "-");

  return `${filename || "library-resource"}.pdf`;
}

function formatFileSize(bytes?: number) {
  if (!bytes || bytes <= 0) return "";

  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function ResourceCard({
  resource,
}: ResourceCardProps) {
  const router = useRouter();
  const pathname = usePathname();

  const [borrowing, setBorrowing] = useState(false);
  const [borrowMessage, setBorrowMessage] = useState("");
  const [borrowSuccess, setBorrowSuccess] = useState(false);
  const [showLoginButton, setShowLoginButton] = useState(false);

  const [downloading, setDownloading] = useState(false);
  const [downloadMessage, setDownloadMessage] = useState("");
  const [downloadSuccess, setDownloadSuccess] = useState(false);
  const [showDownloadLoginButton, setShowDownloadLoginButton] =
    useState(false);

  // PHYSICAL BOOK AVAILABILITY
  const isAvailable =
    resource.resourceType === "book" &&
    (resource.availableCopies ?? 0) > 0;

  const resourceLabel = getResourceLabel(resource.resourceType);

  // ONLY E-BOOKS AND JOURNALS ARE DOWNLOADABLE
  const isDownloadable =
    resource.resourceType === "ebook" ||
    resource.resourceType === "journal";

  const fileSizeLabel = formatFileSize(resource.fileSize);

  // GET AUTHENTICATED USER FROM LOCAL STORAGE
  const getStoredUser = (): StoredUser | null => {
    if (typeof window === "undefined") {
      return null;
    }

    const storedUser = localStorage.getItem("user");

    if (!storedUser) {
      return null;
    }

    try {
      const parsedUser = JSON.parse(storedUser) as StoredUser;

      const userId =
        typeof parsedUser._id === "string"
          ? parsedUser._id.trim()
          : typeof parsedUser.id === "string"
            ? parsedUser.id.trim()
            : "";

      if (!userId) {
        localStorage.removeItem("user");
        return null;
      }

      return parsedUser;
    } catch (error) {
      console.error("INVALID STORED USER:", error);
      localStorage.removeItem("user");
      return null;
    }
  };

  // LOGIN REDIRECT
  const handleLogin = () => {
    const redirectUrl = encodeURIComponent(pathname || "/opac");

    router.push(`/login?redirect=${redirectUrl}`);
  };

  // BORROW PHYSICAL BOOK
  const handleBorrow = async () => {
    if (borrowing) return;

    if (resource.resourceType !== "book") {
      setBorrowSuccess(false);
      setBorrowMessage("Only books can be borrowed.");
      setShowLoginButton(false);
      return;
    }

    if (!isAvailable) {
      setBorrowSuccess(false);
      setBorrowMessage("This book is currently unavailable.");
      setShowLoginButton(false);
      return;
    }

    setBorrowMessage("");
    setBorrowSuccess(false);
    setShowLoginButton(false);

    const parsedUser = getStoredUser();

    if (!parsedUser) {
      setBorrowSuccess(false);
      setBorrowMessage(
        "Please login to your account before requesting this book."
      );
      setShowLoginButton(true);
      return;
    }

    const userId =
      typeof parsedUser._id === "string"
        ? parsedUser._id.trim()
        : typeof parsedUser.id === "string"
          ? parsedUser.id.trim()
          : "";

    if (!userId) {
      setBorrowSuccess(false);
      setBorrowMessage(
        "Your login session has expired. Please login again."
      );
      setShowLoginButton(true);
      return;
    }

    try {
      setBorrowing(true);

      const response = await fetch("/api/borrow-request", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          userId,
          resourceId: resource._id,
        }),
      });

      const data: ApiResponse = await response.json();

      if (!response.ok) {
        setBorrowSuccess(false);
        setBorrowMessage(
          data.message || "Failed to submit borrow request."
        );

        if (response.status === 401) {
          setShowLoginButton(true);
        }

        return;
      }

      setBorrowSuccess(true);
      setBorrowMessage(
        data.message ||
          "Borrow request submitted successfully. Please wait for librarian approval."
      );

      toast.success("Borrow request submitted successfully.");
    } catch (error) {
      console.error("BORROW REQUEST ERROR:", error);

      setBorrowSuccess(false);
      setBorrowMessage(
        "Unable to submit your borrow request. Please try again."
      );

      toast.error("Unable to submit borrow request.");
    } finally {
      setBorrowing(false);
    }
  };

  // DOWNLOAD E-BOOK / JOURNAL FROM E-RESOURCES API

  // DOWNLOAD E-BOOK / JOURNAL FROM E-RESOURCES API
  const handleDownload = () => {
    if (downloading) return;

    // Validate resource ID
    if (!resource._id) {
      setDownloadSuccess(false);
      setDownloadMessage("Resource ID is missing.");
      return;
    }

    // Only e-books and journals can be downloaded
    if (!isDownloadable) {
      setDownloadSuccess(false);
      setDownloadMessage("This resource cannot be downloaded.");
      return;
    }

    // Reset previous download messages
    setDownloadMessage("");
    setDownloadSuccess(false);
    setShowDownloadLoginButton(false);

    // Check logged-in user
    const parsedUser = getStoredUser();

    if (!parsedUser) {
      setDownloadMessage(
        "Please log in to download this resource."
      );
      setShowDownloadLoginButton(true);
      return;
    }

    // Start download
    setDownloading(true);

    try {
      const downloadUrl =
        `/api/e-resources/${encodeURIComponent(resource._id)}/download`;

      // Create download link
      const link = document.createElement("a");

      link.href = downloadUrl;
      link.target = "_blank";
      link.rel = "noopener noreferrer";

      document.body.appendChild(link);
      link.click();
      link.remove();

      setDownloadMessage(
        "Your PDF download has been requested. Check your browser downloads."
      );

      // Do not claim the file has finished downloading.
      // The browser handles the actual download.
      window.setTimeout(() => {
        setDownloading(false);
      }, 2000);

    } catch (error) {
      console.error("E-RESOURCE DOWNLOAD ERROR:", error);

      setDownloadSuccess(false);
      setDownloadMessage(
        "Unable to start the download. Please try again."
      );

      setDownloading(false);

      toast.error("Unable to start PDF download.");
    }
  };

  return (
    <article className="group flex flex-col gap-6 overflow-hidden rounded-3xl border border-gray-200 bg-white p-5 shadow-sm transition hover:shadow-md sm:flex-row">

      {/* RESOURCE COVER */}
      <div className="relative h-64 w-full shrink-0 overflow-hidden rounded-2xl bg-red-50 sm:h-56 sm:w-40">
        {resource.coverImage ? (
          <Image
            src={resource.coverImage}
            alt={resource.title || "Library resource"}
            fill
            sizes="(max-width: 640px) 100vw, 160px"
            className="object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-red-50">
            <BookOpen
              size={60}
              strokeWidth={1.5}
              className="text-red-900"
            />
          </div>
        )}
      </div>

      {/* RESOURCE INFORMATION */}
      <div className="min-w-0 flex-1">

        {/* TYPE + AVAILABILITY */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-3 py-1.5 text-xs font-bold text-red-900">
            <BookMarked size={14} />
            {resourceLabel}
          </span>

          {resource.resourceType === "book" && (
            <span
              className={`rounded-full px-3 py-1.5 text-xs font-bold ${
                isAvailable
                  ? "bg-green-50 text-green-700"
                  : "bg-gray-100 text-gray-600"
              }`}
            >
              {isAvailable ? "Available" : "Unavailable"}
            </span>
          )}
        </div>

        {/* TITLE */}
        <h2 className="mt-4 line-clamp-2 text-xl font-bold leading-tight text-gray-900 transition group-hover:text-red-900 sm:text-2xl">
          {resource.title ||
            resource.courseTitle ||
            "Untitled Resource"}
        </h2>

        {/* RESOURCE DETAILS */}
        <div className="mt-5 grid gap-x-8 gap-y-3 text-sm text-gray-600 sm:grid-cols-2">

          {/* AUTHORS */}
          {Array.isArray(resource.authors) &&
            resource.authors.length > 0 && (
              <p className="flex items-start gap-2">
                <User
                  size={17}
                  className="mt-0.5 shrink-0 text-red-900"
                />
                <span>
                  {resource.authors.join(", ")}
                </span>
              </p>
            )}

          {resource.publicationYear && (
            <p className="flex items-center gap-2">
              <Calendar
                size={17}
                className="shrink-0 text-red-900"
              />
              {resource.publicationYear}
            </p>
          )}

          {resource.isbn && (
            <p>
              <span className="font-semibold text-gray-700">
                ISBN:
              </span>{" "}
              {resource.isbn}
            </p>
          )}

          {resource.issn && (
            <p>
              <span className="font-semibold text-gray-700">
                ISSN:
              </span>{" "}
              {resource.issn}
            </p>
          )}

          {resource.courseCode && (
            <p className="flex items-center gap-2">
              <FileText
                size={17}
                className="shrink-0 text-red-900"
              />
              {resource.courseCode}
            </p>
          )}

          {resource.courseTitle && (
            <p>
              <span className="font-semibold text-gray-700">
                Course:
              </span>{" "}
              {resource.courseTitle}
            </p>
          )}

          {resource.volumeNumber && (
            <p>
              <span className="font-semibold text-gray-700">
                Volume:
              </span>{" "}
              {resource.volumeNumber}
            </p>
          )}

          {resource.volume && (
            <p>
              <span className="font-semibold text-gray-700">
                Volume:
              </span>{" "}
              {resource.volume}
            </p>
          )}

          {resource.issue && (
            <p>
              <span className="font-semibold text-gray-700">
                Issue:
              </span>{" "}
              {resource.issue}
            </p>
          )}

          {resource.semester && (
            <p>
              <span className="font-semibold text-gray-700">
                Semester:
              </span>{" "}
              {resource.semester}
            </p>
          )}

          {resource.session && (
            <p>
              <span className="font-semibold text-gray-700">
                Session:
              </span>{" "}
              {resource.session}
            </p>
          )}

          {resource.college && (
            <p>
              <span className="font-semibold text-gray-700">
                College:
              </span>{" "}
              {resource.college}
            </p>
          )}

          {resource.department && (
            <p>
              <span className="font-semibold text-gray-700">
                Department:
              </span>{" "}
              {resource.department}
            </p>
          )}

          {resource.graduationYear && (
            <p>
              <span className="font-semibold text-gray-700">
                Graduation Year:
              </span>{" "}
              {resource.graduationYear}
            </p>
          )}
        </div>

        {/* DIGITAL FILE INFORMATION */}
        {isDownloadable && (
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-gray-500">

            {resource.originalFileName && (
              <p className="flex min-w-0 items-center gap-1.5">
                <FileText
                  size={15}
                  className="shrink-0 text-red-900"
                />
                <span className="max-w-56 truncate">
                  {resource.originalFileName}
                </span>
              </p>
            )}

            {fileSizeLabel && (
              <p className="flex items-center gap-1.5">
                <HardDrive
                  size={15}
                  className="shrink-0 text-red-900"
                />
                {fileSizeLabel}
              </p>
            )}

            {typeof resource.downloads === "number" && (
              <p className="flex items-center gap-1.5">
                <Download
                  size={15}
                  className="shrink-0 text-red-900"
                />
                {resource.downloads} downloads
              </p>
            )}
          </div>
        )}

        {/* BOOK AVAILABILITY */}
        {resource.resourceType === "book" && (
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <span className="text-sm text-gray-500">
              Available copies:
            </span>

            <span className="rounded-lg bg-gray-100 px-3 py-1 text-sm font-bold text-gray-700">
              {resource.availableCopies ?? 0}
            </span>
          </div>
        )}

        {/* BORROW MESSAGE */}
        {borrowMessage && (
          <div
            className={`mt-5 rounded-xl border p-4 text-sm font-medium ${
              borrowSuccess
                ? "border-green-200 bg-green-50 text-green-700"
                : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            <div className="flex items-start gap-3">
              {borrowSuccess ? (
                <CheckCircle
                  size={20}
                  className="mt-0.5 shrink-0"
                />
              ) : (
                <User
                  size={20}
                  className="mt-0.5 shrink-0"
                />
              )}

              <div className="flex-1">
                <p>{borrowMessage}</p>

                {showLoginButton && (
                  <button
                    type="button"
                    onClick={handleLogin}
                    className="mt-3 inline-flex items-center justify-center rounded-lg bg-red-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-800"
                  >
                    Login to Continue
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* DOWNLOAD MESSAGE */}
        {downloadMessage && (
          <div
            className={`mt-5 rounded-xl border p-4 text-sm font-medium ${
              downloadSuccess
                ? "border-green-200 bg-green-50 text-green-700"
                : "border-blue-200 bg-blue-50 text-blue-800"
            }`}
          >
            <div className="flex items-start gap-3">
              <FileText
                size={20}
                className="mt-0.5 shrink-0"
              />

              <div className="flex-1">
                <p>{downloadMessage}</p>

                {showDownloadLoginButton && (
                  <button
                    type="button"
                    onClick={handleLogin}
                    className="mt-3 inline-flex items-center justify-center rounded-lg bg-red-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-800"
                  >
                    Login to Download
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ACTION BUTTONS */}
        <div className="mt-6 flex flex-wrap items-center gap-3">

          {/* DOWNLOAD E-BOOK / JOURNAL */}
          {isDownloadable && (
            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-900 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-red-800 hover:shadow-md active:scale-95 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Download
                size={18}
                className={
                  downloading ? "animate-bounce" : ""
                }
              />

              {downloading
                ? "Downloading..."
                : "Download PDF"}
            </button>
          )}

          {/* BORROW PHYSICAL BOOK */}
          {resource.resourceType === "book" && (
            <button
              type="button"
              onClick={handleBorrow}
              disabled={borrowing || !isAvailable}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-900 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-red-800 hover:shadow-md active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <CheckCircle size={18} />

              {borrowing
                ? "Submitting..."
                : isAvailable
                  ? "Borrow Me"
                  : "Unavailable"}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
