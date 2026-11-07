
"use client";

import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from "react";

import {
  BookOpen,
  FileText,
  LoaderCircle,
  Search,
  Trash2,
  Upload,
  Pencil,
  X,
  Download,
  Save,
} from "lucide-react";

import { toast } from "react-hot-toast";

type EResource = {
  _id: string;
  title: string;
  type: "ebook" | "journal";
  author: string;
  subject: string;
  department: string;
  description: string;
  publisher: string;
  publicationYear?: number;
  isbn: string;
  volume: string;
  issue: string;
  keywords: string[];
  status: "draft" | "published";
  downloads: number;
  fileSize: number;
  originalFileName: string;
  createdAt: string;
};

type FormState = {
  title: string;
  type: "ebook" | "journal";
  author: string;
  subject: string;
  department: string;
  description: string;
  publisher: string;
  publicationYear: string;
  isbn: string;
  volume: string;
  issue: string;
  keywords: string;
  status: "draft" | "published";
};

const initialForm: FormState = {
  title: "",
  type: "ebook",
  author: "",
  subject: "",
  department: "",
  description: "",
  publisher: "",
  publicationYear: "",
  isbn: "",
  volume: "",
  issue: "",
  keywords: "",
  status: "published",
};

const MAX_FILE_SIZE = 25 * 1024 * 1024;

