
"use client";

import {
  ChangeEvent,
  FormEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import Image from "next/image";
import {
  BookOpen,
  Check,
  ClipboardList,
  FileText,
  GraduationCap,
  Image as ImageIcon,
  LoaderCircle,
  Newspaper,
  Save,
  Upload,
  X,
} from "lucide-react";

type ResourceType =
  | "book"
  | "ebook"
  | "journal"
  | "question-paper"
  | "project";

interface FormData {
  author: string;
  authors: string;
  subject: string;
  title: string;
  description: string;
  callNumber: string;
  edition: string;
  publicationYear: string;
  publisher: string;
  isbn: string;
  totalCopies: string;
  volume: string;
  issue: string;
  volumeNumber: string;
  issn: string;
  courseCode: string;
  courseTitle: string;
  semester: string;
  session: string;
  college: string;
  department: string;
  graduationYear: string;
}

const initialFormData: FormData = {
  author: "",
  authors: "",
  subject: "",
  title: "",
  description: "",
  callNumber: "",
  edition: "",
  publicationYear: "",
  publisher: "",
  isbn: "",
  totalCopies: "1",
  volume: "",
  issue: "",
  volumeNumber: "",
  issn: "",
  courseCode: "",
  courseTitle: "",
  semester: "",
  session: "",
  college: "",
  department: "",
  graduationYear: "",
};

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const MAX_DOCUMENT_SIZE = 25 * 1024 * 1024;

const IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

export default function AddResourcePage() {
  const [resourceType, setResourceType] =
    useState<ResourceType>("book");

  const [formData, setFormData] =
    useState<FormData>(initialFormData);

  const [coverFile, setCoverFile] =
    useState<File | null>(null);

  const [coverPreview, setCoverPreview] =
    useState<string | null>(null);

  const [digitalFile, setDigitalFile] =
    useState<File | null>(null);

  const [loading, setLoading] = useState(false);
  const [stage, setStage] = useState("");
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] =
    useState<"success" | "error" | "">("");

  const coverInputRef = useRef<HTMLInputElement>(null);
  const digitalInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (coverPreview) {
        URL.revokeObjectURL(coverPreview);
      }
    };
  }, [coverPreview]);

  function handleChange(
    event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) {
    const { name, value } = event.target;

    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  function clearMessage() {
    setMessage("");
    setMessageType("");
  }

  function handleResourceTypeChange(type: ResourceType) {
    if (loading) return;

    setResourceType(type);
    setFormData(initialFormData);
    setCoverFile(null);
    setCoverPreview(null);
    setDigitalFile(null);

    if (coverInputRef.current) {
      coverInputRef.current.value = "";
    }

    if (digitalInputRef.current) {
      digitalInputRef.current.value = "";
    }

    clearMessage();
    setStage("");
  }

  function handleCoverChange(
    event: ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];

    if (!file) return;

    if (!IMAGE_TYPES.includes(file.type)) {
      setMessage("Choose a JPG, PNG, or WebP image.");
      setMessageType("error");
      event.target.value = "";
      return;
    }

    if (file.size > MAX_IMAGE_SIZE) {
      setMessage("The cover image must be 5 MB or smaller.");
      setMessageType("error");
      event.target.value = "";
      return;
    }

    setCoverFile(file);
    setCoverPreview(URL.createObjectURL(file));
    clearMessage();
  }

  function removeCover() {
    setCoverFile(null);
    setCoverPreview(null);

    if (coverInputRef.current) {
      coverInputRef.current.value = "";
    }
  }

  function handleDigitalFileChange(
    event: ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];

    if (!file) return;

    const isPdf =
      file.type === "application/pdf" ||
      file.name.toLowerCase().endsWith(".pdf");

    if (!isPdf) {
      setMessage("Please select a valid PDF file.");
      setMessageType("error");
      event.target.value = "";
      return;
    }

    if (file.size > MAX_DOCUMENT_SIZE) {
      setMessage("The document must be 25 MB or smaller.");
      setMessageType("error");
      event.target.value = "";
      return;
    }

    setDigitalFile(file);
    clearMessage();
  }

  async function uploadFile(file: File): Promise<string> {
    const uploadData = new FormData();

    uploadData.append("file", file);

    const response = await fetch("/api/upload", {
      method: "POST",
      body: uploadData,
    });

    const result: unknown = await response
      .json()
      .catch(() => null);

    if (!response.ok) {
      const errorMessage =
        isRecord(result) &&
        typeof result.message === "string"
          ? result.message
          : "The file could not be uploaded.";

      throw new Error(errorMessage);
    }

    const url = extractUploadedUrl(result);

    if (!url) {
      throw new Error(
        "Upload completed but no file URL was returned."
      );
    }

    return url;
  }

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (loading) return;

    clearMessage();

    const validationError = validateForm(
      resourceType,
      formData,
      coverFile,
      digitalFile
    );

    if (validationError) {
      setMessage(validationError);
      setMessageType("error");
      return;
    }

    setLoading(true);

    try {
      let coverImage = "";
      let digitalFileUrl = "";

      // BOOK COVER UPLOAD
      if (resourceType === "book" && coverFile) {
        setStage("Uploading book cover...");

        coverImage = await uploadFile(coverFile);
      }

      // DOCUMENT UPLOAD
      if (digitalFile) {
        setStage(
          resourceType === "journal"
            ? "Uploading journal PDF..."
            : "Uploading resource document..."
        );

        digitalFileUrl = await uploadFile(digitalFile);
      }

      // SAVE RESOURCE
      setStage("Saving resource to the catalogue...");

      const payload = createPayload(
        resourceType,
        formData,
        coverImage,
        digitalFileUrl
      );

      const response = await fetch("/api/resources", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const result: unknown = await response
        .json()
        .catch(() => null);

      if (!response.ok) {
        const errorMessage =
          isRecord(result) &&
          typeof result.message === "string"
            ? result.message
            : "The resource could not be saved.";

        throw new Error(errorMessage);
      }

      setMessage(
        isRecord(result) &&
          typeof result.message === "string"
          ? result.message
          : `${resourceLabel(resourceType)} added successfully.`
      );

      setMessageType("success");

      setFormData(initialFormData);
      setCoverFile(null);
      setCoverPreview(null);
      setDigitalFile(null);

      if (coverInputRef.current) {
        coverInputRef.current.value = "";
      }

      if (digitalInputRef.current) {
        digitalInputRef.current.value = "";
      }
    } catch (error) {
      console.error("ADD RESOURCE ERROR:", error);

      setMessage(
        error instanceof Error
          ? error.message
          : "Something went wrong while adding the resource."
      );

      setMessageType("error");
    } finally {
      setLoading(false);
      setStage("");
    }
  }

  const label = resourceLabel(resourceType);

  return (
    <main className="min-h-screen bg-red-900 px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">

        <header className="mb-8 text-white">
          <div className="mb-4 flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 backdrop-blur">
              <BookOpen size={25} />
            </div>

            <div>
              <p className="text-sm font-medium text-red-100">
                Library Management Software
              </p>

              <h1 className="text-3xl font-bold tracking-tight">
                Add Library Resource
              </h1>
            </div>
          </div>

          <p className="max-w-2xl text-red-100">
            Add and organize books, e-books, journals,
            question papers, and academic projects in
            your library catalogue.
          </p>
        </header>

        <div className="overflow-hidden rounded-3xl bg-white shadow-2xl">

          <div className="border-b border-gray-100 bg-gray-50 px-6 py-5 sm:px-8">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <p className="text-sm font-medium text-gray-500">
                  Currently adding
                </p>

                <h2 className="mt-1 text-xl font-bold text-gray-900">
                  {label}
                </h2>
              </div>

              <div className="w-fit rounded-full bg-red-50 px-4 py-2 text-sm font-semibold text-red-900">
                Admin Resource Management
              </div>
            </div>
          </div>

          <div className="p-6 sm:p-8 lg:p-10">

            {message && (
              <div
                role="status"
                aria-live="polite"
                className={`mb-8 flex items-start gap-3 rounded-2xl border p-4 ${
                  messageType === "success"
                    ? "border-green-200 bg-green-50 text-green-800"
                    : "border-red-200 bg-red-50 text-red-800"
                }`}
              >
                {messageType === "success" ? (
                  <Check className="mt-0.5 shrink-0" size={19} />
                ) : (
                  <X className="mt-0.5 shrink-0" size={19} />
                )}

                <p className="text-sm font-medium">
                  {message}
                </p>
              </div>
            )}

            {loading && (
              <div className="mb-8 rounded-2xl border border-red-100 bg-red-50 p-4">
                <div className="flex items-center gap-3 text-red-900">
                  <LoaderCircle
                    className="animate-spin"
                    size={20}
                  />

                  <div>
                    <p className="font-semibold">
                      Please wait
                    </p>

                    <p className="text-sm text-red-800">
                      {stage || "Processing your resource..."}
                    </p>
                  </div>
                </div>

                <div className="mt-3 h-2 overflow-hidden rounded-full bg-red-100">
                  <div className="h-full w-2/3 animate-pulse rounded-full bg-red-900" />
                </div>
              </div>
            )}

            <form
              onSubmit={handleSubmit}
              className="space-y-10"
            >

              {/* RESOURCE TYPE */}
              <section>
                <div className="mb-5">
                  <h2 className="text-lg font-bold text-gray-900">
                    Select Resource Type
                  </h2>

                  <p className="mt-1 text-sm text-gray-500">
                    Choose the type of resource you want to add.
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">

                  <ResourceTypeCard
                    label="Book"
                    description="Physical library books"
                    icon={BookOpen}
                    active={resourceType === "book"}
                    disabled={loading}
                    onClick={() => handleResourceTypeChange("book")}
                  />

                  <ResourceTypeCard
                    label="E-book"
                    description="Electronic books"
                    icon={BookOpen}
                    active={resourceType === "ebook"}
                    disabled={loading}
                    onClick={() => handleResourceTypeChange("ebook")}
                  />

                  <ResourceTypeCard
                    label="Journal"
                    description="Academic journals"
                    icon={Newspaper}
                    active={resourceType === "journal"}
                    disabled={loading}
                    onClick={() => handleResourceTypeChange("journal")}
                  />

                  <ResourceTypeCard
                    label="Question Paper"
                    description="Past examination papers"
                    icon={ClipboardList}
                    active={resourceType === "question-paper"}
                    disabled={loading}
                    onClick={() => handleResourceTypeChange("question-paper")}
                  />

                  <ResourceTypeCard
                    label="Project"
                    description="Academic research projects"
                    icon={GraduationCap}
                    active={resourceType === "project"}
                    disabled={loading}
                    onClick={() => handleResourceTypeChange("project")}
                  />

                </div>
              </section>

              {/* BOOK */}
              {resourceType === "book" && (
                <>
                  <ResourceSection
                    icon={BookOpen}
                    title="Book Information"
                    description="Enter the bibliographic details of the physical book."
                  >
                    <Input label="Title" name="title" value={formData.title} onChange={handleChange} required />
                    <Input label="Author" name="author" value={formData.author} onChange={handleChange} required />
                    <Input label="Subject Area" name="subject" value={formData.subject} onChange={handleChange} required />
                    <Input label="Call Number" name="callNumber" value={formData.callNumber} onChange={handleChange} required />
                    <Input label="Edition" name="edition" value={formData.edition} onChange={handleChange} required />
                    <Input label="Publication Year" name="publicationYear" type="number" min="1000" max={String(new Date().getFullYear() + 1)} value={formData.publicationYear} onChange={handleChange} required />
                    <Input label="Publisher" name="publisher" value={formData.publisher} onChange={handleChange} required />
                    <Input label="ISBN" name="isbn" value={formData.isbn} onChange={handleChange} required />
                    <Input label="Number of Copies" name="totalCopies" type="number" min="1" value={formData.totalCopies} onChange={handleChange} required />
                  </ResourceSection>

                  <CoverUpload
                    preview={coverPreview}
                    inputRef={coverInputRef}
                    onChange={handleCoverChange}
                    onRemove={removeCover}
                    disabled={loading}
                  />
                </>
              )}

              {/* EBOOK */}
              {resourceType === "ebook" && (
                <>
                  <ResourceSection
                    icon={BookOpen}
                    title="E-book Information"
                    description="Enter the bibliographic details. PDF upload is optional."
                  >
                    <Input label="Title" name="title" value={formData.title} onChange={handleChange} required />
                    <Input label="Author" name="author" value={formData.author} onChange={handleChange} required />
                    <Input label="Subject Area" name="subject" value={formData.subject} onChange={handleChange} required />
                    <Input label="Publication Year" name="publicationYear" type="number" min="1000" max={String(new Date().getFullYear() + 1)} value={formData.publicationYear} onChange={handleChange} />
                    <Input label="Publisher" name="publisher" value={formData.publisher} onChange={handleChange} />
                    <Input label="ISBN" name="isbn" value={formData.isbn} onChange={handleChange} />
                  </ResourceSection>

                  <FileUpload
                    title="Upload E-book PDF (Optional)"
                    description="You can save the e-book record without uploading a digital file."
                    file={digitalFile}
                    inputRef={digitalInputRef}
                    onChange={handleDigitalFileChange}
                    disabled={loading}
                  />
                </>
              )}

              {/* JOURNAL - UPDATED */}
              {resourceType === "journal" && (
                <>
                  <ResourceSection
                    icon={Newspaper}
                    title="Journal Information"
                    description="Enter the journal bibliographic information."
                  >
                    <Input
                      label="Journal Title"
                      name="title"
                      value={formData.title}
                      onChange={handleChange}
                      required
                    />

                    <Input
                      label="Author"
                      name="author"
                      value={formData.author}
                      onChange={handleChange}
                      required
                    />

                    <Input
                      label="Subject"
                      name="subject"
                      value={formData.subject}
                      onChange={handleChange}
                      required
                    />

                    <Input
                      label="Department"
                      name="department"
                      value={formData.department}
                      onChange={handleChange}
                      required
                    />

                    <Input
                      label="Publisher"
                      name="publisher"
                      value={formData.publisher}
                      onChange={handleChange}
                      required
                    />

                    <Input
                      label="ISBN (Optional)"
                      name="isbn"
                      value={formData.isbn}
                      onChange={handleChange}
                    />

                    <Input
                      label="Volume"
                      name="volume"
                      value={formData.volume}
                      onChange={handleChange}
                      placeholder="e.g. Volume 1"
                      required
                    />

                    <Input
                      label="Issue"
                      name="issue"
                      value={formData.issue}
                      onChange={handleChange}
                      placeholder="e.g. Issue 2"
                      required
                    />

                    <TextArea
                      label="Description"
                      name="description"
                      value={formData.description}
                      onChange={handleChange}
                      required
                    />
                  </ResourceSection>

                  <FileUpload
                    title="Upload Journal PDF"
                    description="Upload the complete journal PDF. Users will be able to download it from the catalogue."
                    file={digitalFile}
                    inputRef={digitalInputRef}
                    onChange={handleDigitalFileChange}
                    accept=".pdf,application/pdf"
                    disabled={loading}
                    required
                  />
                </>
              )}

              {/* QUESTION PAPER */}
              {resourceType === "question-paper" && (
                <>
                  <ResourceSection
                    icon={ClipboardList}
                    title="Question Paper Information"
                    description="Enter the academic details for this examination paper."
                  >
                    <Input label="Course Code" name="courseCode" value={formData.courseCode} onChange={handleChange} required />
                    <Input label="Course Title" name="courseTitle" value={formData.courseTitle} onChange={handleChange} required />
                    <SelectInput label="Semester" name="semester" value={formData.semester} onChange={handleChange} options={["First Semester", "Second Semester"]} />
                    <Input label="Academic Session" name="session" value={formData.session} onChange={handleChange} placeholder="e.g. 2025/2026" required />
                    <Input label="College" name="college" value={formData.college} onChange={handleChange} required />
                    <Input label="Department" name="department" value={formData.department} onChange={handleChange} required />
                  </ResourceSection>

                  <FileUpload
                    title="Upload Question Paper PDF"
                    description="A PDF file is required for question papers."
                    file={digitalFile}
                    inputRef={digitalInputRef}
                    onChange={handleDigitalFileChange}
                    disabled={loading}
                    required
                  />
                </>
              )}

              {/* PROJECT */}
              {resourceType === "project" && (
                <>
                  <ResourceSection
                    icon={GraduationCap}
                    title="Project Information"
                    description="Enter the academic details of the research project."
                  >
                    <Input label="Project Title" name="title" value={formData.title} onChange={handleChange} required />
                    <Input label="Author" name="author" value={formData.author} onChange={handleChange} required />
                    <Input label="Graduation Year" name="graduationYear" type="number" min="1000" max={String(new Date().getFullYear() + 1)} value={formData.graduationYear} onChange={handleChange} required />
                    <Input label="College" name="college" value={formData.college} onChange={handleChange} required />
                    <Input label="Department" name="department" value={formData.department} onChange={handleChange} required />
                  </ResourceSection>

                  <FileUpload
                    title="Upload Project PDF"
                    description="A PDF file is required for project records."
                    file={digitalFile}
                    inputRef={digitalInputRef}
                    onChange={handleDigitalFileChange}
                    disabled={loading}
                    required
                  />
                </>
              )}

              {/* SUBMIT */}
              <div className="border-t border-gray-200 pt-8">
                <button
                  type="submit"
                  disabled={loading}
                  className="flex w-full items-center justify-center gap-3 rounded-2xl bg-red-900 px-6 py-4 text-base font-bold text-white shadow-lg shadow-red-900/20 transition hover:bg-red-950 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loading ? (
                    <LoaderCircle className="animate-spin" size={20} />
                  ) : (
                    <Save size={20} />
                  )}

                  {loading
                    ? stage || "Processing..."
                    : `Add ${label}`}
                </button>

                <p className="mt-3 text-center text-xs text-gray-500">
                  Keep this page open until the upload and save process finishes.
                </p>
              </div>

            </form>
          </div>
        </div>
      </div>
    </main>
  );
}

