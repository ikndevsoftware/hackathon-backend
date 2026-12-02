export interface ScoringCriterion {
  id: string;
  weight: number;
}

export interface ScoringScore {
  judgeId: string;
  criterionId: string;
  value: number;
}

export interface ProjectScore {
  total: number | null;
  incomplete: boolean;
}

export const round2 = (value: number): number => Math.round(value * 100) / 100;

export const weightedScore = (
  values: Map<string, number> | undefined,
  criteria: ScoringCriterion[],
): number | null => {
  if (!values || criteria.length === 0 || values.size !== criteria.length) {
    return null;
  }

  const totalWeight = criteria.reduce(
    (sum, criterion) => sum + criterion.weight,
    0,
  );

  if (totalWeight === 0) {
    return null;
  }

  const weightedSum = criteria.reduce(
    (sum, criterion) =>
      sum + (values.get(criterion.id) ?? 0) * criterion.weight,
    0,
  );

  return weightedSum / totalWeight;
};

export const computeProjectScore = (
  criteria: ScoringCriterion[],
  judgeIds: string[],
  scores: ScoringScore[],
): ProjectScore => {
  const criterionIds = new Set(criteria.map((criterion) => criterion.id));
  const scoresByJudge = new Map<string, Map<string, number>>();

  for (const score of scores) {
    if (!criterionIds.has(score.criterionId)) {
      continue;
    }

    let values = scoresByJudge.get(score.judgeId);

    if (!values) {
      values = new Map();
      scoresByJudge.set(score.judgeId, values);
    }

    values.set(score.criterionId, score.value);
  }

  const judgeTotals: number[] = [];

  for (const judgeId of judgeIds) {
    const total = weightedScore(scoresByJudge.get(judgeId), criteria);

    if (total !== null) {
      judgeTotals.push(total);
    }
  }

  const total =
    judgeTotals.length > 0
      ? round2(
          judgeTotals.reduce((sum, value) => sum + value, 0) /
            judgeTotals.length,
        )
      : null;

  const incomplete =
    judgeIds.length === 0 || judgeTotals.length !== judgeIds.length;

  return { total, incomplete };
};
