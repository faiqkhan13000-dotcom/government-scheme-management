"use client";

import { useEffect, useRef } from "react";

export function TaskNotice({ created }: { created: boolean }) {
  const notice = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    notice.current?.scrollIntoView({ block: "center" });
    // Keep pagination on refresh, but show the confirmation only once.
    const url = new URL(window.location.href);
    url.searchParams.delete("added");
    url.searchParams.delete("updated");
    window.history.replaceState(null, "", url);
  }, []);

  return (
    <p ref={notice} role="status" className="text-sm font-medium text-primary">
      {created ? "Task added successfully." : "Task updated successfully."}
    </p>
  );
}
