"use client";
import { useSyncExternalStore } from "react";
import { photoGoing, watchPhotos } from "@/lib/client";

/** true while a photo is on its way to the server. The Save button waits for it. */
export const usePhotoGoing = () => useSyncExternalStore(watchPhotos, photoGoing, () => false);
