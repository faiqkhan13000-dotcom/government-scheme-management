import Link from "next/link";

export function offsetFor(page?: string, size = 25) {
  const index = Number(page);
  return Number.isSafeInteger(index) && index > 0 && index <= 1000000 ? (index - 1) * size : 0;
}

export function Pager({ skip, more, path, size = 25 }: { skip: number; more: boolean; path: string; size?: number }) {
  const url = (page: number) => path + (path.includes("?") ? "&" : "?") + "page=" + page;
  const page = skip / size + 1;
  if (!more && !skip) return null;
  return <nav aria-label="Pagination" className="flex justify-between text-sm font-semibold text-primary">
    {skip > 0 && <Link href={url(page - 1)}>Previous</Link>}
    <span>Page {page}</span>
    {more && <Link href={url(page + 1)}>Next</Link>}
  </nav>;
}
