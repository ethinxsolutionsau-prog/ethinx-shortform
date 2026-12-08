ALTER TABLE "Job" ADD COLUMN IF NOT EXISTS "businessName" TEXT;

CREATE TABLE IF NOT EXISTS "CustomerContact" (
    "jobId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    CONSTRAINT "CustomerContact_pkey" PRIMARY KEY ("jobId"),
    CONSTRAINT "CustomerContact_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
