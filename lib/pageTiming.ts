export function pageTiming() {
  const navigation = performance.getEntriesByType?.("navigation")[0] as PerformanceNavigationTiming | undefined;
  if (!navigation) return [];
  return [
    { name: "First byte", value: navigation.responseStart },
    { name: "DOM ready", value: navigation.domContentLoadedEventEnd },
    { name: "Page load", value: navigation.loadEventEnd }
  ].map(({ name, value }) => ({
    name, value, label: value > 0 ? `${Math.round(value)} ms` : "Pending"
  }));
}
