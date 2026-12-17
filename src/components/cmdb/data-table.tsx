"use client";
import {
  columnVisibilityFeature,
  createPaginatedRowModel,
  createSortedRowModel,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  tableFeatures,
  useTable,
  type ColumnDef,
  type RowSelectionState,
} from "@tanstack/react-table";
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Columns3,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useSession } from "@/stores/session";
import { SimpleSelect, toOptions } from "./controls";
import { EmptyState } from "./states";

const features = tableFeatures({
  rowSortingFeature,
  rowPaginationFeature,
  rowSelectionFeature,
  columnVisibilityFeature,
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
});

export interface Column<T> {
  id: string;
  header: string;
  /** Used for sorting, and shown when `cell` is not given. */
  value: (row: T) => string | number;
  cell?: (row: T) => React.ReactNode;
  hidden?: boolean;
  align?: "right";
}

interface DataTableProps<T extends { id: string }> {
  rows: T[];
  columns: Column<T>[];
  onRowClick?: (row: T) => void;
  toolbar?: React.ReactNode;
  empty?: React.ReactNode;
  pageSize?: number;
  /** Adds checkboxes; receives the selected rows and a function that clears the selection. */
  bulkActions?: (selected: T[], clear: () => void) => React.ReactNode;
  initialSort?: { id: string; desc: boolean };
  showColumnToggle?: boolean;
}

