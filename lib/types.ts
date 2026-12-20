export type AppId = "terminal" | "gallery" | "monitor";
export type AppState = "open" | "minimized" | "closed";
export type Theme = "light" | "dark";
export const compactQuery = "(max-width: 960px), (max-height: 570px)";

export const processes = [
  { id: "terminal", pid: 101, name: "poko-terminal" },
  { id: "gallery", pid: 202, name: "vrchat-gallery" },
  { id: "monitor", pid: 303, name: "system-monitor" }
] as const;

export type AppWindowProps = {
  state: AppState;
  active: boolean;
  zIndex: number;
  layoutVersion: number;
  onFocus: () => void;
  onHide: (state: "minimized" | "closed") => void;
};