// HELPERS

function isRecord(
  value: unknown
): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function extractUploadedUrl(result: unknown): string | null {
  if (!isRecord(result)) return null;

  const direct = result.url ?? result.secure_url;

  if (typeof direct === "string" && direct.trim()) {
    return direct.trim();
  }

  if (isRecord(result.data)) {
    const nested = result.data.url ?? result.data.secure_url;

    if (typeof nested === "string" && nested.trim()) {
      return nested.trim();
    }
  }

  return null;
}

// VALIDATION

function validateForm(
  type: ResourceType,
  data: FormData,
  cover: File | null,
  document: File | null
): string | null {

  if (type === "book") {
    const required = [
      data.title,
      data.author,
      data.subject,
      data.callNumber,
      data.edition,
      data.publicationYear,
      data.publisher,
      data.isbn,
      data.totalCopies,
    ];

    if (required.some((value) => !value.trim())) {
      return "Complete all required book fields.";
    }

    if (!cover) {
      return "Please upload the book cover.";
    }

    if (
      Number(data.totalCopies) < 1 ||
      !Number.isInteger(Number(data.totalCopies))
    ) {
      return "Number of copies must be a whole number greater than zero.";
    }
  }

  if (type === "ebook") {
    if (
      ![data.title, data.author, data.subject].every(
        (value) => value.trim()
      )
    ) {
      return "E-books require a title, author, and subject.";
    }
  }

  // JOURNAL VALIDATION - MATCHES API ROUTE
  if (type === "journal") {
    const required = [
      data.title,
      data.author,
      data.subject,
      data.department,
      data.description,
      data.publisher,
      data.volume,
      data.issue,
    ];

    if (required.some((value) => !value.trim())) {
      return "Complete all required journal fields.";
    }

    if (!document) {
      return "Please upload the journal PDF.";
    }

    if (
      document.type !== "application/pdf" &&
      !document.name.toLowerCase().endsWith(".pdf")
    ) {
      return "Journal file must be a PDF.";
    }
  }

  if (type === "question-paper") {
    const required = [
      data.courseCode,
      data.courseTitle,
      data.semester,
      data.session,
      data.college,
      data.department,
    ];

    if (required.some((value) => !value.trim())) {
      return "Complete all required question paper fields.";
    }

    if (!document) {
      return "Please upload the question paper PDF.";
    }
  }

  if (type === "project") {
    const required = [
      data.title,
      data.author,
      data.graduationYear,
      data.college,
      data.department,
    ];

    if (required.some((value) => !value.trim())) {
      return "Complete all required project fields.";
    }

    if (!document) {
      return "Please upload the project PDF.";
    }
  }

  const year =
    type === "project"
      ? data.graduationYear
      : data.publicationYear;

  if (year.trim()) {
    const numericYear = Number(year);

    if (
      !Number.isInteger(numericYear) ||
      numericYear < 1000 ||
      numericYear > new Date().getFullYear() + 1
    ) {
      return "Enter a valid year.";
    }
  }

  if (document && document.size > MAX_DOCUMENT_SIZE) {
    return "The document must be 25 MB or smaller.";
  }

  return null;
}

