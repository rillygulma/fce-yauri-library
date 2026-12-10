"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Search,
  Download,
  Printer,
  RefreshCw,
  FileText,
  BookMarked,
  Library,
  ChevronLeft,
  ChevronRight,
  Eye,
  X,
  Filter,
  AlertCircle,
} from "lucide-react";

type Resource = {
  _id: string;
  title: string;
  author?: string;
  authors?: string[];
  subject?: string;
  isbn?: string;
  publisher?: string;
  publicationYear?: string | number;
  edition?: string;
  description?: string;
  resourceType?: string;
  type?: string;
  status?: string;
  availableCopies?: number;
  totalCopies?: number;
  digitalFile?: string;
  fileUrl?: string;
  cloudinaryUrl?: string;
  url?: string;
  downloads?: number;
  category: "book" | "ebook" | "journal";
};

type Tab = "all" | "book" | "ebook" | "journal";

const ITEMS_PER_PAGE = 10;

const getArray = (data: Record<string, unknown>): Resource[] => {
  const possibleArrays = [
    data.resources,
    data.eResources,
    data.books,
    data.data,
    data.results,
  ];

  const result = possibleArrays.find(Array.isArray);

  return (result || []) as Resource[];
};

export default function LibraryResourcesPage() {
  const [resources, setResources] = useState<Resource[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState<Tab>("all");
  const [availability, setAvailability] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedResource, setSelectedResource] = useState<Resource | null>(
    null,
  );

  // ================= FETCH RESOURCES =================

  const fetchResources = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const [booksResponse, eResourcesResponse] = await Promise.all([
        fetch("/api/resources?limit=1000", {
          cache: "no-store",
        }),
        fetch("/api/e-resources?limit=1000", {
          cache: "no-store",
        }),
      ]);

      if (!booksResponse.ok) {
        throw new Error("Unable to load physical books.");
      }

      if (!eResourcesResponse.ok) {
        throw new Error("Unable to load e-books and journals.");
      }

      const [booksData, eResourcesData] = await Promise.all([
        booksResponse.json(),
        eResourcesResponse.json(),
      ]);

      const physicalResources = getArray(booksData)
        .filter((item) => {
          const type = (item.resourceType || item.type || "book").toLowerCase();

          return type === "book";
        })
        .map((item) => ({
          ...item,
          category: "book" as const,
        }));

      const digitalResources = getArray(eResourcesData)
        .map((item) => {
          const type = (item.resourceType || item.type || "").toLowerCase();

          return {
            ...item,
            category:
              type === "journal" ? ("journal" as const) : ("ebook" as const),
          };
        })
        .filter((item) => {
          const type = (item.resourceType || item.type || "").toLowerCase();

          return type === "ebook" || type === "e-book" || type === "journal";
        });

      setResources([...physicalResources, ...digitalResources]);
    } catch (err) {
      console.error("LIBRARY RESOURCES ERROR:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while loading resources.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      void fetchResources();
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, [fetchResources]);

  // ================= STATISTICS =================

  const stats = useMemo(
    () => ({
      books: resources.filter((r) => r.category === "book").length,
      ebooks: resources.filter((r) => r.category === "ebook").length,
      journals: resources.filter((r) => r.category === "journal").length,
    }),
    [resources],
  );

  // ================= FILTER RESOURCES =================

  const filteredResources = useMemo(() => {
    return resources.filter((resource) => {
      const matchesTab = activeTab === "all" || resource.category === activeTab;

      const author = [resource.author, ...(resource.authors || [])]
        .filter(Boolean)
        .join(" ");

      const searchableText = [
        resource.title,
        author,
        resource.subject,
        resource.isbn,
        resource.publisher,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      const matchesSearch = searchableText.includes(
        search.toLowerCase().trim(),
      );

      const status = resource.status?.toLowerCase();

      const matchesAvailability =
        availability === "all" ||
        (availability === "available" &&
          (status === "available" ||
            status === "published" ||
            (resource.availableCopies ?? 0) > 0)) ||
        (availability === "unavailable" &&
          (status === "unavailable" ||
            status === "draft" ||
            status === "inactive" ||
            (resource.availableCopies ?? 0) === 0));

      return matchesTab && matchesSearch && matchesAvailability;
    });
  }, [resources, activeTab, search, availability]);

  // ================= PAGINATION =================

  const totalPages = Math.max(
    1,
    Math.ceil(filteredResources.length / ITEMS_PER_PAGE),
  );

  const paginatedResources = filteredResources.slice(
    (currentPage - 1) * ITEMS_PER_PAGE,
    currentPage * ITEMS_PER_PAGE,
  );

  // ================= DOWNLOAD =================

  const handleDownload = (resource: Resource) => {
    const fileUrl =
      resource.digitalFile ||
      resource.fileUrl ||
      resource.cloudinaryUrl ||
      resource.url;

    if (!fileUrl) {
      alert("No downloadable file is available for this resource.");
      return;
    }

    window.open(fileUrl, "_blank", "noopener,noreferrer");
  };

  // ================= PRINT =================

  // ================= DOWNLOAD E-RESOURCES PDF =================

  
const handleDownloadList = async () => {
  try {
    if (resources.length === 0) {
      alert("No library resources available to download.");
      return;
    }

    const { jsPDF } = await import("jspdf");
    const autoTable = (await import("jspdf-autotable")).default;

    const doc = new jsPDF({
      orientation: "landscape",
      unit: "mm",
      format: "a4",
    });

    // Include ALL resources from both APIs
    const allResources = resources;

    const totalBooks = allResources.filter(
      (r) => r.category === "book"
    ).length;

    const totalEbooks = allResources.filter(
      (r) => r.category === "ebook"
    ).length;

    const totalJournals = allResources.filter(
      (r) => r.category === "journal"
    ).length;

    // HEADER
    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);

    doc.text("FCE (T), YAURI LIBRARY", 148, 18, {
      align: "center",
    });

    doc.setFontSize(13);

    doc.text("COMPLETE LIBRARY RESOURCE CATALOGUE", 148, 27, {
      align: "center",
    });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);

    doc.text(
      `Generated: ${new Date().toLocaleDateString("en-NG")}`,
      14,
      38
    );

    doc.text(
      `Total Resources: ${allResources.length}`,
      14,
      45
    );

    doc.text(`Physical Books: ${totalBooks}`, 90, 45);
    doc.text(`E-Books: ${totalEbooks}`, 155, 45);
    doc.text(`Journals: ${totalJournals}`, 220, 45);

    // RESOURCE TABLE
    autoTable(doc, {
      startY: 52,

      head: [[
        "S/N",
        "Resource Title",
        "Author",
        "Category",
        "Subject",
        "Publisher",
        "Year",
        "Availability",
      ]],

      body: allResources.map((resource, index) => {
        const status = resource.status?.toLowerCase();

        const isAvailable =
          status === "available" ||
          status === "published" ||
          (resource.availableCopies ?? 0) > 0;

        return [
          index + 1,
          resource.title || "Not specified",
          getAuthor(resource),
          getCategoryLabel(resource.category),
          resource.subject || "Not specified",
          resource.publisher || "Not specified",
          resource.publicationYear || "Not specified",
          isAvailable ? "Available" : "Unavailable",
        ];
      }),

      theme: "grid",

      headStyles: {
        fillColor: [127, 29, 29],
        textColor: 255,
        fontStyle: "bold",
        halign: "center",
      },

      styles: {
        fontSize: 8,
        cellPadding: 3,
        overflow: "linebreak",
      },

      columnStyles: {
        0: { cellWidth: 12 },
        1: { cellWidth: 55 },
        2: { cellWidth: 35 },
        3: { cellWidth: 25 },
        4: { cellWidth: 35 },
        5: { cellWidth: 40 },
        6: { cellWidth: 20 },
        7: { cellWidth: 30 },
      },

      margin: {
        left: 10,
        right: 10,
        bottom: 15,
      },

      didDrawPage: () => {
        doc.setFontSize(8);

        doc.text(
          `FCE (T), Yauri Library | Page ${doc.getNumberOfPages()}`,
          148,
          202,
          { align: "center" }
        );
      },
    });

    // DOWNLOAD PDF
    doc.save(
      `FCE-Yauri-Library-Catalogue-${new Date()
        .toISOString()
        .slice(0, 10)}.pdf`
    );

  } catch (error) {
    console.error("PDF DOWNLOAD ERROR:", error);
    alert("Unable to generate catalogue PDF. Please try again.");
  }
};


  const getCategoryLabel = (category: string) => {
    switch (category) {
      case "book":
        return "Physical Book";
      case "ebook":
        return "E-Book";
      case "journal":
        return "Journal";
      default:
        return category;
    }
  };

  const getAuthor = (resource: Resource) =>
    [resource.author, ...(resource.authors || [])].filter(Boolean).join(", ") ||
    "Not specified";

  const getFileUrl = (resource: Resource) =>
    resource.digitalFile ||
    resource.fileUrl ||
    resource.cloudinaryUrl ||
    resource.url;

  return (
    <div className="min-h-screen bg-gray-50 p-4 sm:p-6 lg:p-8">
      {/* HEADER */}
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div>
          <div className="flex items-center gap-3">
            <div className="rounded-2xl bg-red-100 p-3 text-red-900">
              <Library className="h-7 w-7" />
            </div>

            <div>
              <h1 className="text-2xl font-bold text-red-950 sm:text-3xl">
                Library Resources
              </h1>
              <p className="mt-1 text-sm text-gray-500">
                Manage and access books, e-books and journals.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            onClick={fetchResources}
            disabled={loading}
            className="flex items-center gap-2 rounded-xl border bg-white px-4 py-3 text-sm font-semibold text-gray-700 shadow-sm hover:bg-gray-100 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>

          <button
            onClick={handleDownloadList}
            disabled={loading}
            className="flex items-center gap-2 rounded-xl bg-red-900 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            Download List
          </button>
        </div>
      </div>

      {/* STATISTICS */}
      <div className="mb-8 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3 print:hidden">
        <div className="rounded-2xl border bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Total Books</p>
              <h2 className="mt-2 text-3xl font-bold text-gray-900">
                {stats.books.toLocaleString()}
              </h2>
            </div>
            <div className="rounded-xl bg-blue-100 p-4 text-blue-700">
              <BookOpen className="h-7 w-7" />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Total E-Books</p>
              <h2 className="mt-2 text-3xl font-bold text-gray-900">
                {stats.ebooks.toLocaleString()}
              </h2>
            </div>
            <div className="rounded-xl bg-green-100 p-4 text-green-700">
              <BookMarked className="h-7 w-7" />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Total Journals</p>
              <h2 className="mt-2 text-3xl font-bold text-gray-900">
                {stats.journals.toLocaleString()}
              </h2>
            </div>
            <div className="rounded-xl bg-purple-100 p-4 text-purple-700">
              <FileText className="h-7 w-7" />
            </div>
          </div>
        </div>
      </div>

      {/* SEARCH AND FILTER */}
      <div className="mb-6 rounded-2xl border bg-white p-5 shadow-sm print:hidden">
        <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-md">
            <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" />

            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, author, ISBN or subject..."
              className="w-full rounded-xl border bg-gray-50 py-3 pl-12 pr-4 text-sm outline-none focus:border-red-900 focus:ring-2 focus:ring-red-100"
            />
          </div>

          <div className="flex items-center gap-2">
            <Filter className="h-5 w-5 text-gray-500" />

            <select
              value={availability}
              onChange={(e) => setAvailability(e.target.value)}
              className="rounded-xl border bg-gray-50 px-4 py-3 text-sm outline-none focus:border-red-900"
            >
              <option value="all">All Availability</option>
              <option value="available">Available</option>
              <option value="unavailable">Unavailable</option>
            </select>
          </div>
        </div>

        {/* TABS */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: "all", label: "All Resources" },
            { id: "book", label: "Books" },
            { id: "ebook", label: "E-Books" },
            { id: "journal", label: "Journals" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as Tab)}
              className={`rounded-xl px-5 py-2.5 text-sm font-semibold transition ${
                activeTab === tab.id
                  ? "bg-red-900 text-white"
                  : "bg-gray-100 text-gray-600 hover:bg-red-50 hover:text-red-900"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* ERROR */}
      {error && (
        <div className="mb-6 flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-700 print:hidden">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <p className="text-sm">{error}</p>
        </div>
      )}

      {/* RESOURCE TABLE */}
      <div className="overflow-hidden rounded-2xl border bg-white shadow-sm print:hidden">
        <div className="flex flex-col gap-2 border-b p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-gray-900">
              Resource Catalogue
            </h2>
            <p className="text-sm text-gray-500">
              {filteredResources.length.toLocaleString()} resources found
            </p>
          </div>
          <span className="text-xs text-gray-400 print:hidden">
            Page {currentPage} of {totalPages}
          </span>
        </div>

        {loading ? (
          <div className="space-y-4 p-6">
            {[1, 2, 3, 4, 5].map((item) => (
              <div
                key={item}
                className="h-16 animate-pulse rounded-xl bg-gray-100"
              />
            ))}
          </div>
        ) : filteredResources.length === 0 ? (
          <div className="px-6 py-20 text-center">
            <BookOpen className="mx-auto h-12 w-12 text-gray-300" />
            <h3 className="mt-4 text-lg font-semibold text-gray-800">
              No resources found
            </h3>
            <p className="mt-2 text-sm text-gray-500">
              Try changing your search or filters.
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-left">
                <thead className="bg-gray-50">
                  <tr className="border-b">
                    <th className="px-5 py-4 text-xs font-bold uppercase text-gray-500">
                      Resource
                    </th>
                    <th className="px-5 py-4 text-xs font-bold uppercase text-gray-500">
                      Author
                    </th>
                    <th className="px-5 py-4 text-xs font-bold uppercase text-gray-500">
                      Category
                    </th>
                    <th className="px-5 py-4 text-xs font-bold uppercase text-gray-500">
                      Publisher / Year
                    </th>
                    <th className="px-5 py-4 text-xs font-bold uppercase text-gray-500">
                      Availability
                    </th>
                    <th className="px-5 py-4 text-center text-xs font-bold uppercase text-gray-500 print:hidden">
                      Actions
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100">
                  {paginatedResources.map((resource) => {
                    const isDigital = resource.category !== "book";
                    const status = resource.status?.toLowerCase();
                    const isAvailable =
                      status === "available" ||
                      status === "published" ||
                      (resource.availableCopies ?? 0) > 0;

                    return (
                      <tr
                        key={resource._id}
                        className="transition hover:bg-gray-50"
                      >
                        <td className="px-5 py-5">
                          <div className="flex items-center gap-3">
                            <div className="rounded-xl bg-red-50 p-3 text-red-900">
                              {resource.category === "journal" ? (
                                <FileText className="h-5 w-5" />
                              ) : (
                                <BookOpen className="h-5 w-5" />
                              )}
                            </div>

                            <div className="max-w-xs">
                              <p className="font-semibold text-gray-900">
                                {resource.title}
                              </p>
                              <p className="mt-1 text-xs text-gray-400">
                                ISBN: {resource.isbn || "N/A"}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="px-5 py-5 text-sm text-gray-600">
                          {getAuthor(resource)}
                        </td>

                        <td className="px-5 py-5">
                          <span className="rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700">
                            {getCategoryLabel(resource.category)}
                          </span>
                        </td>

                        <td className="px-5 py-5 text-sm text-gray-600">
                          <p>{resource.publisher || "N/A"}</p>
                          <p className="mt-1 text-xs text-gray-400">
                            {resource.publicationYear || "N/A"}
                          </p>
                        </td>

                        <td className="px-5 py-5">
                          <span
                            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                              isAvailable
                                ? "bg-green-50 text-green-700"
                                : "bg-red-50 text-red-700"
                            }`}
                          >
                            {isAvailable ? "Available" : "Unavailable"}
                          </span>
                        </td>

                        <td className="px-5 py-5 print:hidden">
                          <div className="flex items-center justify-center gap-2">
                            <button
                              onClick={() => setSelectedResource(resource)}
                              title="View details"
                              className="rounded-lg bg-blue-50 p-2.5 text-blue-700 hover:bg-blue-100"
                            >
                              <Eye className="h-4 w-4" />
                            </button>

                            {isDigital && getFileUrl(resource) && (
                              <button
                                onClick={() => handleDownload(resource)}
                                title="Download resource"
                                className="rounded-lg bg-green-50 p-2.5 text-green-700 hover:bg-green-100"
                              >
                                <Download className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* PAGINATION */}
            <div className="flex flex-col gap-4 border-t p-5 sm:flex-row sm:items-center sm:justify-between print:hidden">
              <p className="text-sm text-gray-500">
                Showing{" "}
                {filteredResources.length === 0
                  ? 0
                  : (currentPage - 1) * ITEMS_PER_PAGE + 1}{" "}
                to{" "}
                {Math.min(
                  currentPage * ITEMS_PER_PAGE,
                  filteredResources.length,
                )}{" "}
                of {filteredResources.length} resources
              </p>

              <div className="flex items-center gap-2">
                <button
                  disabled={currentPage === 1}
                  onClick={() =>
                    setCurrentPage((prev) => Math.max(1, prev - 1))
                  }
                  className="rounded-lg border p-2 text-gray-600 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>

                <span className="px-3 text-sm font-semibold text-gray-700">
                  {currentPage} / {totalPages}
                </span>

                <button
                  disabled={currentPage === totalPages}
                  onClick={() =>
                    setCurrentPage((prev) => Math.min(totalPages, prev + 1))
                  }
                  className="rounded-lg border p-2 text-gray-600 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* PRINT / PDF CATALOGUE */}
      <section className="print-only">
        <header className="mb-6 border-b-2 border-gray-800 pb-4 text-center">
          <h1 className="text-2xl font-bold uppercase tracking-wide">
            FCE (T), Yauri Library
          </h1>
          <p className="mt-1 text-sm font-semibold">
            Library Resource Catalogue
          </p>
          <p className="mt-1 text-xs text-gray-600">
            Generated: {new Date().toLocaleDateString()}
          </p>
        </header>

        <div className="mb-5 grid grid-cols-3 gap-3">
          <div className="border border-gray-400 p-3 text-center">
            <p className="text-xs font-semibold uppercase">Total Books</p>
            <p className="mt-1 text-xl font-bold">
              {stats.books.toLocaleString()}
            </p>
          </div>
          <div className="border border-gray-400 p-3 text-center">
            <p className="text-xs font-semibold uppercase">Total E-Books</p>
            <p className="mt-1 text-xl font-bold">
              {stats.ebooks.toLocaleString()}
            </p>
          </div>
          <div className="border border-gray-400 p-3 text-center">
            <p className="text-xs font-semibold uppercase">Total Journals</p>
            <p className="mt-1 text-xl font-bold">
              {stats.journals.toLocaleString()}
            </p>
          </div>
        </div>

        <div className="mb-3 text-sm">
          <strong>Catalogue entries:</strong>{" "}
          {filteredResources.length.toLocaleString()}
        </div>

        <table className="pdf-catalogue-table w-full text-left">
          <thead>
            <tr>
              <th> S/N </th>
              <th>Resource Title</th>
              <th>Author</th>
              <th>Category</th>
              <th>Subject</th>
              <th>Publisher</th>
              <th>Publication Year</th>
              <th>Availability</th>
            </tr>
          </thead>
          <tbody>
            {filteredResources.map((resource, index) => {
              const status = resource.status?.toLowerCase();
              const isAvailable =
                status === "available" ||
                status === "published" ||
                (resource.availableCopies ?? 0) > 0;

              return (
                <tr key={resource._id}>
                  <td>{index + 1}</td>
                  <td>{resource.title || "Not specified"}</td>
                  <td>{getAuthor(resource)}</td>
                  <td>{getCategoryLabel(resource.category)}</td>
                  <td>{resource.subject || "Not specified"}</td>
                  <td>{resource.publisher || "Not specified"}</td>
                  <td>{resource.publicationYear || "Not specified"}</td>
                  <td>{isAvailable ? "Available" : "Unavailable"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {filteredResources.length === 0 && (
          <p className="py-8 text-center text-sm">No resources found.</p>
        )}
      </section>

      {/* RESOURCE DETAILS MODAL */}
      {selectedResource && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/50 p-4 print:hidden">
          <div className="my-auto w-full max-w-2xl rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b p-5">
              <div>
                <h2 className="text-xl font-bold text-red-950">
                  Resource Details
                </h2>
                <p className="text-sm text-gray-500">
                  Full catalogue information
                </p>
              </div>

              <button
                onClick={() => setSelectedResource(null)}
                className="rounded-lg p-2 hover:bg-gray-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="max-h-[70vh] space-y-5 overflow-y-auto p-6">
              <div>
                <span className="text-xs font-semibold uppercase text-red-900">
                  {getCategoryLabel(selectedResource.category)}
                </span>
                <h3 className="mt-2 text-2xl font-bold text-gray-900">
                  {selectedResource.title}
                </h3>
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                {[
                  ["Author", getAuthor(selectedResource)],
                  ["ISBN", selectedResource.isbn],
                  ["Subject", selectedResource.subject],
                  ["Publisher", selectedResource.publisher],
                  ["Publication Year", selectedResource.publicationYear],
                  ["Edition", selectedResource.edition],
                  ["Status", selectedResource.status],
                  ["Total Copies", selectedResource.totalCopies],
                  ["Available Copies", selectedResource.availableCopies],
                  ["Downloads", selectedResource.downloads],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-xl bg-gray-50 p-4">
                    <p className="text-xs font-medium text-gray-500">{label}</p>
                    <p className="mt-1 font-semibold text-gray-900">
                      {value ?? "Not specified"}
                    </p>
                  </div>
                ))}
              </div>

              {selectedResource.description && (
                <div>
                  <h4 className="mb-2 font-semibold text-gray-800">
                    Description
                  </h4>
                  <p className="text-sm leading-7 text-gray-600">
                    {selectedResource.description}
                  </p>
                </div>
              )}

              {selectedResource.category !== "book" &&
                getFileUrl(selectedResource) && (
                  <button
                    onClick={() => handleDownload(selectedResource)}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-900 px-5 py-3 font-semibold text-white hover:bg-red-800"
                  >
                    <Download className="h-5 w-5" />
                    Download Resource
                  </button>
                )}
            </div>
          </div>
        </div>
      )}

      {/* PRINT STYLES */}
      <style jsx global>{`
        .print-only {
          display: none;
        }

        @media print {
          .print-only {
            display: block !important;
            color: #000 !important;
          }

          .pdf-catalogue-table {
            width: 100% !important;
            border-collapse: collapse !important;
            table-layout: auto !important;
          }

          .pdf-catalogue-table thead {
            display: table-header-group;
          }

          .pdf-catalogue-table tr {
            break-inside: avoid;
          }

          .pdf-catalogue-table th,
          .pdf-catalogue-table td {
            border: 1px solid #777 !important;
            padding: 6px !important;
            color: #000 !important;
            font-size: 9px !important;
            vertical-align: top;
            overflow-wrap: anywhere;
          }

          .pdf-catalogue-table th {
            background: #eee !important;
            font-weight: 700 !important;
          }

          @page {
            size: landscape;
            margin: 15mm 12mm 18mm;
            @bottom-right {
              content: "Page " counter(page) " of " counter(pages);
              font-size: 9px;
              color: #444;
            }
          }

          body {
            background: white !important;
          }

          body * {
            visibility: hidden;
          }

          .min-h-screen,
          .min-h-screen * {
            visibility: visible;
          }

          .min-h-screen {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            padding: 0 !important;
            background: white !important;
          }

          .print\\:hidden {
            display: none !important;
          }

          table {
            width: 100% !important;
            border-collapse: collapse !important;
          }

          thead {
            display: table-header-group;
          }

          tr {
            break-inside: avoid;
          }

          th,
          td {
            border: 1px solid #ddd !important;
            padding: 8px !important;
            color: black !important;
            font-size: 10px !important;
          }

          .overflow-hidden,
          .overflow-x-auto {
            overflow: visible !important;
          }

          .shadow-sm {
            box-shadow: none !important;
          }
        }
      `}</style>
    </div>
  );
}
