BEGIN;

ALTER TABLE "Runner"
    DROP CONSTRAINT IF EXISTS "Runner_eventId_fkey";

ALTER TABLE "Runner"
    ADD CONSTRAINT "Runner_eventId_fkey"
    FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE;

COMMIT;
