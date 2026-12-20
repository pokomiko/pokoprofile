// Vary the interval so recurring work doesn't always fall between probes.
function probe() {
  self.postMessage(performance.timeOrigin + performance.now());
  setTimeout(probe, 22 + Math.random() * 20);
}

probe();
