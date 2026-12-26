export const dataModes = ["Auto", "On", "Off"] as const;
export type DataMode = typeof dataModes[number];
type Connection = EventTarget & { saveData?: boolean; effectiveType?: string };

export function shouldSave(mode: DataMode | null, automatic: boolean) {
  return mode === "On" || (mode !== "Off" && automatic);
}

export function watchDataSaver(media: MediaQueryList, browser: Navigator, update: (saving: boolean) => void) {
  const { connection } = browser as Navigator & { connection?: Connection };
  function sync() {
    update(media.matches || !!connection?.saveData ||
      ["slow-2g", "2g", "3g"].includes(connection?.effectiveType ?? ""));
  }
  sync();
  media.addEventListener("change", sync);
  connection?.addEventListener?.("change", sync);
  return () => {
    media.removeEventListener("change", sync);
    connection?.removeEventListener?.("change", sync);
  };
}
