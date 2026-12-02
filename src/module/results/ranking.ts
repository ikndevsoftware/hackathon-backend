export interface Rankable {
  projectId: string;
  title: string;
  total: number | null;
}

const byTitleThenId = (a: Rankable, b: Rankable) => {
  const titleOrder = a.title.localeCompare(b.title);

  if (titleOrder !== 0) {
    return titleOrder;
  }

  return a.projectId.localeCompare(b.projectId);
};

export const rankProjects = <T extends Rankable>(
  rows: T[],
): (T & { rank: number | null })[] => {
  const ranked = rows
    .filter((row) => row.total !== null)
    .sort((a, b) => {
      const totalOrder = (b.total ?? 0) - (a.total ?? 0);

      if (totalOrder !== 0) {
        return totalOrder;
      }

      return byTitleThenId(a, b);
    });

  let currentRank = 0;
  let previousTotal: number | null = null;

  const rankedWithRank = ranked.map((row, index) => {
    if (index === 0 || row.total !== previousTotal) {
      currentRank = index + 1;
      previousTotal = row.total;
    }

    return { ...row, rank: currentRank };
  });

  const unranked = rows
    .filter((row) => row.total === null)
    .sort(byTitleThenId)
    .map((row) => ({ ...row, rank: null }));

  return [...rankedWithRank, ...unranked];
};
