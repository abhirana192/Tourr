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
      <DialogContent className="flex max-h-[90vh] max-w-xl flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b border-slate-200 bg-slate-50 px-5 py-4 text-left sm:px-6">
          <div className="mb-1 text-[11px] font-bold uppercase tracking-[0.14em] text-sky-700">
            {availableActivityKeys.length} booked {availableActivityKeys.length === 1 ? "activity" : "activities"}
          </div>
          <DialogTitle className="text-xl text-slate-900">Add an activity to the itinerary</DialogTitle>
          <DialogDescription className="mt-1 max-w-xl text-sm leading-5 text-slate-600">
            Confirm the activity time before adding it to the selected day.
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

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6">
          {availableActivityKeys.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-sm leading-6 text-slate-600">
              No activities are available to add. Each booked activity can be assigned only once. Remove an activity from the itinerary before adding it again. Winter gear and meal vouchers do not need timing.
            </div>
          ) : (
            <div className="space-y-3">
              <label className="block text-xs font-semibold text-slate-700">
                1. Choose a booked activity
                <select
                  value={selectedActivityKey}
                  onChange={(event) => setSelectedActivityKey(event.target.value)}
                  className="mt-1.5 h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 shadow-sm outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-200"
                >
                  {availableActivityKeys.map((activityKey) => activities[activityKey] && (
                    <option key={activityKey} value={activityKey}>{activities[activityKey].name}</option>
                  ))}
                </select>
              </label>

              {selectedActivity && (
                <section className="rounded-xl border border-sky-200 bg-sky-50/50 p-4" aria-label={`${selectedActivity.name} time and guest count`}>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">2. Confirm activity time</p>
                      <p className="mt-0.5 text-sm font-semibold text-slate-900">{selectedActivity.name}</p>
                    </div>
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${selectedTiming.trim() ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>
                      {selectedTiming.trim() ? "Time confirmed" : "Time required"}
                    </span>
                  </div>

                  {selectedActivity.timings.length > 0 && (
                    <div className="mb-3">
                      <p className="mb-1.5 text-xs font-medium text-slate-600">Tap a suggested time</p>
                      <div className="flex flex-wrap gap-2">
                        {selectedActivity.timings.map((time) => (
                          <button
                            key={time}
                            type="button"
                            aria-pressed={selectedTiming === time}
                            onClick={() => setTimings((current) => ({ ...current, [selectedActivityKey]: time }))}
                            className={`min-h-10 rounded-md border px-3 py-2 text-xs font-semibold transition-colors ${selectedTiming === time
                              ? "border-sky-700 bg-sky-700 text-white"
                              : "border-slate-300 bg-white text-slate-700 hover:border-sky-400 hover:bg-sky-50"
                            }`}
                          >
                            {time}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_130px]">
                    <label className="block text-xs font-semibold text-slate-700">
                      Or enter a custom time
                      <Input
                        value={selectedTiming}
                        onChange={(event) => setTimings((current) => ({ ...current, [selectedActivityKey]: event.target.value }))}
                        placeholder="Enter activity time"
                        className="mt-1.5 h-10 bg-white text-sm font-normal"
                      />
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
            {selectedTiming.trim() ? "Add to itinerary" : "Choose a time to continue"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
