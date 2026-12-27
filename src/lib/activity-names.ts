// Easy words for the Activity Log. The log saves short codes (like "settings.update"), and people see these words.

const ACTION: Record<string, string> = {
  "alert.test": "Test alert sent",
  "batch.create": "Batch made",
  "batch.driver": "Driver picked",
  "batch.items": "Batch items changed",
  "batch.status": "Batch step changed",
  "batch.update": "Batch changed",
  "batch.waybill": "Air waybill saved",
  "branch.create": "Branch added",
  "branch.turn_off": "Branch turned off",
  "branch.turn_on": "Branch turned on",
  "branch.update": "Branch changed",
  "city.create": "City added",
  "city.update": "City changed",
  "country.create": "Country added",
  "country.update": "Country changed",
  "customer.update": "Customer changed",
  "box.lost": "Box marked as lost",
  "box.not_lost": "Box is not lost",
  "damage.answer": "Damage answered",
  "damage.report": "Damage reported",
  "driver.report": "Driver reported a problem",
  "feature.off": "Part turned off",
  "feature.on": "Part turned on",
  login: "Logged in",
  "login.locked": "Login locked",
  "login.wrong_password": "Wrong password",
  "login.wrong_code": "Wrong login code",
  logout: "Logged out",
  "loyalty.remove": "Loyalty discount removed",
  "message.resend": "Message sent again",
  "message.test": "Test message sent",
  "money_out.add": "Money out added",
  "money_out.remove": "Money out removed",
  "moneycheck.confirm": "Money check confirmed",
  "moneycheck.save": "Money check saved",
  "password.change": "Password changed",
  "password.reset": "New password set",
  "password.reset_code": "Password code sent",
  "password.reset_code_failed": "Password code not sent",
  "payment.take": "Payment taken",
  "payment_type.create": "Payment type added",
  "payment_type.update": "Payment type changed",
  "pickup.done": "Picked up",
  "price.category_create": "Category added",
  "price.category_update": "Category changed",
  "price.change_all": "All prices changed",
  "price.copy": "Prices copied",
  "price.update": "Prices changed",
  "report.download": "Report downloaded",
  "request.answer": "Refund or return answered",
  "request.not_picked_up": "Not picked up",
  "request.refund": "Refund asked",
  "request.return": "Return asked",
  "role.create": "Role added",
  "role.delete": "Role removed",
  "role.update": "Role changed",
  "scan.branch_out": "Taken by the driver",
  "scan.branch_given": "Driver gave it to the branch",
  "scan.finish": "Scan finished",
  "settings.update": "Settings changed",
  "shipment.archive": "Old shipments archived",
  "shipment.cancel": "Shipment cancelled",
  "shipment.create": "Shipment saved",
  "shipment.discount": "Discount given",
  "shipment.not_picked_up": "Not picked up",
  "shipment.ready": "Ready to pick up",
  "shipment.return_trip": "Trip back made",
  "shipment.update": "Shipment changed",
  "supply.count": "Supplies counted",
  "supply.use": "Supplies used",
  "supply.ask": "Supplies asked",
  "supply.ask_no": "Supplies not given",
  "supply.item_add": "Supply added",
  "supply.item_change": "Supply changed",
  "supply.send": "Supplies sent",
  "user.2fa_reset": "Authenticator app reset",
  "user.create": "Worker added",
  "user.logout_all": "Logged out of all devices",
  "user.logout_device": "Logged out of one device",
  "user.set_password": "New password set",
  "user.turn_off": "Worker turned off",
  "user.turn_on": "Worker turned on",
  "user.unlock": "Account unlocked",
  "user.update": "Worker changed",
};

/** "settings.update" -> "Settings changed". A new code that is not in the list is still easy to read: "Batch: sent back". */
export function actionName(code: string): string {
  if (ACTION[code]) return ACTION[code];
  const [a, ...rest] = code.replace(/_/g, " ").split(".");
  const first = a.charAt(0).toUpperCase() + a.slice(1);
  return rest.length ? `${first}: ${rest.join(" ")}` : first;
}

/** "maxWeightKg" -> "Max weight per box". */
export const settingName = (key: string) => SETTING[key] ?? key;

const SETTING: Record<string, string> = {
  branding: "Company name and look",
  messageTexts: "Message texts",
  forbiddenItems: "Forbidden items",
  maxWeightKg: "Max weight per box",
  notPickedUpDays: "Days before 'not picked up'",
  reminderDays: "Pick up reminder",
  dailySummary: "Daily summary on Telegram",
  backupOnTelegram: "Backup messages on Telegram",
  telegram: "Telegram bot",
  firebase: "Driver phone alerts",
  watchOnTelegram: "Watchdog alerts on Telegram",
  idleLogoutMinutes: "Auto logout",
  loginLimits: "Login safety",
  calendar: "Calendar for dates",
  lateFactor: "Late item alert",
  messageCost: "Message cost",
  reviews: "Customer words",
  loyalty: "Loyalty rewards",
  tax: "TIN and VAT",
  itemTags: "Item tags",
};

/** Old lines in the log have the code name of the setting. Show the easy name for them too. Days like 2026-12-24 too. */
export function activityText(summary: string, dayText: (day: string) => string = (d) => d): string {
  return summary
    .replace(/^Changed setting: (\w+)$/, (_, key: string) => `Changed setting: ${settingName(key)}`)
    .replace(/\b\d{4}-\d{2}-\d{2}\b/g, (d) => dayText(d));
}
