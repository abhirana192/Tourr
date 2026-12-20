import { Input } from "@/components/ui/input";
import { useState } from "react";
import { generateGroupId, normalizeGroupId } from "@shared/api";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { InlineSuggestionInput } from "@/components/InlineSuggestionInput";
import { joinMemberName, splitMemberName } from "@/lib/flightGroups";
import { getAgentDisplayName, PREDEFINED_ACCOMMODATIONS, PREDEFINED_AGENTS, PREDEFINED_LANGUAGES } from "@/lib/tourOptions";
import { useAuth } from "@/hooks/useAuth";

export type HotelStay = { date: string; hotel: string };

export type InvoiceTourDetails = {
  language: string;
  groupId: string;
  groupTourIds: string[];
  dnr: string;
  agent: string;
  arrivalDate: string;
  arrivalTime: string;
  arrivalFlight: string;
  departureDate: string;
  departureTime: string;
  departureFlight: string;
  accommodation: string;
  hotelStays: HotelStay[];
  gears: string;
  snowshoe: string;
  members: string[];
  remarks: string;
};

export const emptyInvoiceTourDetails = (): InvoiceTourDetails => ({
  language: "English",
  groupId: "",
  groupTourIds: [],
  dnr: "",
  agent: "",
  arrivalDate: "",
  arrivalTime: "",
  arrivalFlight: "",
  departureDate: "",
  departureTime: "",
  departureFlight: "",
  accommodation: "",
  hotelStays: [],
  gears: "",
  snowshoe: "",
  members: [],
  remarks: "",
});

type GroupTourOption = { id: string; name: string; invoice: string; leader?: string; email?: string; group_id?: string; reservation_number?: string; arrival?: string; departure?: string; start_date: string; pax?: number; language?: string; agent?: string; accommodation?: string };

type Props = {
  details: InvoiceTourDetails;
  guestCount: number;
  groupTours: GroupTourOption[];
  currentTourId?: string;
  hideAccommodation?: boolean;
  onChange: (changes: Partial<InvoiceTourDetails>) => void;
  onArrivalDateChange: (date: string) => void;
  onDepartureDateChange: (date: string) => void;
};

type HotelPickerProps = { value: string; label: string; onChange: (value: string) => void; className?: string };

function HotelPicker({ value, label, onChange, className = "" }: HotelPickerProps) {
  return <InlineSuggestionInput
    label={label}
    value={value}
    onChange={onChange}
    placeholder="Enter or choose hotel"
    className={className}
    suggestions={[...PREDEFINED_ACCOMMODATIONS.map((hotel) => ({ value: hotel })), { value: "Airbnb" }]}
  />;
}

function AgentPicker({ value, onChange, className = "" }: { value: string; onChange: (value: string) => void; className?: string }) {
  const { user } = useAuth();
  return <div className={className}>
    <InlineSuggestionInput
      label="Agent code"
      value={value ? getAgentDisplayName(value, false) : ""}
      onChange={onChange}
      placeholder="Enter or choose agent code"
      suggestions={PREDEFINED_AGENTS.map((agent) => ({ value: agent.code, label: user?.role === "admin" ? `${agent.code} - ${agent.name}` : agent.code }))}
    />
    {user?.role === "admin" && value && <p className="mt-1 text-xs text-slate-500">{getAgentDisplayName(value, true)}</p>}
  </div>;
}