// API PAYLOAD

function createPayload(
  type: ResourceType,
  data: FormData,
  coverImage: string,
  digitalFile: string
): Record<string, unknown> {

  const authors = data.author
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

  if (type === "book") {
    return {
      resourceType: type,
      title: data.title.trim(),
      authors,
      subject: data.subject.trim(),
      callNumber: data.callNumber.trim(),
      edition: data.edition.trim(),
      publicationYear: Number(data.publicationYear),
      publisher: data.publisher.trim(),
      isbn: data.isbn.trim(),
      totalCopies: Number(data.totalCopies),
      coverImage,
    };
  }

  if (type === "ebook") {
    return {
      resourceType: type,
      title: data.title.trim(),
      authors,
      subject: data.subject.trim(),
      ...(data.publicationYear.trim()
        ? { publicationYear: Number(data.publicationYear) }
        : {}),
      ...(data.publisher.trim()
        ? { publisher: data.publisher.trim() }
        : {}),
      ...(data.isbn.trim()
        ? { isbn: data.isbn.trim() }
        : {}),
      ...(digitalFile ? { digitalFile } : {}),
    };
  }

  // JOURNAL PAYLOAD - EXACT API FIELD NAMES
  if (type === "journal") {
    return {
      resourceType: type,
      title: data.title.trim(),
      author: data.author.trim(),
      subject: data.subject.trim(),
      department: data.department.trim(),
      description: data.description.trim(),
      publisher: data.publisher.trim(),
      ...(data.isbn.trim()
        ? { isbn: data.isbn.trim() }
        : {}),
      volume: data.volume.trim(),
      issue: data.issue.trim(),
      digitalFile,
    };
  }

  if (type === "question-paper") {
    return {
      resourceType: type,
      courseCode: data.courseCode.trim(),
      courseTitle: data.courseTitle.trim(),
      semester: data.semester,
      session: data.session.trim(),
      college: data.college.trim(),
      department: data.department.trim(),
      digitalFile,
    };
  }

  return {
    resourceType: type,
    title: data.title.trim(),
    authors,
    graduationYear: Number(data.graduationYear),
    college: data.college.trim(),
    department: data.department.trim(),
    digitalFile,
  };
}

