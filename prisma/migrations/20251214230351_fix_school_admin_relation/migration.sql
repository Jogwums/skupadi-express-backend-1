/*
  Warnings:

  - A unique constraint covering the columns `[userId,schoolId]` on the table `school_admins` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "school_admins_userId_key";

-- CreateIndex
CREATE UNIQUE INDEX "school_admins_userId_schoolId_key" ON "school_admins"("userId", "schoolId");
