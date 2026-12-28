"use client";

import { Archive, ChevronDown, ChevronRight, ClipboardCheck, FileSignature, FileText, FolderOpen, LayoutDashboard, ListChecks, LogOut, Mail, Menu, PanelLeft, X, CalendarDays } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { signOut } from "@/app/sign-in/actions";
import { documentCategories } from "@/lib/document-categories";
import { cn } from "@/lib/utils";

const sections = {
  tasks: { label: "Tasks", icon: ListChecks },
  PC1: { label: documentCategories.PC1, icon: FileText },
  RFB: { label: documentCategories.RFB, icon: ClipboardCheck },
  LETTER: { label: documentCategories.LETTER, icon: Mail },
  CONTRACT_AGREEMENT: { label: documentCategories.CONTRACT_AGREEMENT, icon: FileSignature },
};

export type Shortcut = keyof typeof sections;
type Page = "dashboard" | "schemes" | "archive" | "new" | "scheme" | Shortcut;

const navigation = {
  dashboard: { label: "Dashboard", icon: LayoutDashboard, href: "/" },
  schemes: { label: "Schemes", icon: FolderOpen, href: "/?view=schemes" },
  archive: { label: "Archived schemes", icon: Archive, href: "/?archived=1" },
  ...sections,
};

export function Brand() {
  return (
    <div className="flex items-center gap-3 text-white">
      <span className="text-[29px] font-bold tracking-[-0.045em]">SMS</span>
      <span className="border-l border-white/30 pl-3 text-[13px] font-medium leading-[1.35]">
        Scheme Management<br />System
      </span>
    </div>
  );
}

type User = { name: string; role: string };