function resourceLabel(type: ResourceType): string {
  switch (type) {
    case "book":
      return "Book";
    case "ebook":
      return "E-book";
    case "journal":
      return "Journal";
    case "question-paper":
      return "Question Paper";
    case "project":
      return "Project";
  }
}

// REUSABLE COMPONENTS

interface ResourceTypeCardProps {
  label: string;
  description: string;
  icon: React.ElementType;
  active: boolean;
  disabled: boolean;
  onClick: () => void;
}

function ResourceTypeCard({
  label,
  description,
  icon: Icon,
  active,
  disabled,
  onClick,
}: ResourceTypeCardProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      className={`relative rounded-2xl border-2 p-5 text-left transition ${
        active
          ? "border-red-900 bg-red-50 shadow-md"
          : "border-gray-200 bg-white hover:border-red-300 hover:shadow-sm"
      } disabled:cursor-not-allowed disabled:opacity-60`}
    >
      {active && (
        <span className="absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-full bg-red-900 text-white">
          <Check size={14} />
        </span>
      )}

      <span
        className={`mb-4 flex h-11 w-11 items-center justify-center rounded-xl ${
          active
            ? "bg-red-900 text-white"
            : "bg-gray-100 text-gray-600"
        }`}
      >
        <Icon size={22} />
      </span>

      <span className="block font-bold text-gray-900">
        {label}
      </span>

      <span className="mt-1 block text-xs leading-5 text-gray-500">
        {description}
      </span>
    </button>
  );
}

