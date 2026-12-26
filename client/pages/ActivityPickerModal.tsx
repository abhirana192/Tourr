import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface Activity {
  name: string;
  timings: string[];
}

interface ActivityPickerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activities: { [key: string]: Activity };
  availableActivityKeys: string[];
  selectedDayLabel: string;
  selectedDate: string;
  maxParticipants: number;
  onSelectActivity: (activityKey: string, timing: string, participants: number) => void;
}

export function ActivityPickerModal({
  open,
  onOpenChange,
  activities,
  availableActivityKeys,
  selectedDayLabel,
  selectedDate,
  maxParticipants,
  onSelectActivity,
}: ActivityPickerModalProps) {
  const [selectedActivityKey, setSelectedActivityKey] = useState("");
  const [timings, setTimings] = useState<Record<string, string>>({});
  const [participantCounts, setParticipantCounts] = useState<Record<string, number>>({});
  const availableKeysSignature = availableActivityKeys.join(",");

  useEffect(() => {
    if (open) {
      setSelectedActivityKey(availableActivityKeys[0] || "");
      setTimings(Object.fromEntries(availableActivityKeys.map((key) => [key, ""])));
      setParticipantCounts(Object.fromEntries(
        availableActivityKeys.map((key) => [key, maxParticipants]),
      ));
    }
  }, [open, availableKeysSignature, maxParticipants, activities]);

  const selectedActivity = selectedActivityKey ? activities[selectedActivityKey] : undefined;
  const selectedTiming = timings[selectedActivityKey] || "";
  const selectedParticipants = participantCounts[selectedActivityKey] ?? maxParticipants;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] max-w-2xl flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b border-slate-200 bg-slate-50 px-5 py-4 text-left sm:px-6">
          <div className="mb-1 text-[11px] font-bold uppercase tracking-[0.14em] text-sky-700">
            {availableActivityKeys.length} booked {availableActivityKeys.length === 1 ? "activity" : "activities"}
          </div>
          <DialogTitle className="text-xl text-slate-900">Add an activity to the itinerary</DialogTitle>
          <DialogDescription className="mt-1 max-w-xl text-sm leading-5 text-slate-600">
            Choose an activity, set its time and guest count, then add it to the selected day.
          </DialogDescription>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2.5" aria-live="polite">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-sky-800">Selected day</p>
              <p className="text-sm font-semibold text-slate-900">{selectedDayLabel || "No day selected"}</p>
            </div>
            <p className="text-sm font-medium text-slate-700">
              {selectedDate ? new Date(`${selectedDate}T00:00:00Z`).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }) : "Date not set"}
            </p>
          </div>
        </DialogHeader>

        {availableActivityKeys.length === 0 ? (
          <div className="m-5 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-sm leading-6 text-slate-600 sm:m-6">
            No activities are available to add. Each booked activity can be assigned only once. Remove an activity from the itinerary before adding it again. Winter gear and meal vouchers do not need timing.
          </div>
        ) : (
          <>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Choose activity</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {availableActivityKeys.map((activityKey) => {
                  const activity = activities[activityKey];
                  if (!activity) return null;
                  const selected = activityKey === selectedActivityKey;

                  return (
                    <button
                      key={activityKey}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setSelectedActivityKey(activityKey)}
                      className={`flex min-h-[64px] items-start gap-3 rounded-lg border p-3 text-left transition-colors ${selected
                        ? "border-sky-500 bg-sky-50 ring-1 ring-sky-200"
                        : "border-slate-200 bg-white hover:border-sky-300 hover:bg-slate-50"
                      }`}
                    >
                      <span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${selected ? "border-sky-600" : "border-slate-400"}`}>
                        {selected && <span className="h-2 w-2 rounded-full bg-sky-600" />}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-slate-900">{activity.name}</span>
                        <span className="mt-0.5 block text-xs text-slate-500">
                          {activity.timings.length ? `${activity.timings.length} suggested ${activity.timings.length === 1 ? "time" : "times"}` : "Enter a time"}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>

              {selectedActivity && (
                <section className="mt-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5" aria-label={`${selectedActivity.name} details`}>
                  <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Activity details</p>
                      <h3 className="mt-1 text-base font-semibold text-slate-900">{selectedActivity.name}</h3>
                    </div>
                    <span className="rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-800">{selectedParticipants} {selectedParticipants === 1 ? "guest" : "guests"}</span>
                  </div>

                  {selectedActivity.timings.length > 0 && (
                    <div className="mb-3">
                      <p className="mb-2 text-xs font-medium text-slate-600">Suggested times</p>
                      <div className="flex flex-wrap gap-2">
                        {selectedActivity.timings.map((time) => (
                          <button
                            key={time}
                            type="button"
                            onClick={() => setTimings((current) => ({ ...current, [selectedActivityKey]: time }))}
                            className={`rounded-md border px-3 py-2 text-xs font-medium transition-colors ${selectedTiming === time
                              ? "border-sky-600 bg-sky-600 text-white"
                              : "border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50"
                            }`}
                          >
                            {time}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_150px]">
                    <label className="block text-xs font-semibold text-slate-700">
                      Activity time
                      <Input
                        value={selectedTiming}
                        onChange={(event) => setTimings((current) => ({ ...current, [selectedActivityKey]: event.target.value }))}
                        placeholder="Enter a custom time"
                        className="mt-1.5 h-10 bg-white text-sm font-normal"
                      />
                      <span className={`mt-1.5 block text-[11px] ${selectedTiming.trim() ? "text-emerald-700" : "text-amber-700"}`}>
                        {selectedTiming.trim() ? "Time confirmed" : "Choose a suggested time or enter one to continue."}
                      </span>
                    </label>
                    <label className="block text-xs font-semibold text-slate-700">
                      Guests (max {maxParticipants})
                      <Input
                        type="number"
                        min={1}
                        max={maxParticipants}
                        value={selectedParticipants}
                        onChange={(event) => {
                          const count = Math.min(maxParticipants, Math.max(1, Number(event.target.value) || 1));
                          setParticipantCounts((current) => ({ ...current, [selectedActivityKey]: count }));
                        }}
                        className="mt-1.5 h-10 bg-white text-sm font-normal"
                      />
                    </label>
                  </div>
                </section>
              )}
            </div>

            <DialogFooter className="border-t border-slate-200 bg-white px-5 py-3 sm:px-6">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button
                type="button"
                disabled={!selectedActivityKey || !selectedTiming.trim()}
                onClick={() => {
                  onSelectActivity(selectedActivityKey, selectedTiming.trim(), selectedParticipants);
                  onOpenChange(false);
                }}
                className="bg-sky-700 text-white hover:bg-sky-800"
              >
                Add to itinerary
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
