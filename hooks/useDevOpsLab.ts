"use client";

import { useEffect, useReducer } from "react";
import { initialLab, labReducer } from "@/lib/lab";

export function useDevOpsLab() {
  const [lab, dispatch] = useReducer(labReducer, initialLab);

  useEffect(() => {
    if (lab.status !== "running") return;
    const timer = window.setTimeout(() => dispatch({ type: "advance" }), 850);
    return () => window.clearTimeout(timer);
  }, [lab.status, lab.stage, lab.attempt]);

  return { lab, dispatch };
}

export type LabSession = ReturnType<typeof useDevOpsLab>;
