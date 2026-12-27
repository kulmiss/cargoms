"use client";
// New shipment: where it goes, who sends it and who gets it.
import { phoneSize } from "@/lib/phone";
import { User, MapPin } from "lucide-react";
import { Field, Input, Select } from "@/components/ui";
import { CityButtons, LoyaltyBox } from "@/modules/shipments/new/parts";
import { Section } from "@/modules/shipments/new/section";
import type { ReadyForm } from "@/modules/shipments/new/use-new-shipment";

/** The sending branch (for people who see all branches), the city and the pickup branch. */
export function WhereTo({ f }: { f: ReadyForm }) {
  const {
    user,
    originId,
    setOriginId,
    cityId,
    setCityId,
    destId,
    setDestId,
    setLoy,
    branches,
    cities,
    cityButtons,
    destBranches,
  } = f;

  return (
    <Section icon={<MapPin className="h-4 w-4" />} title="Where to">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {user.allBranches && (
          <Field label="Sending branch" className={cityButtons ? "sm:col-span-2" : ""}>
            <Select
              value={originId}
              onChange={(e) => {
                setOriginId(e.target.value);
                setCityId("");
                setLoy(null);
              }}
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}, {b.city.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        {cityButtons ? (
          <div className="col-span-full">
            <CityButtons cities={cities} value={cityId} onPick={setCityId} />
          </div>
        ) : (
          <Field label="Pickup city">
            <Select value={cityId} onChange={(e) => setCityId(e.target.value)}>
              <option value="">— Pick city —</option>
              {cities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code})
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Pickup branch" className={user.allBranches && !cityButtons ? "" : "sm:col-span-2"}>
          <Select value={destId} onChange={(e) => setDestId(e.target.value)} disabled={!cityId}>
            <option value="">— Pick branch —</option>
            {destBranches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
                {b.address ? ` — ${b.address}` : ""}
              </option>
            ))}
          </Select>
        </Field>
      </div>
    </Section>
  );
}

/** The sender, with the loyalty numbers. */
export function SenderPart({ f }: { f: ReadyForm }) {
  const {
    can,
    fd,
    sender,
    setSender,
    loyRemove,
    setLoyRemove,
    loyReason,
    setLoyReason,

    wrongAt,
    nameFor,
    senderPhoneRef,
    origin,
    loyNow,
    loyaltyOn,
    lookupSender,
  } = f;

  return (
    <Section icon={<User className="h-4 w-4" />} title="Sender">
      <div className="space-y-3">
        <Field
          label="Phone"
          error={wrongAt("sender.phone")}
          hint={origin ? `${origin.city.country.phoneCode} · ${phoneSize(origin.city.country)} numbers` : undefined}
        >
          <Input
            ref={senderPhoneRef}
            data-field="sender.phone"
            type="tel"
            inputMode="tel"
            autoFocus
            value={sender.phone}
            onChange={(e) => {
              setSender({ phone: e.target.value, name: nameFor("sender", sender.name) });
              setLoyRemove(false);
            }}
            onBlur={() => void lookupSender(sender.phone).catch(() => {})}
            placeholder="0911 223 344"
          />
        </Field>
        <Field label="Full name" error={wrongAt("sender.name")}>
          <Input
            data-field="sender.name"
            value={sender.name}
            onChange={(e) => setSender({ ...sender, name: e.target.value })}
          />
        </Field>
        {!loyaltyOn && can("settings.manage") && sender.phone.replace(/\D/g, "").length >= 7 && (
          <p className="text-xs text-slate-500">
            Loyalty rewards are off. To use them, turn them on in Settings, Loyalty.
          </p>
        )}
        {loyNow && (
          <LoyaltyBox
            info={loyNow}
            canRemove={fd.loyalty.canRemove}
            remove={loyRemove}
            setRemove={setLoyRemove}
            reason={loyReason}
            setReason={setLoyReason}
          />
        )}
      </div>
    </Section>
  );
}

/** The receiver. The people this sender sent to before can be picked with one press. */
export function ReceiverPart({ f }: { f: ReadyForm }) {
  const {
    destId,
    sender,
    receiver,
    setReceiver,

    wrongAt,
    filled,
    nameFor,
    lastReceivers,
    dest,
    lookup,
    fillReceiver,
  } = f;

  return (
    <Section icon={<User className="h-4 w-4" />} title="Receiver">
      <div className="space-y-3">
        {/* Only for the phone in the box now, and only until the receiver is typed. */}
        {lastReceivers?.phone === sender.phone && lastReceivers.list.length > 0 && !receiver.phone && (
          <div data-testid="last-receivers">
            <div className="mb-1 text-xs text-slate-500">Sent to before. Press to fill in:</div>
            <div className="flex flex-wrap gap-1.5">
              {lastReceivers.list.map((x) => (
                <button
                  key={`${x.phone}|${x.destBranchId}`}
                  type="button"
                  onClick={() => fillReceiver(x)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-left text-xs hover:border-brand dark:border-slate-600 dark:bg-slate-900"
                >
                  <span className="block font-semibold">{x.name}</span>
                  <span className="block text-slate-500 dark:text-slate-400">
                    {x.phone} · {x.branchName}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
        <Field
          label="Phone"
          error={wrongAt("receiver.phone")}
          hint={dest ? `${dest.city.country.phoneCode} · ${phoneSize(dest.city.country)} numbers` : undefined}
        >
          <Input
            type="tel"
            inputMode="tel"
            data-field="receiver.phone"
            value={receiver.phone}
            onChange={(e) => setReceiver({ phone: e.target.value, name: nameFor("receiver", receiver.name) })}
            onBlur={() =>
              lookup(receiver.phone, destId || undefined, (n) =>
                setReceiver((s) => {
                  if (s.phone !== receiver.phone || s.name) return s;
                  filled.current.receiver = n;
                  return { ...s, name: n };
                }),
              )
            }
          />
        </Field>
        <Field label="Full name" error={wrongAt("receiver.name")}>
          <Input
            data-field="receiver.name"
            value={receiver.name}
            onChange={(e) => setReceiver({ ...receiver, name: e.target.value })}
          />
        </Field>
      </div>
    </Section>
  );
}