export function InvoiceScheduleDetailsFields({ details, guestCount, groupTours, currentTourId = "", hideAccommodation = false, onChange, onArrivalDateChange, onDepartureDateChange }: Props) {
  const [groupTourDialogOpen, setGroupTourDialogOpen] = useState(false);
  const [groupTourSearch, setGroupTourSearch] = useState("");
  const [draftGroupTourIds, setDraftGroupTourIds] = useState<string[]>(details.groupTourIds || []);
  const availableGroupTours = groupTours.filter((tour) => tour.id !== currentTourId);
  const normalizedGroupId = normalizeGroupId(details.groupId || "");
  const selectedGroupTourIds = [...new Set([
    ...(details.groupTourIds || []),
    ...availableGroupTours.filter((tour) => normalizedGroupId && normalizeGroupId(tour.group_id || "") === normalizedGroupId).map((tour) => tour.id),
  ])];
  const matchingGroupTours = availableGroupTours.filter((tour) =>
    [tour.name, tour.leader, tour.invoice, tour.email, tour.group_id, tour.reservation_number, tour.arrival, tour.departure, tour.start_date].filter(Boolean).join(" ").toLowerCase().includes(groupTourSearch.trim().toLowerCase()),
  );
  const selectedGroupTours = availableGroupTours.filter((tour) => selectedGroupTourIds.includes(tour.id));
  const updateHotel = (index: number, hotel: string) => onChange({
    hotelStays: details.hotelStays.map((stay, stayIndex) => stayIndex === index ? { ...stay, hotel } : stay),
  });

  return <section className="no-print mt-4 rounded-xl border border-slate-200 bg-slate-100/70 p-5 shadow-sm">
    <div className="mb-5 border-b border-slate-200 pb-4">
      <h3 className="text-base font-bold text-slate-900">Schedule registration details</h3>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">These details save to Schedule with the invoice. Quotation details carry over when converted.</p>
    </div>
    <div className="grid gap-5 lg:grid-cols-2">
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
        <h4 className="mb-4 text-sm font-semibold text-slate-900">1. Group setup</h4>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium text-slate-700">Language<select aria-label="Language" className="mt-2 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal" value={PREDEFINED_LANGUAGES.includes(details.language) ? details.language : details.language ? "Other" : "English"} onChange={(event) => onChange({ language: event.target.value })}>{PREDEFINED_LANGUAGES.map((language) => <option key={language} value={language}>{language}</option>)}<option value="Other">Other language</option></select></label>
          {!PREDEFINED_LANGUAGES.includes(details.language) && <label className="text-sm font-medium text-slate-700">Other language (staff note)<Input className="mt-2 h-10 rounded-lg bg-white text-sm font-normal" value={details.language === "Other" ? "" : details.language} placeholder="e.g. Spanish" onChange={(event) => onChange({ language: event.target.value || "Other" })} /><span className="mt-1 block text-xs font-normal text-slate-500">Internal note for arranging a third-party guide if needed.</span></label>}
          <label className="block text-sm font-medium text-slate-700 sm:col-span-2">Agent<AgentPicker className="mt-2" value={details.agent} onChange={(agent) => onChange({ agent })} /></label>
          <div className="sm:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
              <div>
                <p className="text-sm font-semibold text-slate-800">Group Tour</p>
                <p className="mt-1 text-xs text-slate-500">Attach saved tours to coordinate their activity schedule.</p>
              </div>
              <Button type="button" variant="outline" onClick={() => {
                setDraftGroupTourIds(selectedGroupTourIds);
                setGroupTourSearch("");
                setGroupTourDialogOpen(true);
              }}>Select saved tours</Button>
            </div>
            {selectedGroupTours.length > 0 ? <div className="mt-2 flex flex-wrap gap-2">
              {selectedGroupTours.map((tour) => <span key={tour.id} className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-800">{tour.name || tour.leader || "Unnamed tour"} · {tour.invoice || "No invoice"}</span>)}
            </div> : <p className="mt-2 text-xs text-slate-500">No tours attached.</p>}
            <Dialog open={groupTourDialogOpen} onOpenChange={setGroupTourDialogOpen}>
              <DialogContent className="max-w-2xl">
                <DialogHeader>
                  <DialogTitle>Group Tour</DialogTitle>
                  <DialogDescription>Search saved tours by guest name, invoice, reservation, email, flight details, date, or Group ID. Selecting a member of an existing group includes that group.</DialogDescription>
                </DialogHeader>
                <Input aria-label="Search saved tours" placeholder="Search name, invoice, email, or Group ID" value={groupTourSearch} onChange={(event) => setGroupTourSearch(event.target.value)} />
                <div className="max-h-[50vh] space-y-2 overflow-y-auto">
                  {matchingGroupTours.length ? matchingGroupTours.map((tour) => <label key={tour.id} className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 p-3 hover:bg-slate-50">
                    <input type="checkbox" checked={draftGroupTourIds.includes(tour.id)} onChange={(event) => {
                      const relatedIds = tour.group_id
                        ? availableGroupTours.filter((candidate) => normalizeGroupId(candidate.group_id || "") === normalizeGroupId(tour.group_id || "")).map((candidate) => candidate.id)
                        : [tour.id];
                      setDraftGroupTourIds((current) => event.target.checked
                        ? [...new Set([...current, ...relatedIds])]
                        : current.filter((id) => !relatedIds.includes(id)));
                    }} className="mt-1 h-4 w-4 accent-blue-600" />
                    <span className="min-w-0">
                      <span className="block font-semibold text-slate-900">{tour.name || tour.leader || "Unnamed tour"}</span>
                      <span className="mt-1 block text-xs text-slate-600">Invoice: {tour.invoice || "Not assigned"} · {tour.pax || 1} guests · {tour.start_date || "Date not set"}</span>
                      {tour.reservation_number && <span className="block text-xs text-slate-500">Reservation: {tour.reservation_number}</span>}
                      {tour.email && <span className="block text-xs text-slate-500">{tour.email}</span>}
                      {tour.group_id && <span className="block text-xs text-blue-700">Current Group ID: {tour.group_id}</span>}
                    </span>
                  </label>) : <p className="py-8 text-center text-sm text-slate-500">No saved tours match this search.</p>}
                </div>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setGroupTourDialogOpen(false)}>Cancel</Button>
                  <Button type="button" onClick={() => {
                    const selectedTours = availableGroupTours.filter((tour) => draftGroupTourIds.includes(tour.id));
                    const sharedGroupIds = [...new Set(selectedTours.map((tour) => tour.group_id?.trim()).filter((groupId): groupId is string => Boolean(groupId)))];
                    const sharesOneExistingGroup = selectedTours.length > 0 && sharedGroupIds.length === 1 && selectedTours.every((tour) => normalizeGroupId(tour.group_id || "") === normalizeGroupId(sharedGroupIds[0]));
                    const groupId = selectedTours.length === 0 ? "" : sharesOneExistingGroup ? sharedGroupIds[0] : generateGroupId(groupTours.map((tour) => tour.group_id || ""));
                    onChange({ groupTourIds: draftGroupTourIds, groupId });
                    setGroupTourDialogOpen(false);
                  }}>Attach {draftGroupTourIds.length} tour{draftGroupTourIds.length === 1 ? "" : "s"}</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </div>
        {guestCount > 1 && <div className="mt-5 border-t border-slate-100 pt-4">
          <h5 className="mb-3 text-sm font-semibold text-slate-800">Additional members <span className="font-normal text-slate-500">(main guest is Member #1)</span></h5>
          <div className="grid gap-3 sm:grid-cols-2">
            {Array.from({ length: guestCount - 1 }).map((_, index) => {
              const member = splitMemberName(details.members[index] || "");
              const updateMember = (part: "firstName" | "lastName", value: string) => {
                const updatedMember = { ...member, [part]: value };
                const members = [...details.members];
                members[index] = joinMemberName(updatedMember.firstName, updatedMember.lastName);
                onChange({ members });
              };
              return <div key={index} className="rounded-lg border border-slate-200 bg-white p-3">
                <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-700">Member #{index + 2}</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <Input aria-label={`Member ${index + 2} first name`} className="h-10 rounded-lg bg-white text-sm" value={member.firstName} onChange={(event) => updateMember("firstName", event.target.value)} placeholder="First name" />
                  <Input aria-label={`Member ${index + 2} last name`} className="h-10 rounded-lg bg-white text-sm" value={member.lastName} onChange={(event) => updateMember("lastName", event.target.value)} placeholder="Last name" />
                </div>
              </div>;
            })}
          </div>
        </div>}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
        <h4 className="mb-4 text-sm font-semibold text-slate-900">2. Flights &amp; travel dates</h4>
        <div className="grid gap-4">
          <div className="rounded-lg bg-slate-50/80 p-4">
            <h5 className="mb-3 text-sm font-semibold text-slate-800">Arrival</h5>
            <div className="grid gap-4 sm:grid-cols-3">
              <label className="text-sm font-medium text-slate-700">Flight date<Input className="mt-2 h-10 rounded-lg bg-white text-sm font-normal" type="date" value={details.arrivalDate} onChange={(event) => onArrivalDateChange(event.target.value)} /></label>
              <label className="text-sm font-medium text-slate-700">Time<Input className="mt-2 h-10 rounded-lg bg-white text-sm font-normal" type="time" value={details.arrivalTime} onChange={(event) => onChange({ arrivalTime: event.target.value })} /></label>
              <label className="text-sm font-medium text-slate-700">Flight number<Input className="mt-2 h-10 rounded-lg bg-white text-sm font-normal" value={details.arrivalFlight} onChange={(event) => onChange({ arrivalFlight: event.target.value })} /></label>
            </div>
          </div>
          <div className="rounded-lg bg-slate-50/80 p-4">
            <h5 className="mb-3 text-sm font-semibold text-slate-800">Departure</h5>
            <div className="grid gap-4 sm:grid-cols-3">
              <label className="text-sm font-medium text-slate-700">Flight date<Input className="mt-2 h-10 rounded-lg bg-white text-sm font-normal" type="date" value={details.departureDate} onChange={(event) => onDepartureDateChange(event.target.value)} /></label>
              <label className="text-sm font-medium text-slate-700">Time<Input className="mt-2 h-10 rounded-lg bg-white text-sm font-normal" type="time" value={details.departureTime} onChange={(event) => onChange({ departureTime: event.target.value })} /></label>
              <label className="text-sm font-medium text-slate-700">Flight number<Input className="mt-2 h-10 rounded-lg bg-white text-sm font-normal" value={details.departureFlight} onChange={(event) => onChange({ departureFlight: event.target.value })} /></label>
            </div>
          </div>
        </div>
      </section>

      {!hideAccommodation && <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
        <h4 className="mb-4 text-sm font-semibold text-slate-900">3. Accommodation</h4>
        <label className="block text-sm font-medium text-slate-700">Default hotel<HotelPicker className="mt-2" value={details.accommodation} label="Default hotel" onChange={(accommodation) => onChange({
          accommodation,
          hotelStays: details.hotelStays.map((stay) => ({ ...stay, hotel: accommodation })),
        })} /><span className="mt-2 block text-xs font-normal leading-relaxed text-slate-500">Changing the default updates every night; each night can still be edited below.</span></label>
        {details.hotelStays.length ? <div className="mt-5 border-t border-slate-100 pt-4">
          <h5 className="mb-3 text-sm font-semibold text-slate-800">Hotel stay by night</h5>
          <div className="grid gap-4">
            {details.hotelStays.map((stay, index) => <label key={stay.date} className="grid items-center gap-3 text-sm sm:grid-cols-[120px_1fr]">
              <span className="font-medium text-slate-600">{stay.date}</span>
              <HotelPicker value={stay.hotel} label={`Hotel for ${stay.date}`} onChange={(hotel) => updateHotel(index, hotel)} />
            </label>)}
          </div>
        </div> : <p className="mt-2 text-xs text-slate-500">Set arrival and departure dates to add a hotel for each night.</p>}
      </section>}

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h4 className="mb-4 text-sm font-semibold text-slate-900">{hideAccommodation ? "3." : "4."} Tour equipment</h4>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium text-slate-700">Gears<Input className="mt-2 h-10 rounded-lg bg-white text-sm font-normal" value={details.gears} onChange={(event) => onChange({ gears: event.target.value })} /></label>
          <label className="text-sm font-medium text-slate-700">Snowshoe<Input className="mt-2 h-10 rounded-lg bg-white text-sm font-normal" value={details.snowshoe} onChange={(event) => onChange({ snowshoe: event.target.value })} /></label>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h4 className="mb-4 text-sm font-semibold text-slate-900">{hideAccommodation ? "4." : "5."} Meal vouchers</h4>
        <label className="block text-sm font-medium text-slate-700">DNR<Input className="mt-2 h-10 rounded-lg bg-white text-sm font-normal" value={details.dnr} onChange={(event) => onChange({ dnr: event.target.value })} /></label>
        <p className="mt-2 text-xs leading-relaxed text-slate-500">Paid meal vouchers save here as B#, Y#, MP#.</p>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
        <h4 className="mb-4 text-sm font-semibold text-slate-900">{hideAccommodation ? "5." : "6."} Schedule notes</h4>
        <label className="block text-sm font-medium text-slate-700">Remarks<textarea className="mt-2 min-h-24 w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm font-normal" value={details.remarks} onChange={(event) => onChange({ remarks: event.target.value })} /></label>
      </section>
    </div>
  </section>;
}
