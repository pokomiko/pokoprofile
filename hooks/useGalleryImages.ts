"use client";

import { useCallback, useEffect, useState } from "react";
import { compactQuery } from "@/lib/types";
import manifest from "@/public/images/vrchat/manifest.json";

const classicImages = Array.from({ length: 10 }, (_, index) => ({
  src: `/images/slide${index + 1}.webp`,
  thumb: `/images/thumbs/slide${index + 1}.webp`,
  alt: `Classic Poko gallery ${index + 1}`
}));

const images = [...manifest.images, ...classicImages];
export const gallerySize = images.length;

export function useGalleryImages(visible: boolean) {
  const [currentIndex, setCurrentIndex] = useState(1);
  const [playing, setPlaying] = useState(true);
  const [grid, setGrid] = useState(false);

  const step = useCallback((direction: number) => {
    setCurrentIndex((index) => (index + direction + images.length) % images.length);
  }, []);

  useEffect(() => {
    if (!visible || !playing || grid) return;
    let timer: number;
    function schedule() {
      window.clearTimeout(timer);
      if (!document.hidden) timer = window.setTimeout(() => step(1), 9000);
    }
    schedule();
    document.addEventListener("visibilitychange", schedule);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [currentIndex, visible, playing, grid, step]);

  useEffect(() => {
    const { connection } = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } };
    if (window.matchMedia(`${compactQuery}, (prefers-reduced-motion: reduce)`).matches || connection?.saveData ||
        ["slow-2g", "2g", "3g"].includes(connection?.effectiveType ?? "")) {
      setPlaying(false);
    }
  }, []);

  function select(index: number) {
    setCurrentIndex(index);
    setGrid(false);
  }

  return { images, currentIndex, playing, grid, step, select, setGrid, setPlaying };
}