export function PortalShell({ children, user, page, scheme, date }: {
  children: ReactNode;
  user: User;
  page: Page;
  scheme?: { id: string; code: string; archived: boolean };
  date: string;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [fragment, setFragment] = useState("");
  const drawer = useRef<HTMLDialogElement>(null);
  const profile = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const sync = () => setFragment(location.hash.slice(1));
    sync();
    const dismiss = (event: Event) => {
      if (event instanceof KeyboardEvent && event.key !== "Escape") return;
      if (event instanceof MouseEvent && profile.current?.contains(event.target as Node)) return;
      if (profile.current?.open) {
        profile.current.open = false;
        if (event instanceof KeyboardEvent) profile.current.querySelector("summary")?.focus();
      }
    };
    window.addEventListener("hashchange", sync);
    document.addEventListener("click", dismiss);
    document.addEventListener("keydown", dismiss);
    return () => {
      window.removeEventListener("hashchange", sync);
      document.removeEventListener("click", dismiss);
      document.removeEventListener("keydown", dismiss);
    };
  }, []);

  const initials = user.name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join("").toUpperCase();
  const role = user.role.toLowerCase().replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
  const inSchemes = page === "scheme" || page === "new";
  const title = scheme?.code ?? (page === "new" || page === "scheme" ? "Add scheme" : navigation[page].label);
  const current = scheme && fragment.startsWith("documents-") ? fragment.slice("documents-".length)
    : scheme && fragment === "tasks" ? "tasks" : inSchemes ? "schemes" : page;

  function sidebar(compact: boolean) {
    function item(key: keyof typeof navigation) {
      const entry = navigation[key];
      const Icon = entry.icon;
      const anchor = key === "tasks" ? "tasks" : `documents-${key}`;
      const href = "href" in entry ? entry.href : scheme ? `/schemes/${scheme.id}#${anchor}` : `/?section=${key}`;
      return (
        <Link key={key} href={href} title={compact ? entry.label : undefined}
          onClick={() => { drawer.current?.close(); setFragment(href.split("#")[1] ?? ""); }}
          aria-current={current === key ? "page" : undefined}
          className={cn("nav-item", compact && "justify-center px-0")}>
          <Icon aria-hidden="true" /><span className={compact ? "sr-only" : undefined}>{entry.label}</span>
        </Link>
      );
    }
    return (
      <>
        <div className="flex min-h-[76px] shrink-0 items-center justify-between border-b border-white/15 px-5">
          <Link href="/" aria-label="Scheme Management System dashboard" onClick={() => drawer.current?.close()}>
            {compact ? <span className="text-lg font-bold">SMS</span> : <Brand />}
          </Link>
          <button className="grid size-9 place-items-center rounded-md hover:bg-white/10 lg:hidden" aria-label="Close navigation" onClick={() => drawer.current?.close()}><X size={20} /></button>
        </div>
        <nav className="flex-1 overflow-y-auto px-3.5 py-7" aria-label="Main">
          <h2 className={compact ? "sr-only" : "nav-label"}>Main menu</h2>
          <div className="space-y-1">
            {item("dashboard")}{item("schemes")}{item("tasks")}{item("archive")}
          </div>
          <div className="mx-3 my-6 border-t border-white/15" />
          <h2 className={compact ? "sr-only" : "nav-label"}>Documents</h2>
          <div className="space-y-1">
            {Object.keys(documentCategories).map((key) => item(key as Shortcut))}
          </div>
        </nav>
        <form action={signOut} className="relative mx-3.5 border-t border-white/15 py-4">
          <button type="submit" aria-label="Sign out" title="Sign out" className={cn("nav-item w-full", compact && "justify-center px-0")}>
            <LogOut aria-hidden="true" />{!compact && "Sign out"}
          </button>
        </form>
      </>
    );
  }

  return (
    <div className={cn("portal", collapsed && "portal-collapsed")}>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:bg-white focus:p-3">Skip to content</a>
      <aside id="sidebar" className="portal-sidebar fixed inset-y-0 left-0 z-40 hidden flex-col lg:flex">{sidebar(collapsed)}</aside>
      <dialog ref={drawer} className="portal-sidebar fixed inset-y-0 left-0 z-50 m-0 h-dvh max-h-dvh w-[min(20rem,94vw)] max-w-none flex-col open:flex backdrop:bg-black/40"
        onClick={(event) => { if (event.currentTarget === event.target) drawer.current?.close(); }} aria-label="Navigation">
        {sidebar(false)}
      </dialog>
      <div className="portal-workspace">
        <header className="sticky top-0 z-30 flex h-16 lg:static items-center justify-between gap-3 border-b bg-white px-4 sm:h-[76px] sm:px-7 xl:px-9">
          <div className="flex min-w-0 items-center gap-3 sm:gap-5">
            <button className="header-control lg:hidden" aria-label="Open navigation" onClick={() => drawer.current?.showModal()}><Menu size={21} /></button>
            <button className="header-control hidden lg:grid" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-controls="sidebar" aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}><PanelLeft size={20} /></button>
            <span aria-hidden="true" className="h-5 w-px bg-border" />
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
              <Link className="shrink-0 text-muted-foreground hover:text-primary" href="/"><span className="hidden xl:inline">Scheme Management System</span><span className="xl:hidden">SMS</span></Link>
              <ChevronRight aria-hidden="true" size={15} className="shrink-0 text-muted-foreground" />
              {inSchemes && <Link className="hidden shrink-0 text-muted-foreground hover:text-primary sm:contents" href={scheme?.archived ? "/?archived=1" : "/?view=schemes"}>Schemes <ChevronRight aria-hidden="true" size={15} /></Link>}
              <span className="truncate font-medium" aria-current="page">{title}</span>
            </nav>
          </div>
          <div className="flex shrink-0 items-center gap-6">
            <span className="hidden items-center gap-2 border-r pr-6 text-sm text-muted-foreground md:flex"><CalendarDays size={17} />{date}</span>
            <details ref={profile} className="relative">
              <summary className="flex cursor-pointer items-center gap-3 rounded-lg" aria-label={`Account: ${user.name}, ${role}`}>
                <span className="grid size-10 place-items-center rounded-full bg-[#e0f2ea] text-sm font-semibold text-[#145d47]">{initials}</span>
                <span className="hidden max-w-48 text-sm sm:grid"><strong className="truncate font-semibold">{user.name}</strong><span className="text-xs text-muted-foreground">{role}</span></span>
                <ChevronDown className="text-muted-foreground" size={16} />
              </summary>
              <div className="panel absolute right-0 z-30 mt-3 w-60 p-2 shadow-lg">
                <div className="mb-2 border-b p-2 text-sm [overflow-wrap:anywhere]">{user.name}<p className="text-muted-foreground">{role}</p></div>
                <form action={signOut}><button className="flex w-full items-center gap-2 rounded-md p-2 text-sm font-medium hover:bg-muted" type="submit"><LogOut size={16} />Sign out</button></form>
              </div>
            </details>
          </div>
        </header>
        <main id="main" className="mx-auto max-w-[1640px] space-y-5 px-4 py-5 sm:px-7 sm:py-7 xl:space-y-6 xl:px-9">{children}</main>
      </div>
    </div>
  );
}