interface ResourceSectionProps {
  icon: React.ElementType;
  title: string;
  description: string;
  children: React.ReactNode;
}

function ResourceSection({
  icon: Icon,
  title,
  description,
  children,
}: ResourceSectionProps) {
  return (
    <section className="rounded-2xl border border-gray-200 bg-gray-50/50 p-6 sm:p-8">
      <div className="mb-7 flex items-start gap-4">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-900">
          <Icon size={22} />
        </div>

        <div>
          <h2 className="text-xl font-bold text-gray-900">
            {title}
          </h2>

          <p className="mt-1 text-sm text-gray-500">
            {description}
          </p>
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        {children}
      </div>
    </section>
  );
}

interface InputProps {
  label: string;
  name: keyof FormData;
  value: string;
  type?: string;
  placeholder?: string;
  required?: boolean;
  min?: string;
  max?: string;
  onChange: (
    event: ChangeEvent<HTMLInputElement>
  ) => void;
}

function Input({
  label,
  name,
  value,
  type = "text",
  placeholder,
  required = false,
  min,
  max,
  onChange,
}: InputProps) {
  const id = `resource-${name}`;

  return (
    <div>
      <label
        htmlFor={id}
        className="mb-2 block text-sm font-semibold text-gray-700"
      >
        {label}
        {required && (
          <span className="ml-1 text-red-600">*</span>
        )}
      </label>

      <input
        id={id}
        type={type}
        name={name}
        value={value}
        min={min}
        max={max}
        placeholder={
          placeholder || `Enter ${label.toLowerCase()}`
        }
        required={required}
        onChange={onChange}
        className="w-full rounded-xl border border-gray-300 bg-white px-4 py-3.5 text-sm text-gray-900 shadow-sm outline-none transition placeholder:text-gray-400 focus:border-red-900 focus:ring-4 focus:ring-red-900/10"
      />
    </div>
  );
}

