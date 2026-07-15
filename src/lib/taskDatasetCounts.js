export function toTaskDatasetCounts({ total = 0, reliability = 0 } = {}) {
  return {
    normalization: total,
    reliability,
  };
}
