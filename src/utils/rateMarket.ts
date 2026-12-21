export const percentile = (sorted: number[], ratio: number) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * ratio)))];

export const rateMarket = (rates: (number | null)[]) => {
  const sorted = rates.filter((rate): rate is number => rate !== null).sort((a, b) => a - b);

  if (!sorted.length) return null;

  return { low_minor: percentile(sorted, 0.25), median_minor: percentile(sorted, 0.5), high_minor: percentile(sorted, 0.75), sample: sorted.length };
};
