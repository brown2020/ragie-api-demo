"use client";

import { useAuthStore } from "@/zustand/useAuthStore";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useFirebaseAuth } from "./AuthProvider";

/**
 * Renders children only for a signed-in user; signed-out visitors are sent home.
 */
export default function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useFirebaseAuth();
  const authReady = useAuthStore((state) => state.authReady);
  const router = useRouter();
  const signedOut = !loading && !user;

  useEffect(() => {
    if (signedOut) router.replace("/");
  }, [signedOut, router]);

  if (user && authReady) return <>{children}</>;

  return (
    <div className="flex items-center justify-center flex-1 p-8" role="status">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      <span className="sr-only">{signedOut ? "Redirecting to sign in" : "Loading"}</span>
    </div>
  );
}
