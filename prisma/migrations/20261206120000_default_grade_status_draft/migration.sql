-- Make new grades private by default. Every writer that intends a grade to be
-- visible (demo seed, publication flow) must now set PUBLISHED explicitly.
ALTER TABLE "Grade" ALTER COLUMN "status" SET DEFAULT 'DRAFT';
