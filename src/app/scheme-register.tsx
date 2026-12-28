"use client";

import Link from "next/link";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, FolderOpen, Search, SlidersHorizontal, Trash2, X } from "lucide-react";
import { useState } from "react";
import { selectClassName } from "@/components/form-field";
import { FormDialog } from "@/components/form-dialog";
import { ManagementForm } from "@/components/management-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { deleteScheme } from "./schemes/actions";

type Row = {
  id: string; code: string; title: string; category: string; cost: string;
  wing: string | null; district: string | null; milestones: number; tasks: number; taskCount: number; activities: number;
};

const pageSize = 10;
const columns = {
  title: "Scheme name", category: "Category", cost: "Approved cost",
  milestones: "Milestones", tasks: "Pending tasks", activities: "Activities",
};
type Sort = keyof typeof columns | "code";
const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

function compare(a: Row, b: Row, key: Sort) {
  if (key === "cost") return collator.compare(a.cost, b.cost);
  if (key === "milestones" || key === "activities" || key === "tasks") return a[key] - b[key];
  return collator.compare(a[key], b[key]);
}

export function SchemeRegister({ rows, archived, anchor, canDelete }: { rows: Row[]; canDelete: boolean; archived: boolean; anchor: string }) {
  const [term, setTerm] = useState("");
  const [category, setCategory] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sort, setSort] = useState<Sort>("code");
  const [ascending, setAscending] = useState(true);
  const [page, setPage] = useState(1);
  const search = term.trim().toLowerCase();
  const filtered = rows.filter((row) => (!category || row.category === category)
    && (!search || [row.title, row.code, row.category, row.wing, row.district].some((value) => value?.toLowerCase().includes(search))));
  if (sort !== "code" || !ascending) filtered.sort((a, b) => compare(a, b, sort) * (ascending ? 1 : -1));

  const total = filtered.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(page, pages);
  const from = (current - 1) * pageSize;
  const activeFilters = Number(!!category);
  function sortBy(key: Sort) {
    setAscending(key === sort ? !ascending : true);
    setSort(key);
    setPage(1);
  }
  function reset() {
    setCategory(""); setTerm(""); setPage(1);
  }

  return (
    <section id="schemes" aria-label="Development schemes" className="panel register">
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5 lg:px-6">
        <h2 className="text-lg font-semibold tracking-tight">{archived ? "Archived schemes" : "Development schemes"}</h2>
        <div className="flex w-full items-center gap-2 sm:w-auto sm:gap-3">
          <label className="relative min-w-0 flex-1 sm:w-60 xl:w-72">
            <span className="sr-only">Search schemes</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground" size={16} />
            <Input type="search" placeholder="Search schemes…" value={term} onChange={(event) => { setTerm(event.target.value); setPage(1); }} className="h-10 pl-9" />
          </label>
          <Button variant="outline" aria-expanded={filtersOpen} aria-controls="filters" onClick={() => setFiltersOpen(!filtersOpen)}>
            <SlidersHorizontal /> Filters{activeFilters ? ` (${activeFilters})` : ""}
          </Button>
        </div>
      </div>
      <div className="register-sort px-4 pb-4 sm:px-6">
        <div className="flex items-center gap-3 text-sm font-medium">
          <label className="shrink-0" htmlFor="scheme-order">Sort by</label>
          <select id="scheme-order" className={selectClassName} value={sort} onChange={(e) => sortBy(e.target.value as Sort)}>
            <option value="code">Scheme code</option>
            {Object.entries(columns).map(([key, title]) => <option value={key} key={key}>{title}</option>)}
          </select>
          <Button variant="outline" size="icon" aria-label={ascending ? "Sort descending" : "Sort ascending"} onClick={() => sortBy(sort)}>
            {ascending ? <ArrowUp /> : <ArrowDown />}
          </Button>
        </div>
      </div>
      <div id="filters" hidden={!filtersOpen} className="border-t bg-muted/40">
        <div className="flex flex-wrap items-end gap-3 p-4 sm:px-6">
          <label className="grid min-w-0 max-w-full gap-1.5 text-sm font-medium">Category
            <select className={selectClassName} value={category} onChange={(event) => {setCategory(event.target.value); setPage(1);}}>
              <option value="">All categories</option>
              {[...new Set(rows.map(row => row.category))].sort().map((value) => <option key={value}>{value}</option>)}
            </select>
          </label>
          <Button variant="ghost" onClick={reset}><X /> Clear</Button>
        </div>
      </div>
      {total > 0 ? (
        <Table className={canDelete ? "scheme-table with-delete" : "scheme-table"}>
          <TableHeader>
            <TableRow>
              {(Object.keys(columns) as (keyof typeof columns)[]).map((key) => {
                const Icon = sort !== key ? ArrowUpDown : ascending ? ArrowUp : ArrowDown;
                return (
                  <TableHead key={key} scope="col" aria-sort={sort === key ? (ascending ? "ascending" : "descending") : undefined}>
                    <button className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-sm hover:text-primary" onClick={() => sortBy(key)}>
                      <span>{columns[key]}{key === "cost" && <span className="block text-[11px] font-medium">(PKR M)</span>}</span>
                      {(key === "title" || sort === key) && <Icon size={13} aria-hidden="true" />}
                    </button>
                  </TableHead>
                );
              })}
              <TableHead><span className="sr-only">{canDelete ? "Actions" : "Open scheme"}</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.slice(from, from + pageSize).map((scheme) => (
              <TableRow key={scheme.id}>
                <TableCell>
                  <Link href={`/schemes/${scheme.id}${anchor}`} className="scheme-link font-semibold leading-snug hover:text-primary">
                    {scheme.title}
                    <span className="mt-1 block text-xs font-normal tracking-wide text-muted-foreground">{scheme.code}</span>
                  </Link>
                </TableCell>
                <TableCell data-label="Category" className="text-muted-foreground">{scheme.category}</TableCell>
                <TableCell data-label="Approved cost (PKR M)" className="font-medium">{scheme.cost.replace(/\B(?=(\d{3})+\.)/g, ",")}</TableCell>
                <TableCell data-label="Milestones">{scheme.milestones}</TableCell>
                <TableCell data-label="Pending tasks">{scheme.tasks}</TableCell>
                <TableCell data-label="Existing activities">{scheme.activities}</TableCell>
                <TableCell>
                  {canDelete ? (
                    <FormDialog title="Delete Scheme" icon={<Trash2 className="text-destructive" />} iconOnly
                      variant="ghost" description={`${scheme.code} · ${scheme.title}`}>
                      <ManagementForm action={deleteScheme.bind(null, scheme.id, scheme.taskCount)} submit="Delete Scheme" destructive>
                        <p className="text-sm">
                          {scheme.taskCount === 0
                            ? "This scheme has no tasks."
                            : `All ${scheme.taskCount} related ${scheme.taskCount === 1 ? "task" : "tasks"} will be permanently deleted, including completed tasks.`}
                          {" "}Deleting this scheme also removes its assignments, financial records, milestones, activities,
                          approvals, procurement records and document links. This cannot be undone.
                        </p>
                        <label className="flex items-start gap-2 text-sm">
                          <input type="checkbox" name="confirm" required /> Permanently delete {scheme.code} and its related records.
                        </label>
                      </ManagementForm>
                    </FormDialog>
                  ) : <ChevronRight size={17} className="text-muted-foreground" aria-hidden="true" />}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <div className="grid justify-items-center gap-3 border-t p-10 text-center text-sm text-muted-foreground">
          <FolderOpen aria-hidden="true" size={30} />
          {rows.length ? "No matching schemes." : archived ? "No archived schemes." : "No schemes available."}
          {(term || activeFilters > 0) && <Button variant="outline" onClick={reset}>Clear search and filters</Button>}
        </div>
      )}
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-[13px] text-muted-foreground sm:px-6">
        <p aria-live="polite">Showing {total ? from + 1 : 0}–{Math.min(from + pageSize, total)} of {total} {total === 1 ? "scheme" : "schemes"}</p>
        {pages > 1 && <nav className="flex items-center gap-2" aria-label="Scheme pages">
          <Button variant="outline" aria-label="Previous page" size="icon" disabled={current === 1} onClick={() => setPage(current - 1)}><ChevronLeft /></Button>
          {current} / {pages}
          <Button variant="outline" aria-label="Next page" size="icon" disabled={current === pages} onClick={() => setPage(current + 1)}><ChevronRight /></Button>
        </nav>}
      </footer>
    </section>
  );
}
