import { Input } from "@/components/ui/input";
import { PREDEFINED_ACCOMMODATIONS, PREDEFINED_AGENTS } from "@/lib/tourOptions";

export type HotelStay = { date: string; hotel: string };

export type InvoiceTourDetails = {
  language: string;
  groupId: string;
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
  language: "",
  groupId: "",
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

type Props = {
  details: InvoiceTourDetails;
  guestCount: number;
  onChange: (changes: Partial<InvoiceTourDetails>) => void;
  onArrivalDateChange: (date: string) => void;
  onDepartureDateChange: (date: string) => void;
};

export function InvoiceScheduleDetailsFields({ details, guestCount, onChange, onArrivalDateChange, onDepartureDateChange }: Props) {
  const updateHotel = (index: number, hotel: string) => onChange({
    hotelStays: details.hotelStays.map((stay, stayIndex) => stayIndex === index ? { ...stay, hotel } : stay),
  });

  return <details className="no-print mt-2 rounded-md border border-slate-200 bg-slate-50 p-3">
    <summary className="cursor-pointer text-sm font-bold text-slate-900">Schedule registration details</summary>
    <p className="mb-3 mt-1 text-xs text-slate-600">These details save to Schedule with the invoice. Quotation details carry over when converted.</p>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <label className="text-xs font-semibold">Language<Input className="mt-1 h-8 bg-white text-xs font-normal" value={details.language} onChange={(event) => onChange({ language: event.target.value })} /></label>
      <label className="text-xs font-semibold">Group ID<Input className="mt-1 h-8 bg-white text-xs font-normal" value={details.groupId} onChange={(event) => onChange({ groupId: event.target.value })} /></label>
      <label className="text-xs font-semibold">DNR<Input className="mt-1 h-8 bg-white text-xs font-normal" value={details.dnr} onChange={(event) => onChange({ dnr: event.target.value })} /><span className="mt-1 block text-[10px] font-normal text-slate-500">Paid meal vouchers save here as MV: B#, Y#, MP#.</span></label>
      <label className="text-xs font-semibold">Agent<Input list="invoice-agent-options" className="mt-1 h-8 bg-white text-xs font-normal" value={details.agent} onChange={(event) => onChange({ agent: event.target.value })} placeholder="Agent code or name" /></label>
      <datalist id="invoice-agent-options">{PREDEFINED_AGENTS.map((agent) => <option key={agent.code} value={agent.code}>{agent.name}</option>)}</datalist>
      <label className="text-xs font-semibold">Arrival flight date<Input className="mt-1 h-8 bg-white text-xs font-normal" type="date" value={details.arrivalDate} onChange={(event) => onArrivalDateChange(event.target.value)} /></label>
      <label className="text-xs font-semibold">Arrival time<Input className="mt-1 h-8 bg-white text-xs font-normal" type="time" value={details.arrivalTime} onChange={(event) => onChange({ arrivalTime: event.target.value })} /></label>
      <label className="text-xs font-semibold">Arrival flight number<Input className="mt-1 h-8 bg-white text-xs font-normal" value={details.arrivalFlight} onChange={(event) => onChange({ arrivalFlight: event.target.value })} /></label>
      <label className="text-xs font-semibold">Departure flight date<Input className="mt-1 h-8 bg-white text-xs font-normal" type="date" value={details.departureDate} onChange={(event) => onDepartureDateChange(event.target.value)} /></label>
      <label className="text-xs font-semibold">Departure time<Input className="mt-1 h-8 bg-white text-xs font-normal" type="time" value={details.departureTime} onChange={(event) => onChange({ departureTime: event.target.value })} /></label>
      <label className="text-xs font-semibold">Departure flight number<Input className="mt-1 h-8 bg-white text-xs font-normal" value={details.departureFlight} onChange={(event) => onChange({ departureFlight: event.target.value })} /></label>
      <label className="text-xs font-semibold">Default hotel<Input list="invoice-hotel-options" className="mt-1 h-8 bg-white text-xs font-normal" value={details.accommodation} onChange={(event) => {
        const accommodation = event.target.value;
        onChange({
          accommodation,
          hotelStays: details.hotelStays.map((stay) => ({ ...stay, hotel: stay.hotel || accommodation })),
        });
      }} placeholder="Select or enter a hotel" /></label>
      <datalist id="invoice-hotel-options">{PREDEFINED_ACCOMMODATIONS.map((hotel) => <option key={hotel} value={hotel} />)}<option value="Airbnb" /></datalist>
      <label className="text-xs font-semibold">Gears<Input className="mt-1 h-8 bg-white text-xs font-normal" value={details.gears} onChange={(event) => onChange({ gears: event.target.value })} /></label>
      <label className="text-xs font-semibold">Snowshoe<Input className="mt-1 h-8 bg-white text-xs font-normal" value={details.snowshoe} onChange={(event) => onChange({ snowshoe: event.target.value })} /></label>
    </div>
    {details.hotelStays.length ? <div className="mt-3 space-y-2 rounded-md border border-slate-200 bg-white p-3">
      <h4 className="text-xs font-bold text-slate-800">Hotel stay by night</h4>
      {details.hotelStays.map((stay, index) => <label key={stay.date} className="grid items-center gap-2 text-xs sm:grid-cols-[160px_1fr]">
        <span>{stay.date}</span>
        <Input list="invoice-hotel-options" className="h-8 text-xs" value={stay.hotel} onChange={(event) => updateHotel(index, event.target.value)} placeholder="Select or enter a hotel" />
      </label>)}
    </div> : <p className="mt-2 text-xs text-slate-500">Set arrival and departure dates to add a hotel for each night.</p>}
    <label className="mt-3 block text-xs font-semibold">Schedule remarks<textarea className="mt-1 min-h-16 w-full rounded-md border bg-white px-3 py-2 text-xs font-normal" value={details.remarks} onChange={(event) => onChange({ remarks: event.target.value })} /></label>
    {guestCount > 1 && <div className="mt-3 space-y-2">
      <h4 className="text-xs font-bold text-slate-800">Other guest names</h4>
      {Array.from({ length: guestCount - 1 }).map((_, index) => <Input key={index} className="h-8 bg-white text-xs" value={details.members[index] || ""} onChange={(event) => {
        const members = [...details.members];
        members[index] = event.target.value;
        onChange({ members });
      }} placeholder={`Guest ${index + 2} name`} />)}
    </div>}
  </details>;
}