interface TextAreaProps {
  label: string;
  name: keyof FormData;
  value: string;
  required?: boolean;
  onChange: (
    event: ChangeEvent<HTMLTextAreaElement>
  ) => void;
}

function TextArea({
  label,
  name,
  value,
  required = false,
  onChange,
}: TextAreaProps) {
  return (
    <div className="md:col-span-2">
      <label
        htmlFor={`resource-${name}`}
        className="mb-2 block text-sm font-semibold text-gray-700"
      >
        {label}
        {required && (
          <span className="ml-1 text-red-600">*</span>
        )}
      </label>

      <textarea
        id={`resource-${name}`}
        name={name}
        value={value}
        onChange={onChange}
        required={required}
        rows={5}
        placeholder="Enter journal description..."
        className="w-full resize-y rounded-xl border border-gray-300 bg-white px-4 py-3.5 text-sm text-gray-900 shadow-sm outline-none transition placeholder:text-gray-400 focus:border-red-900 focus:ring-4 focus:ring-red-900/10"
      />
    </div>
  );
}

interface SelectInputProps {
  label: string;
  name: keyof FormData;
  value: string;
  options: string[];
  onChange: (
    event: ChangeEvent<HTMLSelectElement>
  ) => void;
}

function SelectInput({
  label,
  name,
  value,
  options,
  onChange,
}: SelectInputProps) {
  return (
    <div>
      <label
        htmlFor={`resource-${name}`}
        className="mb-2 block text-sm font-semibold text-gray-700"
      >
        {label}
        <span className="ml-1 text-red-600">*</span>
      </label>

      <select
        id={`resource-${name}`}
        name={name}
        value={value}
        onChange={onChange}
        required
        className="w-full rounded-xl border border-gray-300 bg-white px-4 py-3.5 text-sm text-gray-900 shadow-sm outline-none transition focus:border-red-900 focus:ring-4 focus:ring-red-900/10"
      >
        <option value="">Select {label}</option>

        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </div>
  );
}

