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

type HotelPickerProps = { value: string; label: string; onChange: (value: string) => void; className?: string };

function HotelPicker({ value, label, onChange, className = "" }: HotelPickerProps) {
  return <div className={`flex min-w-0 gap-1 ${className}`}>
    <Input aria-label={label} className="h-8 min-w-0 flex-1 bg-white text-xs font-normal" value={value} onChange={(event) => onChange(event.target.value)} placeholder="Enter hotel name" />
    <select aria-label={`Choose ${label.toLowerCase()} from hotel list`} className="h-8 w-[132px] shrink-0 rounded-md border border-input bg-white px-2 text-[11px] font-normal" value="" onChange={(event) => onChange(event.target.value)}>
      <option value="">Choose from list</option>
      {PREDEFINED_ACCOMMODATIONS.map((hotel) => <option key={hotel} value={hotel}>{hotel}</option>)}
      <option value="Airbnb">Airbnb</option>
    </select>
  </div>;
}

export function InvoiceScheduleDetailsFields({ details, guestCount, onChange, onArrivalDateChange, onDepartureDateChange }: Props) {
  const updateHotel = (index: number, hotel: string) => onChange({
    hotelStays: details.hotelStays.map((stay, stayIndex) => stayIndex === index ? { ...stay, hotel } : stay),
  });

  return <section className="no-print mt-2 rounded-md border border-slate-200 bg-slate-50 p-3">
    <div className="mb-3 border-b border-slate-200 pb-2">
      <h3 className="text-sm font-bold text-slate-900">Schedule registration details</h3>
      <p className="mt-1 text-xs text-slate-600">These details save to Schedule with the invoice. Quotation details carry over when converted.</p>
    </div>
    <div className="grid gap-3 lg:grid-cols-2">
      <section className="rounded-md border border-slate-200 bg-white p-3">
        <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-700">1. Group setup</h4>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="text-xs font-semibold">Language<Input className="mt-1 h-8 bg-white text-xs font-normal" value={details.language} onChange={(event) => onChange({ language: event.target.value })} /></label>
          <label className="text-xs font-semibold">Agent<Input list="invoice-agent-options" className="mt-1 h-8 bg-white text-xs font-normal" value={details.agent} onChange={(event) => onChange({ agent: event.target.value })} placeholder="Agent code or name" /></label>
          <datalist id="invoice-agent-options">{PREDEFINED_AGENTS.map((agent) => <option key={agent.code} value={agent.code}>{agent.name}</option>)}</datalist>
          <label className="text-xs font-semibold sm:col-span-2">Group ID<Input className="mt-1 h-8 bg-white text-xs font-normal" value={details.groupId} onChange={(event) => onChange({ groupId: event.target.value })} /></label>
        </div>
        {guestCount > 1 && <div className="mt-3 border-t border-slate-100 pt-3">
          <h5 className="mb-2 text-xs font-semibold text-slate-700">Other guest names</h5>
          <div className="grid gap-2 sm:grid-cols-2">
            {Array.from({ length: guestCount - 1 }).map((_, index) => <Input key={index} className="h-8 bg-white text-xs" value={details.members[index] || ""} onChange={(event) => {
              const members = [...details.members];
              members[index] = event.target.value;
              onChange({ members });
            }} placeholder={`Guest ${index + 2} name`} />)}
          </div>
        </div>}
      </section>

      <section className="rounded-md border border-slate-200 bg-white p-3 lg:col-span-2">
        <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-700">2. Flights &amp; travel dates</h4>
        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-md bg-slate-50 p-3">
            <h5 className="mb-2 text-xs font-semibold text-slate-700">Arrival</h5>
            <div className="grid gap-2 sm:grid-cols-3">
              <label className="text-xs font-semibold">Flight date<Input className="mt-1 h-8 bg-white text-xs font-normal" type="date" value={details.arrivalDate} onChange={(event) => onArrivalDateChange(event.target.value)} /></label>
              <label className="text-xs font-semibold">Time<Input className="mt-1 h-8 bg-white text-xs font-normal" type="time" value={details.arrivalTime} onChange={(event) => onChange({ arrivalTime: event.target.value })} /></label>
              <label className="text-xs font-semibold">Flight number<Input className="mt-1 h-8 bg-white text-xs font-normal" value={details.arrivalFlight} onChange={(event) => onChange({ arrivalFlight: event.target.value })} /></label>
            </div>
          </div>
          <div className="rounded-md bg-slate-50 p-3">
            <h5 className="mb-2 text-xs font-semibold text-slate-700">Departure</h5>
            <div className="grid gap-2 sm:grid-cols-3">
              <label className="text-xs font-semibold">Flight date<Input className="mt-1 h-8 bg-white text-xs font-normal" type="date" value={details.departureDate} onChange={(event) => onDepartureDateChange(event.target.value)} /></label>
              <label className="text-xs font-semibold">Time<Input className="mt-1 h-8 bg-white text-xs font-normal" type="time" value={details.departureTime} onChange={(event) => onChange({ departureTime: event.target.value })} /></label>
              <label className="text-xs font-semibold">Flight number<Input className="mt-1 h-8 bg-white text-xs font-normal" value={details.departureFlight} onChange={(event) => onChange({ departureFlight: event.target.value })} /></label>
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-md border border-slate-200 bg-white p-3 lg:col-span-2">
        <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-700">3. Accommodation</h4>
        <label className="block text-xs font-semibold">Default hotel<HotelPicker className="mt-1" value={details.accommodation} label="Default hotel" onChange={(accommodation) => onChange({
          accommodation,
          hotelStays: details.hotelStays.map((stay) => ({ ...stay, hotel: accommodation })),
        })} /><span className="mt-1 block text-[10px] font-normal text-slate-500">Changing the default updates every night; each night can still be edited below.</span></label>
        {details.hotelStays.length ? <div className="mt-3 border-t border-slate-100 pt-3">
          <h5 className="mb-2 text-xs font-semibold text-slate-700">Hotel stay by night</h5>
          <div className="grid gap-2 sm:grid-cols-2">
            {details.hotelStays.map((stay, index) => <label key={stay.date} className="grid items-center gap-2 text-xs sm:grid-cols-[110px_1fr]">
              <span className="font-medium text-slate-600">{stay.date}</span>
              <HotelPicker value={stay.hotel} label={`Hotel for ${stay.date}`} onChange={(hotel) => updateHotel(index, hotel)} />
            </label>)}
          </div>
        </div> : <p className="mt-2 text-xs text-slate-500">Set arrival and departure dates to add a hotel for each night.</p>}
      </section>

      <section className="rounded-md border border-slate-200 bg-white p-3">
        <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-700">4. Tour equipment</h4>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="text-xs font-semibold">Gears<Input className="mt-1 h-8 bg-white text-xs font-normal" value={details.gears} onChange={(event) => onChange({ gears: event.target.value })} /></label>
          <label className="text-xs font-semibold">Snowshoe<Input className="mt-1 h-8 bg-white text-xs font-normal" value={details.snowshoe} onChange={(event) => onChange({ snowshoe: event.target.value })} /></label>
        </div>
      </section>

      <section className="rounded-md border border-slate-200 bg-white p-3">
        <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-700">5. Meal vouchers</h4>
        <label className="block text-xs font-semibold">DNR<Input className="mt-1 h-8 bg-white text-xs font-normal" value={details.dnr} onChange={(event) => onChange({ dnr: event.target.value })} /></label>
        <p className="mt-1 text-[10px] text-slate-500">Paid meal vouchers save here as B#, Y#, MP#.</p>
      </section>

      <section className="rounded-md border border-slate-200 bg-white p-3 lg:col-span-2">
        <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-700">6. Schedule notes</h4>
        <label className="block text-xs font-semibold">Remarks<textarea className="mt-1 min-h-16 w-full rounded-md border bg-white px-3 py-2 text-xs font-normal" value={details.remarks} onChange={(event) => onChange({ remarks: event.target.value })} /></label>
      </section>
    </div>
  </section>;
}
