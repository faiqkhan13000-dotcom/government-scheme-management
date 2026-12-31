"use client";

export default function PortalError({ reset }: { reset: () => void }) {
  return <main className="panel mx-auto my-16 max-w-lg space-y-4 p-8">
    <h1 className="page-title">This page couldn’t load</h1>
    <button className="action-link" onClick={reset}>Try again</button>
  </main>;
}
