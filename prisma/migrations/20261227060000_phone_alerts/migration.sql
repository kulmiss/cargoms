-- The address of a driver's phone at Google (Firebase), for alerts when the app is closed. It ends with the login.
ALTER TABLE "Session" ADD COLUMN "pushId" TEXT;
