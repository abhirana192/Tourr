import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { joinMemberName, splitMemberName, type TourFlightGroup } from "@/lib/flightGroups";

const parseFlight = (value: string) => {
  const [date = "", time = "", ...flightParts] = value.split("|").map((part) => part.trim());
  return { date, time, flight: flightParts.join(" | ") };
};

const serializeFlight = (date: string, time: string, flight: string) =>
  date || time || flight ? `${date} | ${time} | ${flight}` : "";

export function FlightGroupsDialog({
  open,
  groups,
  totalPax,
  saving,
  onOpenChange,
  onChange,
  onSave,
}: {
  open: boolean;
  groups: TourFlightGroup[];
  totalPax: number;
  saving: boolean;
  onOpenChange: (open: boolean) => void;
  onChange: (groups: TourFlightGroup[]) => void;
  onSave: () => void;
}) {
  const assignedPax = groups.reduce((total, group) => total + (Number(group.pax) || 0), 0);
  const groupsAreValid = groups.length > 0 && groups.every((group) => {
    const arrivalDate = group.arrival.split("|")[0].trim();
    const departureDate = group.departure.split("|")[0].trim();
    return group.leader.trim() && Number.isInteger(Number(group.pax)) && group.pax > 0 &&
      /^\d{4}-\d{2}-\d{2}$/.test(arrivalDate) && /^\d{4}-\d{2}-\d{2}$/.test(departureDate) && arrivalDate <= departureDate;
  });

  const updateGroup = (groupId: string, updates: Partial<TourFlightGroup>) => {
    onChange(groups.map((group) => group.id === groupId ? { ...group, ...updates } : group));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-4xl">
        <DialogHeader>
          <DialogTitle>Manage Flight Groups</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-gray-600">
          Each group has its own leader, passenger count, arrival, and departure. Activities stay shared across the full tour.
        </p>
        <div className="space-y-4">
          {groups.map((group, index) => {
            const arrival = parseFlight(group.arrival);
            const departure = parseFlight(group.departure);
            return (
              <section key={group.id} className="rounded-lg border border-gray-200 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="font-semibold text-gray-900">Flight Group {index + 1}</h3>
                  {groups.length > 1 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onChange(groups.filter((item) => item.id !== group.id))}
                    >
                      <Trash2 className="mr-1 h-4 w-4" /> Remove
                    </Button>
                  )}
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="text-sm font-medium text-gray-700">
                    Group leader
                    <Input value={group.leader} onChange={(event) => updateGroup(group.id, { leader: event.target.value })} />
                  </label>
                  <label className="text-sm font-medium text-gray-700">
                    Passengers
                    <Input type="number" min={1} value={group.pax || ""} onChange={(event) => updateGroup(group.id, { pax: Number(event.target.value) })} />
                  </label>
                  <div className="sm:col-span-2">
                    <p className="mb-2 text-sm font-medium text-gray-700">Member names</p>
                    <div className="space-y-2">
                      {Array.from({ length: Math.max(Number(group.pax) - 1, group.members.split(",").length) }).map((_, memberIndex) => {
                        const member = splitMemberName(group.members.split(",")[memberIndex]?.trim() || "");
                        const updateMember = (part: "firstName" | "lastName", value: string) => {
                          const members = group.members.split(",").map((name) => name.trim());
                          const updatedMember = { ...member, [part]: value };
                          members[memberIndex] = joinMemberName(updatedMember.firstName, updatedMember.lastName);
                          updateGroup(group.id, { members: members.join(", ") });
                        };
                        return <div key={memberIndex} className="rounded-lg border border-gray-200 bg-gray-50 p-3">
                          <p className="mb-2 text-xs font-bold uppercase tracking-wide text-gray-700">Flight Group {index + 1} · Member #{memberIndex + 2}</p>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <Input aria-label={`Flight group ${index + 1} member ${memberIndex + 2} first name`} value={member.firstName} onChange={(event) => updateMember("firstName", event.target.value)} placeholder="First name" />
                            <Input aria-label={`Flight group ${index + 1} member ${memberIndex + 2} last name`} value={member.lastName} onChange={(event) => updateMember("lastName", event.target.value)} placeholder="Last name" />
                          </div>
                        </div>;
                      })}
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <div className="mb-2 text-sm font-semibold text-gray-800">Arrival</div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <Input aria-label="Arrival date" type="date" value={arrival.date} onChange={(event) => updateGroup(group.id, { arrival: serializeFlight(event.target.value, arrival.time, arrival.flight) })} />
                      <Input aria-label="Arrival time" type="time" value={arrival.time} onChange={(event) => updateGroup(group.id, { arrival: serializeFlight(arrival.date, event.target.value, arrival.flight) })} />
                      <Input aria-label="Arrival flight number" value={arrival.flight} onChange={(event) => updateGroup(group.id, { arrival: serializeFlight(arrival.date, arrival.time, event.target.value) })} placeholder="Flight number" />
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <div className="mb-2 text-sm font-semibold text-gray-800">Departure</div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <Input aria-label="Departure date" type="date" value={departure.date} onChange={(event) => updateGroup(group.id, { departure: serializeFlight(event.target.value, departure.time, departure.flight) })} />
                      <Input aria-label="Departure time" type="time" value={departure.time} onChange={(event) => updateGroup(group.id, { departure: serializeFlight(departure.date, event.target.value, departure.flight) })} />
                      <Input aria-label="Departure flight number" value={departure.flight} onChange={(event) => updateGroup(group.id, { departure: serializeFlight(departure.date, departure.time, event.target.value) })} placeholder="Flight number" />
                    </div>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => onChange([...groups, {
              id: crypto.randomUUID(),
              leader: "",
              pax: 0,
              arrival: "",
              departure: "",
              members: "",
              arrival_notes: "",
              departure_notes: "",
            }])}
          >
            <Plus className="mr-1 h-4 w-4" /> Add Flight Group
          </Button>
          <span className={`text-sm font-semibold ${assignedPax === totalPax ? "text-green-700" : "text-amber-700"}`}>
            Passenger total: {assignedPax} / {totalPax}
          </span>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button type="button" onClick={onSave} disabled={saving || assignedPax !== totalPax || !groupsAreValid}>
            {saving ? "Saving..." : "Save Flight Groups"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
