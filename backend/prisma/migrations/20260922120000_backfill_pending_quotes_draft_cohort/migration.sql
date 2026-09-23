-- Second half of 20260921130000_backfill_pending_quotes, which only moved
-- the 'QUOTED' cohort and left a real production cohort stranded.
--
-- On master, ProjectsService.confirmBom wrote *only* bomConfirmedAt --
-- status stayed 'DRAFT' -- and 'PENDING_QUOTES' was never written anywhere;
-- a project reached 'QUOTED' only when the customer separately pressed
-- "generate offers". So production contains projects that are DRAFT with
-- bomConfirmedAt set: someone confirmed the BOM and stopped there.
--
-- After this branch deploys those can never move again by themselves. The
-- new confirmBom returns early when bomConfirmedAt is already set (its
-- idempotency guard, which exists so a re-confirm cannot drag an
-- already-quoted project back into the queue), so they never reach
-- PENDING_QUOTES; they are absent from admin's PENDING_QUOTES queue; and
-- their owner sees the "preparing your quotation" card forever. Admin can
-- rescue one by hand (publish() requires bomConfirmedAt, not a status) but
-- only if they happen to find it.
--
-- Same statement shape and the same two NOT EXISTS guards as the QUOTED
-- pass -- see that migration's comment for why "awarded" is defined as a
-- non-CANCELLED project_orders row, and why an already-published quote must
-- not be dragged backwards. Written as a new migration rather than an edit
-- to 20260921130000 because that one may already have been applied.
UPDATE projects p
SET p.status = 'PENDING_QUOTES'
WHERE p.status = 'DRAFT'
  AND p.bomConfirmedAt IS NOT NULL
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
