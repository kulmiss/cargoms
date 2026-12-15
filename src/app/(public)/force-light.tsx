"use client";
import { useEffect } from "react";

// Public pages (tracking and branches) always use the light theme.
// The theme script in the root layout already skips dark mode on these pages.
// This also covers moving here from another page without a full reload.
export function ForceLight() {
  useEffect(() => {
    const html = document.documentElement;
    const wasDark = html.classList.contains("dark");
    html.classList.remove("dark");
    html.style.colorScheme = "light";
    return () => {
      html.style.colorScheme = "";
      if (wasDark) html.classList.add("dark");
    };
  }, []);
  return null;
}