export default function EResourcesAdminPage() {
  const [resources, setResources] = useState<EResource[]>([]);

  const [form, setForm] = useState<FormState>(initialForm);

  const [pdf, setPdf] = useState<File | null>(null);

  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(true);

  const [uploading, setUploading] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);

  const [processingId, setProcessingId] = useState<string | null>(null);

  // GET ALL RESOURCES INCLUDING DRAFTS
  const fetchResources = useCallback(async () => {
    setLoading(true);

    try {
      const params = new URLSearchParams({
        query: search,
        limit: "100",
        includeDrafts: "true",
      });

      const response = await fetch(
        `/api/e-resources?${params.toString()}`,
        {
          cache: "no-store",
          credentials: "include",
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to load resources."
        );
      }

      setResources(data.resources || []);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Failed to load resources."
      );
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchResources();
    }, 250);

    return () => clearTimeout(timer);
  }, [fetchResources]);

  // UPDATE FORM FIELDS
  function updateField<K extends keyof FormState>(
    field: K,
    value: FormState[K]
  ) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  // RESET FORM
  function resetForm() {
    setForm(initialForm);
    setPdf(null);
    setEditingId(null);

    const fileInput = document.getElementById(
      "resource-pdf"
    ) as HTMLInputElement | null;

    if (fileInput) {
      fileInput.value = "";
    }
  }

  // VALIDATE PDF
  function validatePdf(file: File): boolean {
    if (
      file.type !== "application/pdf" &&
      !file.name.toLowerCase().endsWith(".pdf")
    ) {
      toast.error("Only PDF files are allowed.");
      return false;
    }

    if (file.size > MAX_FILE_SIZE) {
      toast.error("PDF file cannot exceed 25 MB.");
      return false;
    }

    return true;
  }

  // CREATE OR UPDATE RESOURCE
  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!form.title.trim()) {
      toast.error("Resource title is required.");
      return;
    }

    if (!editingId && !pdf) {
      toast.error("Please select a PDF file.");
      return;
    }

    if (pdf && !validatePdf(pdf)) {
      return;
    }

    const body = new FormData();

    body.append("title", form.title.trim());
    body.append("type", form.type);
    body.append("author", form.author);
    body.append("subject", form.subject);
    body.append("department", form.department);
    body.append("description", form.description);
    body.append("publisher", form.publisher);
    body.append("isbn", form.isbn);
    body.append("volume", form.volume);
    body.append("issue", form.issue);
    body.append("keywords", form.keywords);
    body.append("status", form.status);

    if (form.publicationYear.trim()) {
      body.append("publicationYear", form.publicationYear);
    }

    // IMPORTANT: API EXPECTS "file", NOT "pdf".
    if (pdf) {
      body.append("file", pdf);
    }

    setUploading(true);

    try {
      const isEditing = Boolean(editingId);

      const response = await fetch(
        isEditing
          ? `/api/e-resources/${editingId}`
          : "/api/e-resources",
        {
          method: isEditing ? "PATCH" : "POST",
          credentials: "include",
          body,
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message ||
            (isEditing ? "Update failed." : "Upload failed.")
        );
      }

      toast.success(
        isEditing
          ? "Resource updated successfully."
          : "E-Resource uploaded successfully."
      );

      resetForm();

      await fetchResources();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Something went wrong."
      );
    } finally {
      setUploading(false);
    }
  }

  // LOAD RESOURCE INTO EDIT FORM
  function editResource(resource: EResource) {
    setEditingId(resource._id);

    setForm({
      title: resource.title,
      type: resource.type,
      author: resource.author || "",
      subject: resource.subject || "",
      department: resource.department || "",
      description: resource.description || "",
      publisher: resource.publisher || "",
      publicationYear: resource.publicationYear
        ? String(resource.publicationYear)
        : "",
      isbn: resource.isbn || "",
      volume: resource.volume || "",
      issue: resource.issue || "",
      keywords: resource.keywords?.join(", ") || "",
      status: resource.status,
    });

    setPdf(null);

    const fileInput = document.getElementById(
      "resource-pdf"
    ) as HTMLInputElement | null;

    if (fileInput) {
      fileInput.value = "";
    }

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }

  // CHANGE PUBLICATION STATUS
  async function changeStatus(
    resource: EResource,
    status: "draft" | "published"
  ) {
    setProcessingId(resource._id);

    try {
      // PATCH ROUTE EXPECTS FORMDATA.
      const body = new FormData();

      body.append("status", status);

      const response = await fetch(
        `/api/e-resources/${resource._id}`,
        {
          method: "PATCH",
          credentials: "include",
          body,
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to update publication status."
        );
      }

      toast.success("Publication status updated.");

      await fetchResources();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Status update failed."
      );
    } finally {
      setProcessingId(null);
    }
  }

  // DELETE RESOURCE
  async function deleteResource(resource: EResource) {
    const confirmed = window.confirm(
      `Delete "${resource.title}" permanently? This will also delete its PDF.`
    );

    if (!confirmed) return;

    setProcessingId(resource._id);

    try {
      const response = await fetch(
        `/api/e-resources/${resource._id}`,
        {
          method: "DELETE",
          credentials: "include",
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Delete failed."
        );
      }

      toast.success("E-Resource deleted successfully.");

      if (editingId === resource._id) {
        resetForm();
      }

      await fetchResources();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Failed to delete resource."
      );
    } finally {
      setProcessingId(null);
    }
  }

  // DOWNLOAD RESOURCE
  async function downloadResource(resource: EResource) {
    setProcessingId(resource._id);

    try {
      const response = await fetch(
        `/api/e-resources/${resource._id}/download`,
        {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        }
      );

      if (!response.ok) {
        const data = await response.json();

        throw new Error(
          data.message || "Unable to download PDF."
        );
      }

      const blob = await response.blob();

      const url = window.URL.createObjectURL(blob);

      const link = document.createElement("a");

      link.href = url;

      link.download =
        resource.originalFileName ||
        `${resource.title}.pdf`;

      document.body.appendChild(link);

      link.click();

      link.remove();

      window.URL.revokeObjectURL(url);

      toast.success("Download started.");

      await fetchResources();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Download failed."
      );
    } finally {
      setProcessingId(null);
    }
  }

  const inputClass =
    "w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-red-800 focus:ring-2 focus:ring-red-100";

  return (
    <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">

      {/* PAGE HEADER */}
      <header>
        <p className="text-sm font-semibold uppercase tracking-wider text-red-800">
          FCE (T), Yauri Library
        </p>

        <h1 className="mt-2 text-3xl font-bold text-gray-900">
          E-Resources Management
        </h1>

        <p className="mt-2 text-gray-600">
          Upload, organize, edit and manage electronic books and journals.
        </p>
      </header>

      {/* ADD / EDIT FORM */}
      <section
        id="resource-form"
        className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-7"
      >
        <div className="mb-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-red-50 p-3 text-red-800">
              {editingId ? (
                <Pencil size={22} />
              ) : (
                <Upload size={22} />
              )}
            </div>

            <div>
              <h2 className="text-xl font-semibold text-gray-900">
                {editingId
                  ? "Edit library resource"
                  : "Upload a new resource"}
              </h2>

              <p className="text-sm text-gray-500">
                PDF only, maximum 25 MB.
              </p>
            </div>
          </div>

          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm hover:bg-gray-50"
            >
              <X size={16} />
              Cancel
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">

          <div className="grid gap-5 md:grid-cols-2">

            {/* TITLE */}
            <label className="space-y-2">
              <span className="text-sm font-medium">
                Title *
              </span>

              <input
                required
                maxLength={200}
                className={inputClass}
                value={form.title}
                onChange={(e) =>
                  updateField("title", e.target.value)
                }
                placeholder="Enter resource title"
              />
            </label>

            {/* TYPE */}
            <label className="space-y-2">
              <span className="text-sm font-medium">
                Resource type *
              </span>

              <select
                className={inputClass}
                value={form.type}
                onChange={(e) =>
                  updateField(
                    "type",
                    e.target.value as FormState["type"]
                  )
                }
              >
                <option value="ebook">E-book</option>
                <option value="journal">Journal</option>
              </select>
            </label>

            {/* AUTHOR */}
            <label className="space-y-2">
              <span className="text-sm font-medium">Author</span>

              <input
                maxLength={200}
                className={inputClass}
                value={form.author}
                onChange={(e) =>
                  updateField("author", e.target.value)
                }
              />
            </label>

            {/* SUBJECT */}
            <label className="space-y-2">
              <span className="text-sm font-medium">Subject</span>

              <input
                maxLength={120}
                className={inputClass}
                value={form.subject}
                onChange={(e) =>
                  updateField("subject", e.target.value)
                }
              />
            </label>

            {/* DEPARTMENT */}
            <label className="space-y-2">
              <span className="text-sm font-medium">Department</span>

              <input
                maxLength={120}
                className={inputClass}
                value={form.department}
                onChange={(e) =>
                  updateField("department", e.target.value)
                }
              />
            </label>

            {/* PUBLISHER */}
            <label className="space-y-2">
              <span className="text-sm font-medium">Publisher</span>

              <input
                maxLength={200}
                className={inputClass}
                value={form.publisher}
                onChange={(e) =>
                  updateField("publisher", e.target.value)
                }
              />
            </label>

            {/* PUBLICATION YEAR */}
            <label className="space-y-2">
              <span className="text-sm font-medium">
                Publication year
              </span>

              <input
                type="number"
                min={1000}
                max={2100}
                className={inputClass}
                value={form.publicationYear}
                onChange={(e) =>
                  updateField("publicationYear", e.target.value)
                }
              />
            </label>

            {/* ISBN */}
            <label className="space-y-2">
              <span className="text-sm font-medium">ISBN</span>

              <input
                maxLength={40}
                className={inputClass}
                value={form.isbn}
                onChange={(e) =>
                  updateField("isbn", e.target.value)
                }
              />
            </label>

            {/* VOLUME */}
            <label className="space-y-2">
              <span className="text-sm font-medium">Volume</span>

              <input
                maxLength={40}
                className={inputClass}
                value={form.volume}
                onChange={(e) =>
                  updateField("volume", e.target.value)
                }
              />
            </label>

            {/* ISSUE */}
            <label className="space-y-2">
              <span className="text-sm font-medium">Issue</span>

              <input
                maxLength={40}
                className={inputClass}
                value={form.issue}
                onChange={(e) =>
                  updateField("issue", e.target.value)
                }
              />
            </label>

          </div>

          {/* DESCRIPTION */}
          <label className="block space-y-2">
            <span className="text-sm font-medium">
              Description
            </span>

            <textarea
              rows={4}
              maxLength={3000}
              className={inputClass}
              value={form.description}
              onChange={(e) =>
                updateField("description", e.target.value)
              }
              placeholder="Enter resource description..."
            />
          </label>

          {/* KEYWORDS */}
          <label className="block space-y-2">
            <span className="text-sm font-medium">Keywords</span>

            <input
              className={inputClass}
              value={form.keywords}
              onChange={(e) =>
                updateField("keywords", e.target.value)
              }
              placeholder="Computer science, networking, programming"
            />

            <span className="text-xs text-gray-500">
              Separate keywords with commas.
            </span>
          </label>

          <div className="grid gap-5 md:grid-cols-2">

            {/* STATUS */}
            <label className="block space-y-2">
              <span className="text-sm font-medium">
                Publication status
              </span>

              <select
                className={inputClass}
                value={form.status}
                onChange={(e) =>
                  updateField(
                    "status",
                    e.target.value as FormState["status"]
                  )
                }
              >
                <option value="published">Published</option>
                <option value="draft">Draft</option>
              </select>
            </label>

            {/* PDF */}
            <label className="block space-y-2">
              <span className="text-sm font-medium">
                PDF file {editingId ? "(Optional)" : "*"}
              </span>

              <input
                id="resource-pdf"
                type="file"
                accept=".pdf,application/pdf"
                required={!editingId}
                className={inputClass}
                onChange={(e) => {
                  const selectedFile = e.target.files?.[0];

                  if (selectedFile && validatePdf(selectedFile)) {
                    setPdf(selectedFile);
                  } else {
                    setPdf(null);
                    e.target.value = "";
                  }
                }}
              />

              {pdf ? (
                <span className="block text-xs text-green-700">
                  {pdf.name} ·{" "}
                  {(pdf.size / (1024 * 1024)).toFixed(2)} MB
                </span>
              ) : editingId ? (
                <span className="block text-xs text-gray-500">
                  Leave empty to keep the existing PDF.
                </span>
              ) : null}
            </label>

          </div>

          {/* SUBMIT */}
          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={uploading}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-red-900 px-5 py-3 font-semibold text-white transition hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {uploading ? (
                <LoaderCircle
                  className="animate-spin"
                  size={18}
                />
              ) : editingId ? (
                <Save size={18} />
              ) : (
                <Upload size={18} />
              )}

              {uploading
                ? editingId
                  ? "Updating resource..."
                  : "Uploading PDF..."
                : editingId
                  ? "Save Changes"
                  : "Upload E-Resource"}
            </button>

            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                disabled={uploading}
                className="rounded-lg border border-gray-300 px-5 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
            )}
          </div>

        </form>
      </section>

      {/* RESOURCE LIBRARY */}
      <section className="space-y-4">

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">

          <div>
            <h2 className="text-xl font-bold text-gray-900">
              Resource library
            </h2>

            <p className="text-sm text-gray-500">
              Manage published resources and drafts.
            </p>
          </div>

          {/* SEARCH */}
          <div className="relative sm:w-80">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />

            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search resources..."
              className={`${inputClass} pl-10`}
            />
          </div>

        </div>

        {/* LOADING */}
        {loading ? (
          <div className="flex justify-center py-12">
            <LoaderCircle
              className="animate-spin text-red-900"
              size={28}
            />
          </div>
        ) : resources.length === 0 ? (
          <div className="rounded-xl border border-dashed p-10 text-center text-gray-500">
            No resources found.
          </div>
        ) : (

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">

            {resources.map((resource) => (
              <article
                key={resource._id}
                className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm"
              >

                {/* RESOURCE HEADER */}
                <div className="flex items-start justify-between gap-3">

                  <div className="rounded-lg bg-red-50 p-3 text-red-800">
                    {resource.type === "ebook" ? (
                      <BookOpen size={22} />
                    ) : (
                      <FileText size={22} />
                    )}
                  </div>

                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      resource.status === "published"
                        ? "bg-green-100 text-green-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {resource.status}
                  </span>

                </div>

                {/* DETAILS */}
                <h3 className="mt-4 font-semibold text-gray-900">
                  {resource.title}
                </h3>

                <p className="mt-1 text-sm text-gray-500">
                  {resource.author || "Unknown author"}
                </p>

                <p className="mt-2 text-sm text-gray-600">
                  {resource.subject || "Uncategorized"}
                </p>

                <div className="mt-3 flex flex-wrap gap-3 text-xs text-gray-500">
                  <span>
                    {resource.type === "ebook" ? "E-book" : "Journal"}
                  </span>

                  <span>
                    {resource.downloads || 0} downloads
                  </span>

                  <span>
                    {resource.fileSize
                      ? `${(resource.fileSize / (1024 * 1024)).toFixed(2)} MB`
                      : "PDF"}
                  </span>
                </div>

                {/* ACTIONS */}
                <div className="mt-5 flex flex-wrap gap-2">

                  {/* EDIT */}
                  <button
                    type="button"
                    onClick={() => editResource(resource)}
                    disabled={processingId === resource._id || uploading}
                    className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium hover:bg-gray-50 disabled:opacity-50"
                  >
                    <Pencil size={15} />
                    Edit
                  </button>

                  {/* DOWNLOAD */}
                  {resource.status === "published" && (
                    <button
                      type="button"
                      onClick={() => void downloadResource(resource)}
                      disabled={processingId === resource._id}
                      className="inline-flex items-center gap-2 rounded-lg border border-blue-200 px-3 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-50"
                    >
                      {processingId === resource._id ? (
                        <LoaderCircle
                          size={15}
                          className="animate-spin"
                        />
                      ) : (
                        <Download size={15} />
                      )}
                      Download
                    </button>
                  )}

                  {/* PUBLISH / UNPUBLISH */}
                  <button
                    type="button"
                    onClick={() =>
                      void changeStatus(
                        resource,
                        resource.status === "published"
                          ? "draft"
                          : "published"
                      )
                    }
                    disabled={processingId === resource._id}
                    className="rounded-lg border px-3 py-2 text-sm font-medium hover:bg-gray-50 disabled:opacity-50"
                  >
                    {resource.status === "published"
                      ? "Unpublish"
                      : "Publish"}
                  </button>

                  {/* DELETE */}
                  <button
                    type="button"
                    onClick={() => void deleteResource(resource)}
                    disabled={processingId === resource._id}
                    className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                  >
                    <Trash2 size={15} />
                    Delete
                  </button>

                </div>

              </article>
            ))}

          </div>
        )}

      </section>

    </main>
  );
}
