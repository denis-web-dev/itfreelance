-- CreateTable
CREATE TABLE "favorite_freelancers" (
    "customerId" TEXT NOT NULL,
    "freelancerId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "favorite_freelancers_pkey" PRIMARY KEY ("customerId","freelancerId")
);

-- CreateIndex
CREATE INDEX "favorite_freelancers_freelancerId_idx" ON "favorite_freelancers"("freelancerId");

-- AddForeignKey
ALTER TABLE "favorite_freelancers" ADD CONSTRAINT "favorite_freelancers_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "favorite_freelancers" ADD CONSTRAINT "favorite_freelancers_freelancerId_fkey" FOREIGN KEY ("freelancerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
