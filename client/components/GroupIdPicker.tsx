import { generateGroupId } from "@shared/api";

export function GroupIdPicker({ value, existingGroupIds, onChange, className = "" }: {
  value: string;
  existingGroupIds: string[];
  onChange: (value: string) => void;
  className?: string;
}) {
  const selectedValue = value && existingGroupIds.includes(value) ? `existing:${value}` : value ? "current" : "missing";

  return <select
    aria-label="Group ID"
    className={`h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal ${className}`}
    value={selectedValue}
    onChange={(event) => {
      if (event.target.value === "new") {
        onChange(generateGroupId([...existingGroupIds, value]));
      } else if (event.target.value.startsWith("existing:")) {
        onChange(event.target.value.slice("existing:".length));
      }
    }}
  >
    {value && <option value={selectedValue}>{selectedValue === "current" ? `New group · ${value}` : `Joined group · ${value}`}</option>}
    {!value && <option value="missing">Generating Group ID…</option>}
    {existingGroupIds.map((groupId) => <option key={groupId} value={`existing:${groupId}`}>Join existing group · {groupId}</option>)}
    <option value="new">Generate a new Group ID</option>
  </select>;
}
