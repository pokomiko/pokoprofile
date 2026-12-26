"use client";

import { useEffect, useState } from "react";
import { compactQuery } from "@/lib/types";
import { dataModes, shouldSave, watchDataSaver, type DataMode } from "@/lib/dataSaver";

const key = "poko-data-saver";

export function useDataSaver() {
  // Don't fetch a wallpaper before the browser preference and layout are known.
  const [mode, setMode] = useState<DataMode | null>(null);
  const [automatic, setAutomatic] = useState(true);

  useEffect(() => {
    let saved: string | null = null;
    try { saved = localStorage.getItem(key); } catch { /* Session-only preference. */ }
    setMode(dataModes.find((item) => item === saved) ?? "Auto");
    return watchDataSaver(window.matchMedia(compactQuery), navigator, setAutomatic);
  }, []);

  function select(next: DataMode) {
    setMode(next);
    try { localStorage.setItem(key, next); } catch { /* Session-only preference. */ }
  }

  return { mode, select, saving: shouldSave(mode, automatic) };
}

export type DataSaver = ReturnType<typeof useDataSaver>;
