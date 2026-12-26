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

export function useGalleryImages(visible: boolean, saving: boolean) {
  const [currentIndex, setCurrentIndex] = useState(1);
  const [playOverride, setPlaying] = useState<boolean | null>(null);
  const [allowMotion, setAllowMotion] = useState(false);
  const playing = playOverride ?? (allowMotion && !saving);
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
    const media = window.matchMedia(`${compactQuery}, (prefers-reduced-motion: reduce)`);
    function sync() {
      setAllowMotion(!media.matches);
      // Stop explicit playback when switching to a constrained layout or connection.
      // Keep a manual pause when the user later switches back.
      if (saving || media.matches) setPlaying((previous) => previous ? null : previous);
    }
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, [saving]);

  function select(index: number) {
    setCurrentIndex(index);
    setGrid(false);
  }

  return { images, currentIndex, playing, grid, step, select, setGrid, setPlaying };
}
