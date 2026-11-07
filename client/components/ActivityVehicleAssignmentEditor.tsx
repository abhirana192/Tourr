import { Plus, Trash2 } from "lucide-react";

export interface ActivityVanAssignment {
  van: string;
  employees: string[];
}

interface StaffOption {
  id: string;
  name: string;
}

interface ActivityVehicleAssignmentEditorProps {
  vehicles: ActivityVanAssignment[];
  staffList: StaffOption[];
  editing: boolean;
  onChange: (vehicles: ActivityVanAssignment[]) => void;
}

export function ActivityVehicleAssignmentEditor({
  vehicles,
  staffList,
  editing,
  onChange,
}: ActivityVehicleAssignmentEditorProps) {
  const updateVehicle = (index: number, update: Partial<ActivityVanAssignment>) => {
    onChange(vehicles.map((vehicle, vehicleIndex) =>
      vehicleIndex === index ? { ...vehicle, ...update } : vehicle,
    ));
  };

  if (!editing) {
    return vehicles.length === 0 ? (
      <span className="text-sm text-gray-500">No vans or staff assigned</span>
    ) : (
      <div className="space-y-1 text-sm">
        {vehicles.map((vehicle, index) => (
          <div key={`${vehicle.van}-${index}`}>
            <span className="font-medium text-gray-900">{vehicle.van || `Van ${index + 1}`}:</span>{" "}
            <span className="text-gray-700">{vehicle.employees.length ? vehicle.employees.join(", ") : "No staff assigned"}</span>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="w-full space-y-3">
      {vehicles.map((vehicle, index) => (
        <div key={`${vehicle.van}-${index}`} className="rounded border border-gray-200 bg-white p-3">
          <div className="mb-2 flex items-center gap-2">
            <label className="text-xs font-medium text-gray-700">Van {index + 1}</label>
            <input
              type="text"
              value={vehicle.van}
              onChange={(event) => updateVehicle(index, { van: event.target.value })}
              placeholder="e.g., Van A"
              className="min-w-0 flex-1 rounded border border-gray-300 px-2 py-1 text-sm"
            />
            <button
              type="button"
              onClick={() => onChange(vehicles.filter((_, vehicleIndex) => vehicleIndex !== index))}
              className="rounded p-1 text-gray-500 hover:bg-red-50 hover:text-red-600"
              aria-label={`Remove van ${index + 1}`}
            >
              <Trash2 size={16} />
            </button>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {staffList.length === 0 ? (
              <span className="text-xs text-gray-500">No staff available</span>
            ) : staffList.map((staff) => (
              <label key={staff.id} className="flex items-center gap-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={vehicle.employees.includes(staff.name)}
                  onChange={(event) => {
                    const employees = event.target.checked
                      ? [...vehicle.employees, staff.name]
                      : vehicle.employees.filter((name) => name !== staff.name);
                    updateVehicle(index, { employees });
                  }}
                  className="h-4 w-4"
                />
                {staff.name}
              </label>
            ))}
          </div>
        </div>
      ))}
      <button
        type="button"
        onClick={() => onChange([...vehicles, { van: "", employees: [] }])}
        className="inline-flex items-center gap-1 rounded border border-blue-300 px-3 py-1.5 text-sm font-medium text-blue-700 hover:bg-blue-50"
      >
        <Plus size={15} /> Add van
      </button>
    </div>
  );
}
