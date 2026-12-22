export function createStats(panel) {
  let since = performance.now(), frames = 0;
  return (now, width, height, timings) => {
    frames++;
    if (now - since < 500) return;
    const passes = [...timings()].sort((a, b) => b[1] - a[1]);
    const total = passes.reduce((sum, [, ms]) => sum + ms, 0);
    panel.hidden = false;
    panel.textContent = [
      (frames * 1000 / (now - since)).toFixed(0) + ' fps  ' + width + '×' + height,
      passes.length ? 'GPU ' + total.toFixed(1) + ' ms' : 'GPU timing unavailable',
      ...passes.slice(0, 8).map(([name, ms]) => ms.toFixed(2).padStart(6) + '  ' + name),
    ].join('\n');
    since = now;
    frames = 0;
  };
}
