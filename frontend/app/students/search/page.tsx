"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Clock3, SearchIcon, X } from "lucide-react";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { studentService } from "@/lib/services";
import { useAsync } from "@/hooks/use-async";
import { SearchStudentsResponse } from "@/lib/api/types/person/student";
import { useRouter } from "next/navigation";
import { DataTable } from "@/components/ui/data-table";
import { getColumns } from "./columns";
import { LoadingBar } from "@/components/loading-bar";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useAuth } from "@/hooks/use-auth";

const SEARCH_HISTORY_LIMIT = 5;
const MIN_SEARCH_LENGTH = 3;
const SEARCH_PAGE_STATE_KEY = "studentSearchPage";

function deriveStatusFilter(
  selected: string[],
): "active" | "inactive" | "all" {
  if (selected.length === 0 || selected.length === 2) return "all";
  return selected[0] as "active" | "inactive";
}

const SearchStudentPage = () => {
  const router = useRouter();
  const { currentUser } = useAuth();
  const [searchInput, setSearchInput] = useState("");
  const [searchHistory, setSearchHistory] = useState<string[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const searchRequestIdRef = useRef(0);
  const historyStorageKey = currentUser?.id
    ? `student-search-history:${currentUser.id}`
    : null;
  const [activeHistoryIndex, setActiveHistoryIndex] = useState(-1);
  const [searchResults, setSearchResults] = useState<SearchStudentsResponse>(
    [],
  );
  const { run, isPending } = useAsync();

  const [selectedFilters, setSelectedFilters] = useState<string[]>(["active"]);
  const selectedStatuses = useMemo(
    () =>
      selectedFilters.filter(
        (filter): filter is "active" | "inactive" =>
          filter === "active" || filter === "inactive",
      ),
    [selectedFilters],
  );
  const trialOnly = selectedFilters.includes("trial");

  useEffect(() => {
    const saved = window.history.state?.[SEARCH_PAGE_STATE_KEY];
    if (!saved || typeof saved.query !== "string" || !Array.isArray(saved.filters)) return;

    setSearchInput(saved.query);
    setSelectedFilters(saved.filters.filter(
      (filter: unknown): filter is string =>
        filter === "active" || filter === "inactive" || filter === "trial",
    ));
    if (saved.query) {
      const frame = window.requestAnimationFrame(() => searchInputRef.current?.focus({ preventScroll: true }));
      return () => window.cancelAnimationFrame(frame);
    }
  }, []);

  useEffect(() => {
    const query = searchInput.trim();
    const requestId = ++searchRequestIdRef.current;
    if (query.length < MIN_SEARCH_LENGTH) {
      setSearchResults([]);
      return;
    }

    const timeout = window.setTimeout(() => {
      run(async () => {
        const result = await studentService.searchStudentsAsync(
          query,
          deriveStatusFilter(selectedStatuses),
        );
        if (requestId === searchRequestIdRef.current) {
          setSearchResults(result || []);
        }
      });
    }, 250);

    return () => window.clearTimeout(timeout);
  }, [run, searchInput, selectedStatuses]);

  const visibleHistory = searchHistory.slice(0, SEARCH_HISTORY_LIMIT);
  const showHistory =
    historyOpen && searchInput.length === 0 && searchHistory.length > 0;

  useEffect(() => {
    setSearchHistory([]);
    if (!historyStorageKey) return;

    try {
      const savedHistory = JSON.parse(
        window.localStorage.getItem(historyStorageKey) ?? "[]",
      );
      if (Array.isArray(savedHistory)) {
        setSearchHistory(
          savedHistory
            .filter((item): item is string => typeof item === "string")
            .slice(0, SEARCH_HISTORY_LIMIT),
        );
      }
    } catch {
      setSearchHistory([]);
    }
  }, [historyStorageKey]);

  const saveSearchToHistory = useCallback(
    (value: string) => {
      const query = value.trim();
      if (!historyStorageKey || query.length < MIN_SEARCH_LENGTH) return;

      setSearchHistory((current) => {
        const next = [
          query,
          ...current.filter(
            (item) => item.toLocaleLowerCase() !== query.toLocaleLowerCase(),
          ),
        ].slice(0, SEARCH_HISTORY_LIMIT);
        try {
          window.localStorage.setItem(historyStorageKey, JSON.stringify(next));
        } catch {
          // Search history remains available for this page even if storage is blocked.
        }
        return next;
      });
    },
    [historyStorageKey],
  );

  useEffect(() => {
    const query = searchInput.trim();
    if (!historyStorageKey || query.length < MIN_SEARCH_LENGTH) return;

    const timeout = window.setTimeout(
      () => saveSearchToHistory(query),
      700,
    );
    return () => window.clearTimeout(timeout);
  }, [historyStorageKey, saveSearchToHistory, searchInput]);

  useEffect(() => {
    if (!historyOpen) return;
    const closeWhenClickingOutside = (event: MouseEvent) => {
      if (
        event.target instanceof Node &&
        !searchContainerRef.current?.contains(event.target)
      ) {
        setHistoryOpen(false);
      }
    };
    document.addEventListener("mousedown", closeWhenClickingOutside);
    return () =>
      document.removeEventListener("mousedown", closeWhenClickingOutside);
  }, [historyOpen]);

  const deleteHistoryItem = (query: string) => {
    if (!historyStorageKey) return;
    setActiveHistoryIndex(-1);
    setSearchHistory((current) => {
      const next = current.filter((item) => item !== query);
      try {
        window.localStorage.setItem(historyStorageKey, JSON.stringify(next));
      } catch {
        // Keep the visible history updated if storage is blocked.
      }
      return next;
    });
  };

  const searchFromHistory = (query: string) => {
    setSearchInput(query);
    setHistoryOpen(false);
    setActiveHistoryIndex(-1);
  };

  const clearSearch = () => {
    searchRequestIdRef.current += 1;
    setSearchInput("");
    setSearchResults([]);
    setHistoryOpen(true);
    setActiveHistoryIndex(-1);
    window.requestAnimationFrame(() => searchInputRef.current?.focus());
  };

  // Single shared function that re-runs the current search with current filters —
  // used by input onChange, the status toggle, AND the "+ Add" payment callback
  const refetchSearch = async () => {
    const query = searchInput.trim();
    if (query.length < MIN_SEARCH_LENGTH) return;
    const requestId = ++searchRequestIdRef.current;
    const result = await studentService.searchStudentsAsync(
      query,
      deriveStatusFilter(selectedStatuses),
    );
    if (requestId === searchRequestIdRef.current) {
      setSearchResults(result || []);
    }
  };

  const onFilterToggle = (values: string[]) => {
    setSelectedFilters(values);
  };

  const onChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setHistoryOpen(event.target.value.length === 0);
    setActiveHistoryIndex(-1);
    setSearchInput(event.target.value);
  };

  const onSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      setHistoryOpen(false);
      setActiveHistoryIndex(-1);
      return;
    }
    if (!historyOpen || visibleHistory.length === 0) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveHistoryIndex((index) => (index + 1) % visibleHistory.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveHistoryIndex((index) =>
        index <= 0 ? visibleHistory.length - 1 : index - 1,
      );
    } else if (event.key === "Enter" && activeHistoryIndex >= 0) {
      event.preventDefault();
      searchFromHistory(visibleHistory[activeHistoryIndex]);
    }
  };

  const onClickRow = (studentId: string) => {
    // Keep the search on this history entry so Back restores it without
    // putting student names or contact details in the URL.
    window.history.replaceState(
      {
        ...window.history.state,
        [SEARCH_PAGE_STATE_KEY]: { query: searchInput, filters: selectedFilters },
      },
      "",
    );
    router.push(`/student/${studentId}`);
  };

  const columns = useMemo(
    () => getColumns(() => run(refetchSearch)),
    [run, refetchSearch],
  );
  const visibleSearchResults = useMemo(
    () => searchResults.filter((student) => !trialOnly || student.is_on_trial),
    [searchResults, trialOnly],
  );

  return (
    <div className="">
      <LoadingBar isLoading={isPending} />

      <div ref={searchContainerRef} className="relative">
        <InputGroup className={showHistory ? "rounded-b-none border-b-0" : undefined}>
          <InputGroupInput
            ref={searchInputRef}
            placeholder="Search by Mobile, First Name, Last Name and Email"
            value={searchInput}
            onChange={onChange}
            onFocus={() => {
              setHistoryOpen(searchInput.length === 0);
              setActiveHistoryIndex(-1);
            }}
            onKeyDown={onSearchKeyDown}
            aria-expanded={showHistory}
            aria-controls="student-search-history"
          />
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          {searchInput && (
            <InputGroupAddon align="inline-end" className="order-none">
              <InputGroupButton
                aria-label="Clear search"
                title="Clear search"
                onMouseDown={(event) => event.preventDefault()}
                onClick={clearSearch}
              >
                <X aria-hidden="true" />
              </InputGroupButton>
            </InputGroupAddon>
          )}
          <ToggleGroup
            type="multiple"
            value={selectedFilters}
            onValueChange={onFilterToggle}
            aria-label="Filter students by status and 5-week trial"
          >
            <ToggleGroupItem value="active">Active</ToggleGroupItem>
            <ToggleGroupItem value="inactive">Inactive</ToggleGroupItem>
            <ToggleGroupItem value="trial">5-week trial</ToggleGroupItem>
          </ToggleGroup>
        </InputGroup>

        {showHistory && (
          <div
            id="student-search-history"
            className="w-full overflow-hidden rounded-b-md rounded-t-none border border-t-0 bg-popover text-popover-foreground shadow-lg"
          >
            <ul aria-label="Search suggestions" className="max-h-60 overflow-y-auto p-1">
              {visibleHistory.map((query, index) => (
                  <li
                    key={query}
                    className={`group flex items-center rounded-lg ${activeHistoryIndex === index ? "bg-gray-100 dark:bg-white/10" : "hover:bg-gray-100 dark:hover:bg-white/10"}`}
                  >
                    <button
                      type="button"
                      className="flex min-w-0 flex-1 items-center gap-3 truncate px-3 py-2.5 text-left text-sm"
                      aria-current={activeHistoryIndex === index ? "true" : undefined}
                      onClick={() => searchFromHistory(query)}
                    >
                      <Clock3 className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <span className="truncate">{query}</span>
                    </button>
                    <button
                      type="button"
                      className="mr-2 rounded-full p-1.5 text-muted-foreground opacity-70 transition-opacity hover:bg-background hover:text-foreground sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100"
                      aria-label={`Delete ${query} from search history`}
                      title="Delete from history"
                      onClick={() => deleteHistoryItem(query)}
                    >
                      <X className="size-4" aria-hidden="true" />
                    </button>
                  </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {!!searchInput && !isPending && visibleSearchResults.length === 0 && (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <div className="w-12 h-12 rounded-xl bg-muted flex items-center justify-center mb-4">
            <SearchIcon className="w-5 h-5 text-muted-foreground" />
          </div>
          <p className="text-base font-medium text-foreground">
            {trialOnly && searchResults.length > 0
              ? `No students on a 5-week trial found for "${searchInput}"`
              : `No results found for "${searchInput}"`}
          </p>
        </div>
      )}

      <div className="py-4">
        {!!searchInput && !isPending && visibleSearchResults.length > 0 && (
          <DataTable
            columns={columns}
            data={visibleSearchResults}
            onRowClick={(row) => onClickRow(row.student_id)}
          />
        )}
      </div>
    </div>
  );
};

export default SearchStudentPage;
