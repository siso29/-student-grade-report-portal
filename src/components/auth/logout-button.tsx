"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function LogoutButton({
  redirectTo = "/login",
}: {
  redirectTo?: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function handleLogout() {
    if (pending) {
      return;
    }

    setPending(true);
    setFailed(false);

    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
      });

      if (!response.ok) {
        throw new Error("Logout failed");
      }

      router.replace(redirectTo);
      router.refresh();
    } catch {
      setFailed(true);
      setPending(false);
    }
  }

  return (
    <div className="flex items-center gap-2">
      {failed ? (
        <span role="alert" className="text-xs text-white">
          Sign out failed
        </span>
      ) : null}
      <button
        type="button"
        onClick={handleLogout}
        disabled={pending}
        className="rounded-md border border-blue-300/40 bg-blue-600 px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? "Signing out…" : "Sign out"}
      </button>
    </div>
  );
}