interface CoverUploadProps {
  preview: string | null;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onRemove: () => void;
  disabled: boolean;
}

function CoverUpload({
  preview,
  inputRef,
  onChange,
  onRemove,
  disabled,
}: CoverUploadProps) {
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
      <div className="mb-6">
        <h2 className="text-xl font-bold text-gray-900">
          Upload Book Cover
        </h2>

        <p className="mt-1 text-sm text-gray-500">
          JPG, PNG, or WebP. Maximum file size: 5 MB.
        </p>
      </div>

      {preview ? (
        <div className="relative w-fit">
          <Image
            src={preview}
            alt="Book cover preview"
            width={208}
            height={288}
            unoptimized
            className="h-72 w-52 rounded-2xl object-cover shadow-lg"
          />

          <button
            type="button"
            onClick={onRemove}
            disabled={disabled}
            aria-label="Remove cover image"
            className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-red-900 text-white shadow-lg hover:bg-red-950 disabled:opacity-50"
          >
            <X size={17} />
          </button>
        </div>
      ) : (
        <label className="group flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-gray-300 bg-gray-50 p-12 transition hover:border-red-900 hover:bg-red-50">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white text-gray-500 shadow-sm group-hover:text-red-900">
            <ImageIcon size={32} />
          </span>

          <span className="mt-5 font-bold text-gray-800">
            Click to upload cover
          </span>

          <span className="mt-2 text-sm text-gray-500">
            JPG, PNG, or WebP · Max 5 MB
          </span>

          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={onChange}
            disabled={disabled}
            className="hidden"
          />
        </label>
      )}
    </section>
  );
}

