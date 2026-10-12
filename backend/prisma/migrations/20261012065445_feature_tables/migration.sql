-- CreateTable
CREATE TABLE "Profile" (
    "userId" TEXT NOT NULL,
    "heightCm" INTEGER,
    "birthYear" INTEGER,
    "activityFactor" DOUBLE PRECISION NOT NULL DEFAULT 1.6,
    "startDate" DATE,
    "startWeightKg" DECIMAL(5,2),
    "goalDate" DATE,
    "goalWeightKg" DECIMAL(5,2),
    "calorieTarget" INTEGER NOT NULL DEFAULT 1600,
    "proteinTarget" INTEGER NOT NULL DEFAULT 100,
    "waterGlasses" INTEGER NOT NULL DEFAULT 12,
    "stepTarget" INTEGER NOT NULL DEFAULT 10000,
    "sleepHours" DOUBLE PRECISION NOT NULL DEFAULT 7,
    "bedTime" TEXT NOT NULL DEFAULT '21:30',
    "wakeTime" TEXT NOT NULL DEFAULT '04:30',
    "screenLimitMin" INTEGER NOT NULL DEFAULT 180,
    "readingDailyPages" INTEGER NOT NULL DEFAULT 0,
    "readingYearGoal" INTEGER NOT NULL DEFAULT 12,
    "gymSessionsPerWeek" INTEGER NOT NULL DEFAULT 6,
    "cardioMinutes" INTEGER NOT NULL DEFAULT 15,
    "cycleLength" INTEGER NOT NULL DEFAULT 28,
    "periodLength" INTEGER NOT NULL DEFAULT 5,
    "activityTypes" TEXT[] DEFAULT ARRAY['Walking', 'Running', 'Yoga', 'Dance', 'Cycling', 'Swimming', 'Home workout', 'Sport']::TEXT[],
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Profile_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "DayLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "water" INTEGER,
    "steps" INTEGER,
    "screenMin" INTEGER,
    "bedTime" TEXT,
    "wakeTime" TEXT,
    "sleepQuality" INTEGER,
    "journal" TEXT,
    "mood" TEXT,
    "stress" INTEGER,
    "energy" INTEGER,
    "soreness" INTEGER,
    "skinFeel" INTEGER,
    "readToday" BOOLEAN NOT NULL DEFAULT false,
    "readPages" INTEGER NOT NULL DEFAULT 0,
    "flow" TEXT,
    "symptoms" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "cycleNote" TEXT,
    "gymStart" TEXT,
    "gymEnd" TEXT,
    "cardioDone" BOOLEAN NOT NULL DEFAULT false,
    "cardioMin" INTEGER,
    "gymExtra" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DayLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MeasureType" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "MeasureType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Measurement" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "typeId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "cm" DECIMAL(5,1) NOT NULL,

    CONSTRAINT "Measurement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DietSlot" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "time" TEXT,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "DietSlot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DietItem" (
    "id" TEXT NOT NULL,
    "slotId" TEXT NOT NULL,
    "weekday" INTEGER NOT NULL DEFAULT -1,
    "text" TEXT NOT NULL,
    "kcal" INTEGER NOT NULL DEFAULT 0,
    "protein" DECIMAL(5,1) NOT NULL DEFAULT 0,

    CONSTRAINT "DietItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Meal" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "name" TEXT NOT NULL,
    "slot" TEXT NOT NULL,
    "kcal" INTEGER NOT NULL,
    "protein" DECIMAL(5,1) NOT NULL DEFAULT 0,
    "dietSlotId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Meal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlanDay" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "weekday" INTEGER NOT NULL,
    "title" TEXT NOT NULL DEFAULT '',
    "exercises" TEXT[] DEFAULT ARRAY[]::TEXT[],

    CONSTRAINT "PlanDay_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExerciseLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "name" TEXT NOT NULL,
    "done" BOOLEAN NOT NULL DEFAULT true,
    "kg" DECIMAL(6,2),

    CONSTRAINT "ExerciseLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ActivityLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "name" TEXT NOT NULL,
    "minutes" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ActivityLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Routine" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'Other',
    "icon" TEXT NOT NULL DEFAULT 'sparkle',
    "slots" TEXT[],
    "weekdays" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "everyDays" INTEGER,
    "fromDate" DATE,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdOn" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "archivedOn" DATE,

    CONSTRAINT "Routine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoutineCheck" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "routineId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "slot" TEXT NOT NULL,

    CONSTRAINT "RoutineCheck_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Photo" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "fileId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'skin',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Photo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Book" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "author" TEXT NOT NULL DEFAULT '',
    "pages" INTEGER NOT NULL DEFAULT 0,
    "page" INTEGER NOT NULL DEFAULT 0,
    "genre" TEXT NOT NULL DEFAULT '',
    "format" TEXT NOT NULL DEFAULT '',
    "shelf" TEXT NOT NULL DEFAULT 'want',
    "startedOn" DATE,
    "finishedOn" DATE,
    "rating" INTEGER,
    "review" TEXT NOT NULL DEFAULT '',
    "coverFileId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Book_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BookNote" (
    "id" TEXT NOT NULL,
    "bookId" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'note',
    "text" TEXT NOT NULL,
    "page" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BookNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Medicine" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "dose" TEXT NOT NULL DEFAULT '',
    "slots" TEXT[],
    "plan" TEXT NOT NULL DEFAULT 'daily',
    "startDate" DATE NOT NULL,
    "days" INTEGER NOT NULL DEFAULT 10,
    "onDays" INTEGER NOT NULL DEFAULT 21,
    "offDays" INTEGER NOT NULL DEFAULT 7,
    "stock" INTEGER,
    "note" TEXT NOT NULL DEFAULT '',
    "hormonal" BOOLEAN NOT NULL DEFAULT false,
    "paused" BOOLEAN NOT NULL DEFAULT false,
    "position" INTEGER NOT NULL DEFAULT 0,
    "archivedOn" DATE,

    CONSTRAINT "Medicine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DoseCheck" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "medicineId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "slot" TEXT NOT NULL,

    CONSTRAINT "DoseCheck_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DayLog_userId_date_key" ON "DayLog"("userId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "MeasureType_userId_name_key" ON "MeasureType"("userId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Measurement_userId_date_typeId_key" ON "Measurement"("userId", "date", "typeId");

-- CreateIndex
CREATE UNIQUE INDEX "DietItem_slotId_weekday_key" ON "DietItem"("slotId", "weekday");

-- CreateIndex
CREATE INDEX "Meal_userId_date_idx" ON "Meal"("userId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "PlanDay_userId_weekday_key" ON "PlanDay"("userId", "weekday");

-- CreateIndex
CREATE UNIQUE INDEX "ExerciseLog_userId_date_name_key" ON "ExerciseLog"("userId", "date", "name");

-- CreateIndex
CREATE INDEX "ActivityLog_userId_date_idx" ON "ActivityLog"("userId", "date");

-- CreateIndex
CREATE INDEX "Routine_userId_idx" ON "Routine"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "RoutineCheck_userId_date_routineId_slot_key" ON "RoutineCheck"("userId", "date", "routineId", "slot");

-- CreateIndex
CREATE UNIQUE INDEX "Photo_fileId_key" ON "Photo"("fileId");

-- CreateIndex
CREATE INDEX "Photo_userId_kind_idx" ON "Photo"("userId", "kind");

-- CreateIndex
CREATE INDEX "Book_userId_shelf_idx" ON "Book"("userId", "shelf");

-- CreateIndex
CREATE INDEX "Medicine_userId_idx" ON "Medicine"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "DoseCheck_userId_date_medicineId_slot_key" ON "DoseCheck"("userId", "date", "medicineId", "slot");

-- AddForeignKey
ALTER TABLE "Profile" ADD CONSTRAINT "Profile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DayLog" ADD CONSTRAINT "DayLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MeasureType" ADD CONSTRAINT "MeasureType_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Measurement" ADD CONSTRAINT "Measurement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Measurement" ADD CONSTRAINT "Measurement_typeId_fkey" FOREIGN KEY ("typeId") REFERENCES "MeasureType"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DietSlot" ADD CONSTRAINT "DietSlot_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DietItem" ADD CONSTRAINT "DietItem_slotId_fkey" FOREIGN KEY ("slotId") REFERENCES "DietSlot"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Meal" ADD CONSTRAINT "Meal_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanDay" ADD CONSTRAINT "PlanDay_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExerciseLog" ADD CONSTRAINT "ExerciseLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActivityLog" ADD CONSTRAINT "ActivityLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Routine" ADD CONSTRAINT "Routine_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoutineCheck" ADD CONSTRAINT "RoutineCheck_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoutineCheck" ADD CONSTRAINT "RoutineCheck_routineId_fkey" FOREIGN KEY ("routineId") REFERENCES "Routine"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Photo" ADD CONSTRAINT "Photo_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Photo" ADD CONSTRAINT "Photo_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "StoredFile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Book" ADD CONSTRAINT "Book_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookNote" ADD CONSTRAINT "BookNote_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "Book"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Medicine" ADD CONSTRAINT "Medicine_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DoseCheck" ADD CONSTRAINT "DoseCheck_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DoseCheck" ADD CONSTRAINT "DoseCheck_medicineId_fkey" FOREIGN KEY ("medicineId") REFERENCES "Medicine"("id") ON DELETE CASCADE ON UPDATE CASCADE;
