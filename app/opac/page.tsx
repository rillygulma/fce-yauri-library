
"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  usePathname,
  useRouter,
  useSearchParams,
} from "next/navigation";

import SearchBar from "@/components/opac/SearchBar";
import ResourceFilters from "@/components/opac/ResourceFilters";
import SearchResults from "@/components/opac/SearchResults";
import Pagination from "@/components/opac/Pagination";

import type {
  OPACResponse,
  Resource,
} from "@/types/resource";

/* ================================================================
   API CONFIGURATION
================================================================ */

const RESOURCES_API = "/api/resources";
const E_RESOURCES_API = "/api/e-resources";

const PAGE_SIZE = 10;
const ALL_PAGE_SIZE = 5;

type ApiListResponse = {
  success?: boolean;
  message?: string;
  error?: string;
  resources?: unknown[];
  eResources?: unknown[];
  data?: unknown[];
  total?: number;
  pages?: number;
};

type ResourceRecord = Record<string, unknown>;

type NormalizedResponse = {
  resources: Resource[];
  total: number;
  pages: number;
};

/* ================================================================
   RESPONSE HELPERS
================================================================ */

function isRecord(value: unknown): value is ResourceRecord {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function getString(
  value: unknown,
  fallback = ""
): string {
  return typeof value === "string" ? value : fallback;
}

function getNumber(
  value: unknown,
  fallback = 0
): number {
  return typeof value === "number" &&
    Number.isFinite(value)
    ? value
    : fallback;
}

/* ================================================================
   RESOURCE TYPE HELPERS
================================================================ */

/**
 * Supports both resourceType and type fields.
 */
function getResourceType(resource: unknown): string {
  if (!isRecord(resource)) {
    return "";
  }

  return (
    getString(resource.resourceType) ||
    getString(resource.type)
  ).toLowerCase().trim();
}

/**
 * Physical resources must come from /api/resources.
 */
function isPhysicalResource(resource: unknown): boolean {
  const resourceType = getResourceType(resource);

  return [
    "book",
    "question-paper",
    "project",
  ].includes(resourceType);
}

/**
 * Digital resources must come from /api/e-resources.
 */
function isDigitalResource(resource: unknown): boolean {
  const resourceType = getResourceType(resource);

  return (
    resourceType === "ebook" ||
    resourceType === "journal"
  );
}

/* ================================================================
   NORMALIZE E-BOOKS AND JOURNALS
================================================================ */

/**
 * Converts EResource documents into the Resource shape
 * expected by SearchResults and ResourceCard.
 */
function normalizeEResource(
  value: unknown
): Resource | null {
  if (!isRecord(value)) {
    return null;
  }

  const id = getString(
    value._id,
    getString(value.id)
  );

  if (!id) {
    return null;
  }

  const resourceType = getResourceType(value);

  if (
    resourceType !== "ebook" &&
    resourceType !== "journal"
  ) {
    return null;
  }

  const author = getString(value.author);

  const authors = Array.isArray(value.authors)
    ? value.authors.filter(
        (item): item is string =>
          typeof item === "string"
      )
    : author
      ? [author]
      : [];

  const normalized: ResourceRecord = {
    ...value,

    _id: id,

    // ResourceCard uses resourceType to identify downloads.
    resourceType,

    // Support components expecting authors as an array.
    authors,

    author,

    title: getString(value.title),

    subject: getString(value.subject),
    department: getString(value.department),
    description: getString(value.description),
    publisher: getString(value.publisher),

    isbn: getString(value.isbn),

    volume: getString(
      value.volume,
      getString(value.volumeNumber)
    ),

    issue: getString(value.issue),

    // EResource model PDF field.
    pdfUrl: getString(value.pdfUrl),

    downloads: getNumber(value.downloads),

    status: getString(value.status, "published"),
  };

  return normalized as unknown as Resource;
}

/* ================================================================
   FETCH AND PARSE API RESPONSE
================================================================ */

async function fetchApiList(
  url: string,
  signal?: AbortSignal
): Promise<ApiListResponse> {
  const response = await fetch(url, {
    method: "GET",
    cache: "no-store",
    headers: {
      Accept: "application/json",
    },
    signal,
  });

  if (!response.ok) {
    let serverMessage = "";

    try {
      const errorData: unknown = await response.json();

      if (isRecord(errorData)) {
        serverMessage =
          getString(errorData.message) ||
          getString(errorData.error);
      }
    } catch {
      // Response was not valid JSON.
    }

    if (response.status === 404) {
      throw new Error(
        serverMessage ||
          `API route not found: ${url}`
      );
    }

    if (response.status === 401) {
      throw new Error(
        serverMessage ||
          "You are not authorized to access library resources."
      );
    }

    if (response.status === 403) {
      throw new Error(
        serverMessage ||
          "Access to library resources is forbidden."
      );
    }

    if (response.status >= 500) {
      throw new Error(
        serverMessage ||
          "The library server encountered an error. Please try again later."
      );
    }

    throw new Error(
      serverMessage ||
        `Failed to fetch resources. Status: ${response.status}`
    );
  }

  let data: unknown;

  try {
    data = await response.json();
  } catch {
    throw new Error(
      `The API returned an invalid JSON response: ${url}`
    );
  }

  if (!isRecord(data)) {
    throw new Error(
      `Unexpected API response from ${url}`
    );
  }

  if (data.success === false) {
    throw new Error(
      getString(data.message) ||
        getString(data.error) ||
        `The API request failed: ${url}`
    );
  }

  return data as ApiListResponse;
}

/* ================================================================
   EXTRACT API RESULTS
================================================================ */

function extractApiResults(
  data: ApiListResponse,
  limit: number
): NormalizedResponse {
  const rawResources =
    Array.isArray(data.resources)
      ? data.resources
      : Array.isArray(data.eResources)
        ? data.eResources
        : Array.isArray(data.data)
          ? data.data
          : [];

  const resources = rawResources
    .filter(isRecord)
    .map((item) => item as ResourceRecord);

  const total = getNumber(
    data.total,
    resources.length
  );

  const pages = getNumber(
    data.pages,
    Math.ceil(total / limit)
  );

  return {
    resources: resources as unknown as Resource[],
    total,
    pages,
  };
}

/* ================================================================
   OPAC PAGE
================================================================ */

export default function OPACPage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [resources, setResources] = useState<Resource[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  const resultsRef = useRef<HTMLDivElement>(null);

  const previousSearchRef = useRef<string | null>(null);
  const shouldScrollRef = useRef(false);
  const completedSearchRef = useRef<string | null>(null);

  /* ================================================================
     CHECK LOGIN STATUS
  ================================================================= */

  useEffect(() => {
    const checkLoginStatus = () => {
      try {
        const storedUser = localStorage.getItem("user");

        if (!storedUser) {
          setIsLoggedIn(false);
          return;
        }

        const user: unknown = JSON.parse(storedUser);

        if (
          isRecord(user) &&
          typeof user._id === "string" &&
          user._id.trim() !== ""
        ) {
          setIsLoggedIn(true);
        } else {
          localStorage.removeItem("user");
          setIsLoggedIn(false);
        }
      } catch {
        localStorage.removeItem("user");
        setIsLoggedIn(false);
      }
    };

    checkLoginStatus();

    window.addEventListener("storage", checkLoginStatus);

    return () => {
      window.removeEventListener("storage", checkLoginStatus);
    };
  }, []);

  /* ================================================================
     READ URL PARAMETERS
  ================================================================= */

  const query = useMemo(
    () => searchParams.get("query")?.trim() ?? "",
    [searchParams]
  );

  const type = useMemo(
    () => searchParams.get("type")?.trim() || "all",
    [searchParams]
  );

  const subject = useMemo(
    () => searchParams.get("subject")?.trim() ?? "",
    [searchParams]
  );

  const available =
    searchParams.get("available") === "true";

  const page = useMemo(() => {
    const urlPage = Number(
      searchParams.get("page") ?? "1"
    );

    if (!Number.isFinite(urlPage) || urlPage < 1) {
      return 1;
    }

    return Math.floor(urlPage);
  }, [searchParams]);

  /* ================================================================
     RESOURCE TYPE CONDITIONS
  ================================================================= */

  const isEResourceType =
    type === "ebook" || type === "journal";

  const isPhysicalResourceType =
    [
      "book",
      "question-paper",
      "project",
    ].includes(type);

  /* ================================================================
     SEARCH KEY
  ================================================================= */

  const searchKey = JSON.stringify([
    query,
    type,
    subject,
    available,
  ]);

  /* ================================================================
     BUILD API PARAMETERS
  ================================================================= */

  const buildParams = useCallback(
    (
      limit: number,
      requestedType?: string
    ) => {
      const params = new URLSearchParams();

      if (query) {
        params.set("query", query);
      }

      if (requestedType) {
        params.set("type", requestedType);
      }

      if (subject) {
        params.set("subject", subject);
      }

      if (available) {
        params.set("available", "true");
      }

      params.set("page", String(page));
      params.set("limit", String(limit));

      return params;
    },
    [
      query,
      subject,
      available,
      page,
    ]
  );

  /* ================================================================
     FETCH PHYSICAL RESOURCES
     /api/resources

     Books, question papers and projects only.
  ================================================================= */

  const fetchPhysicalResources = useCallback(
    async (
      limit: number,
      signal?: AbortSignal
    ): Promise<NormalizedResponse> => {
      // Never send ebook or journal requests to this API.
      const requestedType =
        isPhysicalResourceType ? type : undefined;

      const params = buildParams(
        limit,
        requestedType
      );

      const url =
        `${RESOURCES_API}?${params.toString()}`;

      console.log("PHYSICAL RESOURCES REQUEST:", url);

      const data = await fetchApiList(url, signal);

      const result = extractApiResults(data, limit);

      // Safety filter: exclude ebooks and journals even if
      // /api/resources accidentally returns them.
      const physicalResources = result.resources.filter(
        isPhysicalResource
      );

      return {
        resources: physicalResources,
        total: result.total,
        pages: result.pages,
      };
    },
    [
      buildParams,
      isPhysicalResourceType,
      type,
    ]
  );

  /* ================================================================
     FETCH E-BOOKS AND JOURNALS
     /api/e-resources

     This endpoint is used only for ebook and journal.
  ================================================================= */

  const fetchDigitalResources = useCallback(
    async (
      limit: number,
      signal?: AbortSignal
    ): Promise<NormalizedResponse> => {
      // Send the selected digital type when filtering.
      const requestedType =
        isEResourceType ? type : undefined;

      const params = buildParams(
        limit,
        requestedType
      );

      const url =
        `${E_RESOURCES_API}?${params.toString()}`;

      console.log("E-BOOKS AND JOURNALS REQUEST:", url);

      const data = await fetchApiList(url, signal);

      const result = extractApiResults(data, limit);

      // Normalize and keep only ebooks and journals.
      const digitalResources = result.resources
        .filter(isDigitalResource)
        .map((resource) =>
          normalizeEResource(resource)
        )
        .filter(
          (resource): resource is Resource =>
            resource !== null
        );

      return {
        resources: digitalResources,
        total: result.total,
        pages: result.pages,
      };
    },
    [
      buildParams,
      isEResourceType,
      type,
    ]
  );

  /* ================================================================
     FETCH OPAC RESOURCES
  ================================================================= */

  const fetchResources = useCallback(
    async (signal?: AbortSignal) => {
      try {
        await Promise.resolve();

        if (signal?.aborted) return;

        setLoading(true);
        setError("");

        let combinedResources: Resource[] = [];
        let combinedTotal = 0;
        let combinedPages = 0;

        /* ----------------------------------------------------------
           OPTION 1: E-BOOKS OR JOURNALS ONLY
        ---------------------------------------------------------- */

        if (isEResourceType) {
          const digitalResult =
            await fetchDigitalResources(
              PAGE_SIZE,
              signal
            );

          if (signal?.aborted) return;

          combinedResources = digitalResult.resources;
          combinedTotal = digitalResult.total;
          combinedPages = digitalResult.pages;
        }

        /* ----------------------------------------------------------
           OPTION 2: PHYSICAL RESOURCES ONLY
        ---------------------------------------------------------- */

        else if (isPhysicalResourceType) {
          const physicalResult =
            await fetchPhysicalResources(
              PAGE_SIZE,
              signal
            );

          if (signal?.aborted) return;

          combinedResources = physicalResult.resources;
          combinedTotal = physicalResult.total;
          combinedPages = physicalResult.pages;
        }

        /* ----------------------------------------------------------
           OPTION 3: ALL RESOURCES

           Fetch five physical and five digital resources.
        ---------------------------------------------------------- */

        else {
          const [physicalResult, digitalResult] =
            await Promise.all([
              fetchPhysicalResources(
                ALL_PAGE_SIZE,
                signal
              ),
              fetchDigitalResources(
                ALL_PAGE_SIZE,
                signal
              ),
            ]);

          if (signal?.aborted) return;

          // Combine both collections.
          // Remove duplicate IDs as a final safety measure.
          const combined = [
            ...physicalResult.resources,
            ...digitalResult.resources,
          ];

          const uniqueResources = new Map<
            string,
            Resource
          >();

          for (const resource of combined) {
            const resourceRecord =
              resource as unknown as ResourceRecord;

            const id = getString(
              resourceRecord._id,
              getString(resourceRecord.id)
            );

            if (id && !uniqueResources.has(id)) {
              uniqueResources.set(id, resource);
            }
          }

          combinedResources = Array.from(
            uniqueResources.values()
          );

          combinedTotal =
            physicalResult.total +
            digitalResult.total;

          combinedPages = Math.max(
            physicalResult.pages,
            digitalResult.pages
          );
        }

        if (signal?.aborted) return;

        /* ----------------------------------------------------------
           UPDATE STATE
        ---------------------------------------------------------- */

        setResources(combinedResources);
        setTotal(combinedTotal);
        setPages(combinedPages);

        completedSearchRef.current = searchKey;
      } catch (error) {
        if (
          error instanceof DOMException &&
          error.name === "AbortError"
        ) {
          return;
        }

        if (signal?.aborted) return;

        console.error("OPAC ERROR:", error);

        setError(
          error instanceof Error
            ? error.message
            : "Failed to load library resources. Please try again."
        );

        setResources([]);
        setTotal(0);
        setPages(0);

        completedSearchRef.current = searchKey;
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [
      isEResourceType,
      isPhysicalResourceType,
      fetchDigitalResources,
      fetchPhysicalResources,
      searchKey,
    ]
  );

  /* ================================================================
     LOAD RESOURCES
  ================================================================= */

  useEffect(() => {
    const controller = new AbortController();

    const timeoutId = window.setTimeout(() => {
      void fetchResources(controller.signal);
    }, 0);

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [fetchResources]);

  /* ================================================================
     DETECT SEARCH AND FILTER CHANGES
  ================================================================= */

  useEffect(() => {
    if (previousSearchRef.current === null) {
      previousSearchRef.current = searchKey;
      return;
    }

    if (previousSearchRef.current !== searchKey) {
      previousSearchRef.current = searchKey;

      shouldScrollRef.current = Boolean(
        query ||
        type !== "all" ||
        subject ||
        available
      );
    }
  }, [
    searchKey,
    query,
    type,
    subject,
    available,
  ]);

  /* ================================================================
     SCROLL TO SEARCH RESULTS
  ================================================================= */

  useEffect(() => {
    if (loading || !shouldScrollRef.current) {
      return;
    }

    if (completedSearchRef.current !== searchKey) {
      return;
    }

    shouldScrollRef.current = false;

    const frameId = window.requestAnimationFrame(() => {
      resultsRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });

    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [
    loading,
    searchKey,
    resources,
    error,
  ]);

  /* ================================================================
     UPDATE URL
  ================================================================= */

  const updateURL = useCallback(
    ({
      newQuery = query,
      newType = type,
      newSubject = subject,
      newAvailable = available,
      newPage = page,
    }: {
      newQuery?: string;
      newType?: string;
      newSubject?: string;
      newAvailable?: boolean;
      newPage?: number;
    }) => {
      const params = new URLSearchParams();

      const cleanQuery = newQuery.trim();
      const cleanSubject = newSubject.trim();

      if (cleanQuery) {
        params.set("query", cleanQuery);
      }

      if (newType && newType !== "all") {
        params.set("type", newType);
      }

      if (cleanSubject) {
        params.set("subject", cleanSubject);
      }

      if (newAvailable) {
        params.set("available", "true");
      }

      if (newPage > 1) {
        params.set("page", String(newPage));
      }

      const queryString = params.toString();

      router.push(
        queryString
          ? `${pathname}?${queryString}`
          : pathname
      );
    },
    [
      query,
      type,
      subject,
      available,
      page,
      router,
      pathname,
    ]
  );

  /* ================================================================
     SEARCH HANDLER
  ================================================================= */

  function handleSearch(value: string) {
    const cleanValue = value.trim();

    if (cleanValue !== query) {
      shouldScrollRef.current = Boolean(
        cleanValue ||
        type !== "all" ||
        subject ||
        available
      );
    }

    updateURL({
      newQuery: cleanValue,
      newPage: 1,
    });
  }

  /* ================================================================
     RESOURCE TYPE FILTER
  ================================================================= */

  function handleTypeChange(value: string) {
    if (value !== type) {
      shouldScrollRef.current = Boolean(
        query ||
        value !== "all" ||
        subject ||
        available
      );
    }

    updateURL({
      newType: value,
      newPage: 1,
    });
  }

  /* ================================================================
     SUBJECT FILTER
  ================================================================= */

  function handleSubjectChange(value: string) {
    if (value !== subject) {
      shouldScrollRef.current = Boolean(
        query ||
        type !== "all" ||
        value ||
        available
      );
    }

    updateURL({
      newSubject: value,
      newPage: 1,
    });
  }

  /* ================================================================
     AVAILABILITY FILTER
  ================================================================= */

  function handleAvailableChange(value: boolean) {
    if (value !== available) {
      shouldScrollRef.current = Boolean(
        query ||
        type !== "all" ||
        subject ||
        value
      );
    }

    updateURL({
      newAvailable: value,
      newPage: 1,
    });
  }

  /* ================================================================
     PAGINATION
  ================================================================= */

  function handlePageChange(newPage: number) {
    if (newPage < 1 || newPage > pages) {
      return;
    }

    shouldScrollRef.current = false;

    updateURL({
      newPage,
    });

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }

  /* ================================================================
     RENDER
  ================================================================= */

  return (
    <main className="min-h-screen bg-gray-50">

      {/* OPAC HERO */}

      <section className="relative overflow-hidden bg-red-900 text-white">
        <div className="absolute -right-20 -top-20 h-72 w-72 rounded-full bg-white/5" />

        <div className="absolute -bottom-32 -left-20 h-80 w-80 rounded-full bg-white/5" />

        <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <span className="inline-flex rounded-full border border-white/20 bg-white/10 px-4 py-2 text-sm font-medium backdrop-blur-sm">
              Online Public Access Catalogue
            </span>

            <h1 className="mt-5 text-4xl font-bold tracking-tight sm:text-5xl">
              Library OPAC
            </h1>

            <p className="mt-4 max-w-2xl text-base leading-7 text-red-100 sm:text-lg">
              Search and discover books, journals,
              question papers, projects, and other
              digital library resources available
              in the library catalogue.
            </p>
          </div>
        </div>
      </section>

      {/* MAIN OPAC CONTENT */}

      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">

        {/* FILTERS */}

        <div className="mt-6 rounded-3xl border border-gray-200 bg-white p-5 shadow-sm sm:p-8">
          <div className="mb-5">
            <h2 className="text-xl font-bold text-gray-900">
              Filter Resources
            </h2>

            <p className="mt-1 text-sm text-gray-500">
              Narrow your search by resource type,
              subject area, or availability.
            </p>
          </div>

          <ResourceFilters
            type={type}
            subject={subject}
            available={available}
            onTypeChange={handleTypeChange}
            onSubjectChange={handleSubjectChange}
            onAvailableChange={handleAvailableChange}
          />
        </div>
        
        
        {/* SEARCH */}

        <div className="rounded-3xl border border-gray-200 bg-white p-5 shadow-sm sm:p-8">
          <div className="mb-6">
            <h2 className="text-2xl font-bold text-gray-900">
              Search Library Catalogue
            </h2>

            <p className="mt-2 text-sm text-gray-500">
              Search by title, author, ISBN, subject,
              course code, or other catalogue information.
            </p>
          </div>

          <SearchBar
            onSearch={handleSearch}
            initialQuery={query}
          />
        </div>


        {/* RESULTS HEADER */}

        <div
          ref={resultsRef}
          className="mt-10 scroll-mt-6 flex flex-col gap-4 rounded-3xl border border-gray-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-6"
        >
          <div>
            <h2 className="text-2xl font-bold text-gray-900">
              Search Results
            </h2>

            <p className="mt-1 text-sm text-gray-500">
              {query
                ? `Showing results for "${query}"`
                : "Browse resources available in the library catalogue."}
            </p>
          </div>

          <div className="inline-flex w-fit items-center rounded-full bg-red-50 px-4 py-2 text-sm font-semibold text-red-900">
            {total.toLocaleString()}{" "}
            {total === 1 ? "Resource" : "Resources"} Found
          </div>
        </div>

        {/* RESULTS */}

        <div className="mt-6">
          {error ? (
            <div className="rounded-3xl border border-red-200 bg-red-50 p-8 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-100">
                <span className="text-xl font-bold text-red-700">
                  !
                </span>
              </div>

              <h3 className="mt-4 text-lg font-bold text-red-900">
                Unable to Load Resources
              </h3>

              <p className="mt-2 text-sm leading-6 text-red-700">
                {error}
              </p>

              <button
                type="button"
                onClick={() => {
                  void fetchResources();
                }}
                className="mt-5 rounded-xl bg-red-900 px-6 py-3 text-sm font-semibold text-white transition hover:bg-red-800"
              >
                Try Again
              </button>
            </div>
          ) : (
            <div className="rounded-3xl">
              <SearchResults
                resources={resources}
                loading={loading}
                isLoggedIn={isLoggedIn}
              />
            </div>
          )}
        </div>

        {/* PAGINATION */}

        {!loading && !error && pages > 1 && (
          <div className="mt-10 rounded-3xl border border-gray-200 bg-white p-5 shadow-sm">
            <Pagination
              page={page}
              pages={pages}
              onPageChange={handlePageChange}
            />
          </div>
        )}
      </section>
    </main>
  );
}
