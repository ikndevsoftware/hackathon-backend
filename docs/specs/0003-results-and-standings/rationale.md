# 0003. Results and standings, decision record

## Context

Spec 0002 closed the judging loop: criteria with weights, assigned judges, per judge scores, and a weighted project total computed on read. It also introduced a scoring lock that freezes the judge list and makes every score set final. What it did not do is expose the outcome. Today only the author and assigned judges can read totals, and there is no notion of an event being finished in public.

The product needs a clear end state for one event. A participant wants to know where they placed and who won. An organizer wants a moment to check the order and then make it official. Until now nothing marks that moment, and participants cannot tell whether results are ready or hidden on purpose.

The forces are small scale (one hackathon at a time, up to 100 participants) and the data already exists and is already frozen at lock. The real risk is showing results too early and undermining independent judging, or letting published results drift after people have seen them. Any decision here must keep judging hidden until the author says so, and must keep the published order stable once it is out.

## Options considered

### Option 1: Store a publish timestamp and compute standings on read

Add `Hackathon.resultsPublishedAt` as the only schema change and derive ranks from the existing scores on each read, reusing the 0002 total math.

**Pros**: One new column and one migration. No stored aggregate to fall out of sync. Reuses the proven 0002 computation. Scores are locked, so the derived order is stable.

**Cons**: Each standings read walks the scores for the event. At the 100 participant cap this is small but it is not free. If a future change unlocks scoring, the derived order would move.

### Option 2: Snapshot ranks into a Result table at publish

Write one row per ranked project with its rank and total when the author publishes.

**Pros**: The published list is frozen even if scores or scores logic ever change. Reads are simple lookups.

**Cons**: A new table, migration, write path, and consistency rule for data that is already locked and stable. Duplicates the 0002 computation at publish time. More code for no gain while scoring stays locked.

### Option 3: Add a published boolean and compute on read

Store only a boolean flag on the hackathon instead of a timestamp.

**Pros**: Smallest possible column.

**Cons**: Loses when results were published, which the response and any future audit will want. A timestamp costs nothing more and is strictly more useful.

## Rationale

Spec 0002 already freezes scoring at lock and computes weighted totals on read, so after the lock the underlying numbers cannot move. That makes a snapshot table unnecessary today: the derived order is already stable, and computing on read avoids a second copy of the ranking logic that would drift from 0002. It also matches the existing project decision that totals are never stored. A timestamp over a boolean keeps the publish moment, which is useful for the response and for any later audit, at the cost of one column. The failure mode this avoids is two versions of the scoring math that disagree, which is why the build reuses one shared helper instead of reimplementing the formula.
