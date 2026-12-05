"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";

export default function HomePage() {
  const { user, isReady } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isReady) return;
    if (user) {
      router.replace("/dashboard");
    } else {
      router.replace("/login");
    }
  }, [isReady, user, router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-stone-50">
      <div className="h-9 w-9 animate-spin rounded-full border-4 border-amber-200 border-t-amber-600" />
    </div>
  );
}