interface FileUploadProps {
  title: string;
  description: string;
  file: File | null;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  accept?: string;
  disabled: boolean;
  required?: boolean;
}

function FileUpload({
  title,
  description,
  file,
  inputRef,
  onChange,
  accept = ".pdf,application/pdf",
  disabled,
  required = false,
}: FileUploadProps) {
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
      <div className="mb-6">
        <h2 className="text-xl font-bold text-gray-900">
          {title}
          {required && (
            <span className="ml-1 text-red-600">*</span>
          )}
        </h2>

        <p className="mt-1 text-sm text-gray-500">
          {description}
        </p>

        <p className="mt-1 text-xs text-gray-400">
          Maximum file size: 25 MB.
        </p>
      </div>

      <label className="group flex cursor-pointer items-center gap-5 rounded-2xl border-2 border-dashed border-gray-300 bg-gray-50 p-6 transition hover:border-red-900 hover:bg-red-50">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-white text-gray-500 shadow-sm group-hover:text-red-900">
          {file ? (
            <FileText size={28} />
          ) : (
            <Upload size={28} />
          )}
        </span>

        <span className="min-w-0">
          <span className="block break-all font-bold text-gray-800">
            {file ? file.name : "Choose a PDF file"}
          </span>

          <span className="mt-1 block text-sm text-gray-500">
            {file
              ? `${(file.size / (1024 * 1024)).toFixed(2)} MB · Selected`
              : "Click here to browse your device"}
          </span>
        </span>

        <input
          ref={inputRef}
          type="file"
          accept={accept}
          onChange={onChange}
          disabled={disabled}
          className="hidden"
        />
      </label>
    </section>
  );
}
