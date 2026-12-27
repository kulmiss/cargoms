-- In some countries the length of a phone number changes (Germany: 10 to 11). Empty = always phoneLength.
ALTER TABLE "Country" ADD COLUMN "phoneLengthMax" INTEGER;
