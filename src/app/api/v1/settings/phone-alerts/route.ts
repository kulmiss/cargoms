import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { canLockSecrets } from "@/lib/secret-box";
import { FirebaseKey, getFirebase, removeFirebase, saveFirebase } from "@/modules/push/config";
import { checkFirebaseKey } from "@/modules/push/service";

// Settings > Driver phone alerts: the Firebase key. Only the super admin can see or change it.

const onlySuperAdmin = (user: { isSuperAdmin: boolean }) => {
  if (!user.isSuperAdmin) fail(403, "Only the super admin can see or change the driver phone alerts.");
};

async function view() {
  const { saved, key } = await getFirebase();
  return {
    // The key itself is never sent to the browser.
    ready: !!key,
    project: key?.project_id ?? "",
    keyUnreadable: saved && !key,
    canSave: canLockSecrets(),
    phones: await db.session.count({ where: { app: true, pushId: { not: null } } }),
  };
}

export const GET = route({ perm: "settings.manage" }, async ({ user }) => {
  onlySuperAdmin(user);
  return view();
});

const NOT_A_KEY = "This is not the key file from Firebase. Open the file, copy all of its text, and paste it here.";

export const PUT = route({ perm: "settings.manage" }, async ({ req, user }) => {
  onlySuperAdmin(user);
  const { key: text } = await body(
    req,
    z.object({ key: z.string().trim().min(1, "Please paste the key.").max(10_000) }),
  );
  if (!canLockSecrets())
    fail(
      400,
      "The server needs SETTINGS_KEY (16 letters or more) to keep the key safe. With Docker, update and start the system again: it makes the key by itself. Without Docker, add it to the .env file, start again, then save.",
    );
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    fail(400, NOT_A_KEY, "key");
  }
  const parsed = FirebaseKey.safeParse(data);
  if (!parsed.success) fail(400, NOT_A_KEY, "key");
  const key = parsed.data!;
  // A wrong key is found now, not on the day a driver gets no alert. No internet = we save it anyway.
  if ((await checkFirebaseKey(key)) === "wrong")
    fail(400, "Google does not take this key. Please make a new key in Firebase and paste it here.", "key");
  await saveFirebase(key);
  // Never write the key in the activity log.
  await logActivity({
    user,
    action: "settings.update",
    entity: "setting",
    entityId: "firebase",
    summary: `Saved the key for driver phone alerts (Firebase project ${key.project_id}).`,
    branchId: null,
  });
  return view();
});

export const DELETE = route({ perm: "settings.manage" }, async ({ user }) => {
  onlySuperAdmin(user);
  await removeFirebase();
  await logActivity({
    user,
    action: "settings.update",
    entity: "setting",
    entityId: "firebase",
    summary: "Turned off the driver phone alerts (removed the Firebase key).",
    branchId: null,
  });
  return view();
});