export function DataTable<T extends { id: string }>({
  rows,
  columns,
  onRowClick,
  toolbar,
  empty,
  pageSize = 12,
  bulkActions,
  initialSort,
  showColumnToggle = true,
}: DataTableProps<T>) {
  const t = useT();
  const compact = useSession((s) => s.compact);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const defs = useMemo<ColumnDef<typeof features, T>[]>(
    () =>
      columns.map((c) => ({
        id: c.id,
        accessorFn: c.value,
        header: c.header,
        sortFn: (a, b, id) => {
          const [x, y] = [a.getValue(id), b.getValue(id)];
          return typeof x === "number" && typeof y === "number"
            ? x - y
            : String(x).localeCompare(String(y), "en", { numeric: true });
        },
      })),
    [columns],
  );
  const byId = useMemo(() => new Map(columns.map((c) => [c.id, c])), [columns]);

  const table = useTable({
    features,
    data: rows,
    columns: defs,
    getRowId: (row: T) => row.id,
    enableMultiSort: false,
    state: { rowSelection },
    onRowSelectionChange: setRowSelection,
    initialState: {
      pagination: { pageIndex: 0, pageSize },
      sorting: initialSort ? [initialSort] : [],
      columnVisibility: Object.fromEntries(
        columns.filter((c) => c.hidden).map((c) => [c.id, false]),
      ),
    },
  });

  const pageRows = table.getRowModel().rows;
  const visible = table.getAllLeafColumns().filter((c) => c.getIsVisible());
  const selected = bulkActions ? rows.filter((r) => rowSelection[r.id]) : [];
  const { pageIndex, pageSize: size } = table.state.pagination;
  const draw = (row: T, id: string) => {
    const c = byId.get(id);
    return c ? (c.cell ? c.cell(row) : c.value(row)) : null;
  };
  const open = (row: T) => (e: React.MouseEvent) => {
    if (!(e.target as HTMLElement).closest("a,button,[role=checkbox],input")) onRowClick?.(row);
  };

  return (
    <div className="flex flex-col gap-3">
      {(toolbar || showColumnToggle) && (
        <div className="flex flex-wrap items-center gap-2">
          {toolbar}
          {showColumnToggle && (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="outline"
                    size="sm"
                    className="ml-auto hidden rounded-full md:inline-flex"
                  />
                }
              >
                <Columns3 />
                {t("Columns")}
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                {table.getAllLeafColumns().map((c) => (
                  <DropdownMenuCheckboxItem
                    key={c.id}
                    checked={c.getIsVisible()}
                    onCheckedChange={(v) => c.toggleVisibility(Boolean(v))}
                    closeOnClick={false}
                  >
                    {t(byId.get(c.id)?.header ?? c.id)}
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      )}
      {bulkActions && selected.length > 0 && (
        <div className="glass flex flex-wrap items-center gap-2 border-primary/50! px-3 py-2 text-sm">
          <span className="mr-2 font-medium tabular-nums">{selected.length} selected</span>
          {bulkActions(selected, () => setRowSelection({}))}
          <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setRowSelection({})}>
            Clear selection
          </Button>
        </div>
      )}
      {rows.length === 0 ? (
        (empty ?? (
          <EmptyState
            title="Nothing to show"
            text="There are no records yet, or none match your filters."
          />
        ))
      ) : (
        <>
          <div className="glass hidden overflow-hidden md:block">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  {bulkActions && (
                    <TableHead className="w-10 pl-4">
                      <Checkbox
                        aria-label="Select page"
                        checked={table.getIsAllPageRowsSelected()}
                        indeterminate={
                          table.getIsSomePageRowsSelected() && !table.getIsAllPageRowsSelected()
                        }
                        onCheckedChange={(v) => table.toggleAllPageRowsSelected(Boolean(v))}
                      />
                    </TableHead>
                  )}
                  {visible.map((c) => {
                    const sorted = c.getIsSorted();
                    const right = byId.get(c.id)?.align === "right";
                    return (
                      <TableHead
                        key={c.id}
                        aria-sort={
                          sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : "none"
                        }
                        className={cn("first:pl-4", right && "text-right")}
                      >
                        <button
                          type="button"
                          className={cn(
                            "inline-flex items-center gap-1 rounded text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2",
                            sorted && "text-foreground",
                          )}
                          onClick={() => c.toggleSorting()}
                        >
                          {t(byId.get(c.id)?.header ?? "")}
                          {sorted === "asc" ? (
                            <ArrowUp className="size-3" />
                          ) : sorted === "desc" ? (
                            <ArrowDown className="size-3" />
                          ) : (
                            <ChevronsUpDown className="size-3 opacity-40" />
                          )}
                        </button>
                      </TableHead>
                    );
                  })}
                </TableRow>
              </TableHeader>
              <TableBody>
                {pageRows.map((row) => (
                  <TableRow
                    key={row.id}
                    data-state={row.getIsSelected() ? "selected" : undefined}
                    onClick={onRowClick && open(row.original)}
                    tabIndex={onRowClick ? 0 : undefined}
                    onKeyDown={(e) => {
                      if (onRowClick && e.key === "Enter" && e.target === e.currentTarget)
                        onRowClick(row.original);
                    }}
                    className={cn(
                      "focus-visible:outline-2 focus-visible:-outline-offset-2",
                      onRowClick && "cursor-pointer",
                    )}
                  >
                    {bulkActions && (
                      <TableCell className="pl-4">
                        <Checkbox
                          aria-label="Select row"
                          checked={row.getIsSelected()}
                          onCheckedChange={(v) => row.toggleSelected(Boolean(v))}
                        />
                      </TableCell>
                    )}
                    {visible.map((c) => (
                      <TableCell
                        key={c.id}
                        className={cn(
                          "max-w-72 truncate first:pl-4",
                          compact ? "py-1.5" : "py-2.5",
                          byId.get(c.id)?.align === "right" && "text-right tabular-nums",
                        )}
                      >
                        {draw(row.original, c.id)}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <ul data-cards className="flex flex-col gap-2 md:hidden">
            {pageRows.map((row) => (
              <li key={row.id} className="glass p-3" onClick={onRowClick && open(row.original)}>
                <div className="flex items-center gap-2 font-medium">
                  {bulkActions && (
                    <Checkbox
                      aria-label="Select row"
                      checked={row.getIsSelected()}
                      onCheckedChange={(v) => row.toggleSelected(Boolean(v))}
                    />
                  )}
                  <div className="min-w-0 flex-1 truncate">
                    {visible[0] && draw(row.original, visible[0].id)}
                  </div>
                </div>
                <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                  {visible.slice(1, 7).map((c) => (
                    <div key={c.id} className="min-w-0">
                      <dt className="text-muted-foreground">{t(byId.get(c.id)?.header ?? "")}</dt>
                      <dd className="mt-0.5 truncate">{draw(row.original, c.id)}</dd>
                    </div>
                  ))}
                </dl>
                {onRowClick && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-3 w-full"
                    onClick={() => onRowClick(row.original)}
                  >
                    Open
                  </Button>
                )}
              </li>
            ))}
          </ul>
          {rows.length > Math.min(size, 10) && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-1 text-sm text-muted-foreground">
              <span className="tabular-nums">
                {pageIndex * size + 1}–{Math.min(rows.length, (pageIndex + 1) * size)} of{" "}
                {rows.length}
              </span>
              <div className="flex items-center gap-2">
                <SimpleSelect
                  label="Rows per page"
                  className="w-20"
                  value={String(size)}
                  onChange={(v) => table.setPageSize(Number(v))}
                  options={toOptions([...new Set([pageSize, 25, 50, 100])].map(String))}
                />
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Previous page"
                  disabled={!table.getCanPreviousPage()}
                  onClick={() => table.previousPage()}
                >
                  <ChevronLeft />
                </Button>
                <span className="tabular-nums">
                  {pageIndex + 1} / {table.getPageCount()}
                </span>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Next page"
                  disabled={!table.getCanNextPage()}
                  onClick={() => table.nextPage()}
                >
                  <ChevronRight />
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
