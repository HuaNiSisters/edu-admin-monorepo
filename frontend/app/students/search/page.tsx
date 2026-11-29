"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Clock3, SearchIcon, X } from "lucide-react";
import {
  InputGroup,
  InputGroupAddon,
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

const SearchStudentPage = () => {
  const router = useRouter();
  const { currentUser } = useAuth();
  const [searchInput, setSearchInput] = useState("");
  const [searchHistory, setSearchHistory] = useState<string[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const historyStorageKey = currentUser?.id
    ? `student-search-history:${currentUser.id}`
    : null;
  const [activeHistoryIndex, setActiveHistoryIndex] = useState(-1);
  const [searchResults, setSearchResults] = useState<SearchStudentsResponse>(
    [],
  );
  const { run, isPending } = useAsync();

  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([
    "active",
  ]);

  const visibleHistory = useMemo(() => {
    const query = searchInput.trim().toLocaleLowerCase();
    return searchHistory
      .filter((item) => !query || item.toLocaleLowerCase().includes(query))
      .slice(0, SEARCH_HISTORY_LIMIT);
  }, [searchHistory, searchInput]);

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
      if (!historyStorageKey || query.length < 4) return;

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
    if (!historyStorageKey || query.length < 4) return;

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

  const deriveStatusFilter = (
    selected: string[],
  ): "active" | "inactive" | "all" => {
    if (selected.length === 0 || selected.length === 2) return "all";
    return selected[0] as "active" | "inactive";
  };

  const searchFromHistory = (query: string) => {
    setSearchInput(query);
    setHistoryOpen(false);
    setActiveHistoryIndex(-1);
    if (query.trim().length < 4) return;
    run(async () => {
      const result = await studentService.searchStudentsAsync(
        query,
        deriveStatusFilter(selectedStatuses),
      );
      setSearchResults(result || []);
    });
  };

  // Single shared function that re-runs the current search with current filters —
  // used by input onChange, the status toggle, AND the "+ Add" payment callback
  const refetchSearch = async () => {
    if (searchInput.length < 4) return;
    const result = await studentService.searchStudentsAsync(
      searchInput,
      deriveStatusFilter(selectedStatuses),
    );
    setSearchResults(result || []);
  };

  const onStatusToggle = (values: string[]) => {
    setSelectedStatuses(values);
    if (searchInput.length >= 4) {
      run(async () => {
        const result = await studentService.searchStudentsAsync(
          searchInput,
          deriveStatusFilter(values),
        );
        setSearchResults(result || []);
      });
    }
  };

  const onChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setHistoryOpen(true);
    setActiveHistoryIndex(-1);
    setSearchInput(event.target.value);
    if (event.target.value.length < 4) return;
    const handleQuery = async () => {
      const result = await studentService.searchStudentsAsync(
        event.target.value,
        deriveStatusFilter(selectedStatuses),
      );
      setSearchResults(result || []);
    };
    run(handleQuery);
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

  const renderHistoryMatch = (query: string) => {
    const typed = searchInput.trim();
    if (!typed) return query;
    const matchIndex = query
      .toLocaleLowerCase()
      .indexOf(typed.toLocaleLowerCase());
    if (matchIndex < 0) return query;

    return (
      <>
        {query.slice(0, matchIndex)}
        <span className="font-semibold text-foreground">
          {query.slice(matchIndex, matchIndex + typed.length)}
        </span>
        {query.slice(matchIndex + typed.length)}
      </>
    );
  };

  const onClickRow = (studentId: string) => {
    router.replace(`/student/${studentId}`);
  };

  const columns = useMemo(
    () => getColumns(() => run(refetchSearch)),
    [run, refetchSearch],
  );

  return (
    <div className="">
      <LoadingBar isLoading={isPending} />

      <div ref={searchContainerRef} className="relative">
        <InputGroup>
          <InputGroupInput
            placeholder="Search by Mobile, First Name, Last Name and Email"
            value={searchInput}
            onChange={onChange}
            onFocus={() => {
              setHistoryOpen(true);
              setActiveHistoryIndex(-1);
            }}
            onKeyDown={onSearchKeyDown}
            aria-expanded={historyOpen && searchHistory.length > 0}
            aria-controls="student-search-history"
          />
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <ToggleGroup
            type="multiple"
            value={selectedStatuses}
            onValueChange={onStatusToggle}
          >
            <ToggleGroupItem value="active">Active</ToggleGroupItem>
            <ToggleGroupItem value="inactive">Inactive</ToggleGroupItem>
          </ToggleGroup>
        </InputGroup>

        {historyOpen && searchHistory.length > 0 && (
          <div
            id="student-search-history"
            className="absolute left-0 right-0 top-full z-50 mt-1 overflow-hidden rounded-2xl border bg-popover text-popover-foreground shadow-lg"
          >
            {visibleHistory.length ? (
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
                      <span className="truncate">{renderHistoryMatch(query)}</span>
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
            ) : (
              <p className="px-4 py-3 text-sm text-muted-foreground">
                No matching recent searches
              </p>
            )}
          </div>
        )}
      </div>

      {!!searchInput && !isPending && searchResults.length === 0 && (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <div className="w-12 h-12 rounded-xl bg-muted flex items-center justify-center mb-4">
            <SearchIcon className="w-5 h-5 text-muted-foreground" />
          </div>
          <p className="text-base font-medium text-foreground">
            No results found for &quot;{searchInput}&quot;
          </p>
        </div>
      )}

      <div className="py-4">
        {!!searchInput && !isPending && searchResults.length > 0 && (
          <DataTable
            columns={columns}
            data={searchResults}
            onRowClick={(row) => onClickRow(row.student_id)}
          />
        )}
      </div>
    </div>
  );
};

export default SearchStudentPage;
