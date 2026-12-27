-- What can be inside a box ("Clothes", "Shoes"...). The super admin makes the list, the counter picks one or more for each box.
-- It has nothing to do with the price: that is "Category".
CREATE TABLE "ItemTag" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sort" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ItemTag_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ItemTag_name_key" ON "ItemTag"("name");

-- The box keeps the names of that moment, so an old receipt stays the same. Old boxes have none.
ALTER TABLE "Box" ADD COLUMN "tagIds" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Box" ADD COLUMN "tagNames" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- A first list. The super admin can change every name. "Other" stays at the end.
INSERT INTO "ItemTag" ("id", "name", "sort") VALUES
    ('tag_clothes', 'Clothes', 0),
    ('tag_shoes', 'Shoes', 0),
    ('tag_documents', 'Documents', 0),
    ('tag_electronics', 'Phones and electronics', 0),
    ('tag_food', 'Food', 0),
    ('tag_cosmetics', 'Cosmetics', 0),
    ('tag_medicine', 'Medicine', 0),
    ('tag_parts', 'Spare parts', 0),
    ('tag_house', 'House things', 0),
    ('tag_other', 'Other', 1000);
