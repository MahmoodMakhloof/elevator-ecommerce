-- Projects awaiting a decision were 'QUOTED' under the old model, where
-- 'QUOTED' meant "offers exist, customer picks". Under the new model
-- 'QUOTED' means "Montra published a ProjectQuote" (a project_quotes row),
-- and none of these legacy rows have one -- they would show their owner an
-- empty quote card instead of a project offer. Move them back into admin's
-- queue (PENDING_QUOTES) so ProjectQuotesService can quote them properly.
--
-- "Awarded" (the reason a QUOTED project must be left alone) is defined the
-- same way the in-transaction award checks define it:
--   - ProjectsService.acceptOffer (projects.service.ts) re-reads
--     `projectOrders` filtered on `status: { not: "CANCELLED" }` under the
--     row lock before allowing an award.
--   - ProjectsService.revertToDraft's in-tx re-check counts
--     `projectOrder.count({ where: { status: { not: "CANCELLED" } } })`
--     with the comment "only *live* orders block editing -- a fully-
--     cancelled award has already reverted the project off ORDERED".
--   - ProjectOrdersService's cancellation path (project-orders.service.ts)
--     reverts the parent project from ORDERED back to QUOTED once the last
--     non-CANCELLED project_orders row for it is cancelled.
-- So a project whose only project_orders row(s) are CANCELLED was never
-- "kept" QUOTED by an award -- it was put back there by the cancellation
-- revert above, and (like a project that was never awarded at all) has no
-- project_quotes row. It must also go to PENDING_QUOTES. A predicate that
-- merely checks "no project_orders row exists" (ignoring status) would
-- wrongly treat that cancelled-only project as awarded and skip it,
-- stranding it on an empty quote card forever.
--
-- The project_quotes NOT EXISTS guard makes this migration safe to apply
-- even if some QUOTED projects have already been legitimately re-quoted
-- under the new flow by the time this runs (ProjectQuotesService.publish
-- sets status back to QUOTED together with a PUBLISHED project_quotes row,
-- and acceptOffer's ORDERED path only ever follows a PUBLISHED/ACCEPTED
-- quote) -- those must NOT be reverted to PENDING_QUOTES.
UPDATE projects p
SET p.status = 'PENDING_QUOTES'
WHERE p.status = 'QUOTED'
  AND NOT EXISTS (
    SELECT 1 FROM project_orders po
    WHERE po.projectId = p.id
      AND po.status <> 'CANCELLED'
  )
  AND NOT EXISTS (
    SELECT 1 FROM project_quotes pq
    WHERE pq.projectId = p.id
      AND pq.status IN ('PUBLISHED', 'ACCEPTED')
  );
