import { useState, useEffect } from "react";
import { Calendar, AlertCircle, Printer, FileSpreadsheet, Check } from "lucide-react";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import { toast } from "sonner";
import { getMealVoucherDates, getTourFlightGroups } from "@/lib/flightGroups";

const PREDEFINED_AGENTS = [
  { code: "OT", name: "Owen Travel" },
  { code: "DP", name: "Dragon Palace" },
  { code: "KK", name: "KKDay" },
  { code: "Trip", name: "Tripadvisor" },
  { code: "T4F", name: "Tour 4 Fun" },
  { code: "FE", name: "First Express Travel" },
  { code: "JG", name: "JiGuang Tour" },
];

interface Tour {
  id: string;
  start_date: string;
  invoice: string;
  language: string;
  name: string;
  pax: number;
  group_id: string;
  dnr: string;
  td: string;
  agent: string;
  arrival: string;
  departure: string;
  accommodation: string;
  gears: string;
  snowshoe: string;
  nlt: string;
  city_tour: string;
  hiking: string;
  fishing: string;
  dog_sledging: string;
  snowmobile_atv: string;
  aurora_village: string;
  aurora_village_activity: string;
  payment: string;
  reservation_number: string;
  remarks: string;
  flight_groups?: string;
}

interface DailyActivityCount {
  date: string;
  count: number;
  hiking: number;
  fishing: number;
  dog_sledging: number;
  snowmobile_atv: number;
  aurora_village: number;
  aurora_village_activity: number;
  city_tour: number;
  snowshoe: number;
  dnr: number;
  nlt: number;
  arrival: number;
  departure: number;
}

interface AgentCount {
  agent: string;
  total: number;
}

interface MealVoucherRecord {
  tourId: string;
  flightGroupId: string;
  tourName: string;
  reservationNumber: string;
  groupId: string;
  flightGroupName: string;
  breakfastEligible: number;
  supperEligible: number;
  breakfastIssued: boolean;
  supperIssued: boolean;
}

export default function MonthlyPlan() {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const lastDayOfMonth = new Date(currentYear, currentMonth + 1, 0);
  const daysInMonth = lastDayOfMonth.getDate();

  const defaultFromStr = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-01`;
  const defaultToStr = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;

  const [activities, setActivities] = useState<DailyActivityCount[]>([]);
  const [agents, setAgents] = useState<AgentCount[]>([]);
  const [mealVoucherRecords, setMealVoucherRecords] = useState<MealVoucherRecord[]>([]);
  const [savingVoucherKey, setSavingVoucherKey] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedMonth, setSelectedMonth] = useState(new Date(currentYear, currentMonth, 1));
  const [dateFrom, setDateFrom] = useState<string>(defaultFromStr);
  const [dateTo, setDateTo] = useState<string>(defaultToStr);
  const [isCustomRange, setIsCustomRange] = useState(false);

  // Subscribe to real-time changes
  useRealtimeSync({
    table: "tours",
    onInsert: () => {
      toast.success("New tour added");
      fetchActivities();
    },
    onUpdate: () => {
      toast.info("Tour updated");
      fetchActivities();
    },
    onDelete: () => {
      toast.info("Tour deleted");
      fetchActivities();
    },
  });

  useEffect(() => {
    fetchActivities();
  }, [selectedMonth, isCustomRange, dateFrom, dateTo]);

  const fetchActivities = async () => {
    try {
      setLoading(true);
      setError("");
      const response = await fetch("/api/tours");

      if (!response.ok) {
        throw new Error("Failed to fetch tours");
      }

      const tours: Tour[] = await response.json();

      // Determine the date range to display
      let rangeStartStr: string;
      let rangeEndStr: string;

      if (isCustomRange && dateFrom && dateTo) {
        rangeStartStr = dateFrom;
        rangeEndStr = dateTo;
      } else {
        // Default to current month based on selectedMonth
        const year = selectedMonth.getFullYear();
        const month = selectedMonth.getMonth();

        const lastDayOfMonth = new Date(year, month + 1, 0);
        const daysInMonth = lastDayOfMonth.getDate();

        rangeStartStr = `${year}-${String(month + 1).padStart(2, '0')}-01`;
        rangeEndStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;
      }

      // Helper to extract date from formatted string
      const extractDateFromValue = (val: any) => {
        if (!val) return null;
        const str = String(val).trim();
        const dateStr = str.split('|')[0]?.trim();
        if (!dateStr || !dateStr.match(/^\d{4}-\d{2}-\d{2}$/)) return null;
        return dateStr;
      };
      const extractTimeFromValue = (value: string) => {
        const str = String(value || "").trim();
        if (str.includes("|")) return str.split("|")[1]?.trim() || "";
        return str.substring(10).trim().replace(/^T/, "").split(/\s+/).slice(0, 2).join(" ");
      };

      const voucherResponse = await fetch(`/api/meal-vouchers?periodStart=${rangeStartStr}&periodEnd=${rangeEndStr}`);
      if (!voucherResponse.ok) throw new Error("Failed to load meal voucher records");
      const savedVoucherRecords: Array<{ tour_id: string; flight_group_id: string; meal: "breakfast" | "supper"; issued: boolean }> = await voucherResponse.json();
      const savedVoucherMap = new Map(savedVoucherRecords.map((record) => [`${record.tour_id}:${record.flight_group_id}:${record.meal}`, record.issued]));
      const nextMealVoucherRecords: MealVoucherRecord[] = [];
      for (const tour of tours) {
        getTourFlightGroups(tour).forEach((group, index) => {
          const arrivalDate = extractDateFromValue(group.arrival);
          const departureDate = extractDateFromValue(group.departure);
          if (!arrivalDate || !departureDate) return;

          const departureTime = extractTimeFromValue(group.departure);
          const eligibleDates = getMealVoucherDates(arrivalDate, departureDate, departureTime)
            .filter((date) => date >= rangeStartStr && date <= rangeEndStr);
          if (eligibleDates.length === 0) return;

          const flightGroupId = group.id || `flight-group-${index + 1}`;
          const recordKey = `${tour.id}:${flightGroupId}`;
          nextMealVoucherRecords.push({
            tourId: tour.id,
            flightGroupId,
            tourName: tour.name || "Unnamed tour",
            reservationNumber: tour.reservation_number || "",
            groupId: tour.group_id || "",
            flightGroupName: getTourFlightGroups(tour).length > 1 ? `Flight Group ${index + 1}` : "Main group",
            breakfastEligible: eligibleDates.length,
            supperEligible: eligibleDates.length,
            breakfastIssued: savedVoucherMap.get(`${recordKey}:breakfast`) || false,
            supperIssued: savedVoucherMap.get(`${recordKey}:supper`) || false,
          });
        });
      }

      // Group tours by date and count activities
      const dateMap = new Map<string, DailyActivityCount>();

      const isYes = (val: any) => val && String(val).toLowerCase().trim() === "yes";

      // Process all tours to count activities at their actual dates
      for (const tour of tours) {
        const arrivalData = extractDateFromValue(tour.arrival);

        if (!arrivalData) continue;

        // Count arrival on its actual date
        if (arrivalData >= rangeStartStr && arrivalData <= rangeEndStr) {
          if (!dateMap.has(arrivalData)) {
            dateMap.set(arrivalData, {
              date: arrivalData,
              count: 0,
              hiking: 0,
              fishing: 0,
              dog_sledging: 0,
              snowmobile_atv: 0,
              aurora_village: 0,
              aurora_village_activity: 0,
              city_tour: 0,
              snowshoe: 0,
              dnr: 0,
              nlt: 0,
              arrival: 0,
              departure: 0,
            });
          }
          dateMap.get(arrivalData)!.arrival += 1;
        }

        // Count departure on its actual date
        const departureData = extractDateFromValue(tour.departure);
        if (departureData && departureData >= rangeStartStr && departureData <= rangeEndStr) {
          if (!dateMap.has(departureData)) {
            dateMap.set(departureData, {
              date: departureData,
              count: 0,
              hiking: 0,
              fishing: 0,
              dog_sledging: 0,
              snowmobile_atv: 0,
              aurora_village: 0,
              aurora_village_activity: 0,
              city_tour: 0,
              snowshoe: 0,
              dnr: 0,
              nlt: 0,
              arrival: 0,
              departure: 0,
            });
          }
          dateMap.get(departureData)!.departure += 1;
        }

        // Fetch the schedule to calculate actual activity dates
        try {
          const scheduleResponse = await fetch(`/api/tours/${tour.id}/schedule`);
          if (scheduleResponse.ok) {
            const scheduleData = await scheduleResponse.json();
            const schedule = scheduleData.schedule || {};

            // Check if any scheduled activities exist
            for (const [dayIndexStr, dayData] of Object.entries(schedule)) {
              const dayIndex = parseInt(dayIndexStr);
              const allActivities = [
                ...(dayData.plannedActivities || []),
                ...(dayData.arrivalActivities || []),
                ...(dayData.hotelActivities || []),
              ];

              for (const activity of allActivities) {
                const activityName = activity.name;
                let activityKey: string | null = null;

                // Map activity name to activity key
                if (activityName === "Cameron Fall Hiking") activityKey = "hiking";
                else if (activityName === "Ice Fishing") activityKey = "fishing";
                else if (activityName === "Dog Sledging") activityKey = "dog_sledging";
                else if (activityName === "Snowmobile") activityKey = "snowmobile_atv";
                else if (activityName === "Ice Lake Tour") activityKey = "aurora_village";
                else if (activityName === "City Tour") activityKey = "city_tour";
                else if (activityName === "Aurora Viewing") activityKey = "nlt";
                else if (activityName === "Aurora Village") activityKey = "aurora_village_activity";

                if (activityKey) {
                  // Calculate the actual activity date
                  const [year, month, day] = arrivalData.split('-').map(Number);
                  const activityDate = new Date(year, month - 1, day + dayIndex - 1);
                  const activityDateStr = `${activityDate.getFullYear()}-${String(activityDate.getMonth() + 1).padStart(2, '0')}-${String(activityDate.getDate()).padStart(2, '0')}`;

                  // Only count if activity date is within range
                  if (activityDateStr >= rangeStartStr && activityDateStr <= rangeEndStr) {
                    if (!dateMap.has(activityDateStr)) {
                      dateMap.set(activityDateStr, {
                        date: activityDateStr,
                        count: 0,
                        hiking: 0,
                        fishing: 0,
                        dog_sledging: 0,
                        snowmobile_atv: 0,
                        aurora_village: 0,
                        aurora_village_activity: 0,
                        city_tour: 0,
                        snowshoe: 0,
                        dnr: 0,
                        nlt: 0,
                        arrival: 0,
                        departure: 0,
                      });
                    }
                    const dayActivityData = dateMap.get(activityDateStr)!;
                    if (activityKey === "hiking") dayActivityData.hiking += 1;
                    else if (activityKey === "fishing") dayActivityData.fishing += 1;
                    else if (activityKey === "dog_sledging") dayActivityData.dog_sledging += 1;
                    else if (activityKey === "snowmobile_atv") dayActivityData.snowmobile_atv += 1;
                    else if (activityKey === "aurora_village") dayActivityData.aurora_village += 1;
                    else if (activityKey === "city_tour") dayActivityData.city_tour += 1;
                    else if (activityKey === "nlt") dayActivityData.nlt += 1;
                    else if (activityKey === "aurora_village_activity") dayActivityData.aurora_village_activity += 1;
                  }
                }
              }
            }
          }
        } catch (err) {
          console.warn(`Failed to fetch schedule for tour ${tour.id}:`, err);
        }
      }

      // Generate all dates for the range
      const allDates: DailyActivityCount[] = [];
      let currentDateStr = rangeStartStr;

      while (currentDateStr <= rangeEndStr) {
        const dayData = dateMap.get(currentDateStr) || {
          date: currentDateStr,
          count: 0,
          hiking: 0,
          fishing: 0,
          dog_sledging: 0,
          snowmobile_atv: 0,
          aurora_village: 0,
          aurora_village_activity: 0,
          city_tour: 0,
          snowshoe: 0,
          dnr: 0,
          nlt: 0,
          arrival: 0,
          departure: 0,
        };

        // Calculate total as sum of all activities including arrival and departure
        dayData.count = dayData.hiking + dayData.fishing + dayData.dog_sledging + dayData.snowmobile_atv + dayData.aurora_village + dayData.aurora_village_activity + dayData.city_tour + dayData.snowshoe + dayData.dnr + dayData.nlt + dayData.arrival + dayData.departure;

        allDates.push(dayData);

        // Increment date by 1 day using Date object for calculation only
        const parts = currentDateStr.split('-');
        const dateObj = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]) + 1);
        currentDateStr = dateObj.getFullYear() + '-' + String(dateObj.getMonth() + 1).padStart(2, '0') + '-' + String(dateObj.getDate()).padStart(2, '0');
      }

      // Count tours by agent in the date range
      const agentMap = new Map<string, number>();

      // Initialize all predefined agents with 0
      PREDEFINED_AGENTS.forEach((agent) => {
        agentMap.set(agent.code, 0);
      });

      // Count tours for each agent - only count tours with arrivals in the date range
      let othersCount = 0;
      tours.forEach((tour) => {
        const arrivalDate = extractDateFromValue(tour.arrival);
        if (!arrivalDate || arrivalDate < rangeStartStr || arrivalDate > rangeEndStr) return;

        const agentCode = tour.agent?.trim();
        if (agentCode && agentMap.has(agentCode)) {
          agentMap.set(agentCode, (agentMap.get(agentCode) || 0) + 1);
        } else if (agentCode) {
          othersCount += 1;
        }
      });

      // Build agent list with all agents showing (even those with 0)
      const agentCounts: AgentCount[] = [];
      PREDEFINED_AGENTS.forEach((agent) => {
        const count = agentMap.get(agent.code) || 0;
        agentCounts.push({ agent: `${agent.code} | ${agent.name}`, total: count });
      });

      // Add Others at the end
      agentCounts.push({ agent: "Others", total: othersCount });

      setActivities(allDates);
      setAgents(agentCounts);
      setMealVoucherRecords(nextMealVoucherRecords);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "Failed to load activities";
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const previousMonth = () => {
    const newMonth = new Date(selectedMonth.getFullYear(), selectedMonth.getMonth() - 1);
    setSelectedMonth(newMonth);

    const year = newMonth.getFullYear();
    const month = newMonth.getMonth();
    const lastDay = new Date(year, month + 1, 0);
    const daysInMonth = lastDay.getDate();

    const fromStr = `${year}-${String(month + 1).padStart(2, '0')}-01`;
    const toStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;

    setDateFrom(fromStr);
    setDateTo(toStr);
    setIsCustomRange(false);
  };

  const nextMonth = () => {
    const newMonth = new Date(selectedMonth.getFullYear(), selectedMonth.getMonth() + 1);
    setSelectedMonth(newMonth);

    const year = newMonth.getFullYear();
    const month = newMonth.getMonth();
    const lastDay = new Date(year, month + 1, 0);
    const daysInMonth = lastDay.getDate();

    const fromStr = `${year}-${String(month + 1).padStart(2, '0')}-01`;
    const toStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;

    setDateFrom(fromStr);
    setDateTo(toStr);
    setIsCustomRange(false);
  };

  const resetToCurrentMonth = () => {
    setSelectedMonth(new Date(currentYear, currentMonth, 1));
    setDateFrom(defaultFromStr);
    setDateTo(defaultToStr);
    setIsCustomRange(false);
  };

  const handleApplyDateRange = () => {
    if (dateFrom && dateTo) {
      if (new Date(dateFrom) > new Date(dateTo)) {
        setError("'From' date must be before 'To' date");
        return;
      }
      setIsCustomRange(true);
      setError("");
    }
  };

  const handleExportExcel = async () => {
    if (activities.length === 0) {
      toast.error("There is no monthly plan data to export.");
      return;
    }

    const XLSX = await import("xlsx");
    const planHeaders = [
      "Date", "Total", "Cameron Fall Hiking", "Ice Fishing", "Dog Sledging", "Snowmobile", "Ice Lake Tour", "City Tour", "Aurora Viewing", "Aurora Village", "Arrival", "Departure",
    ];
    const planRows = activities.map((day) => [
      day.date,
      day.count,
      day.hiking,
      day.fishing,
      day.dog_sledging,
      day.snowmobile_atv,
      day.aurora_village,
      day.city_tour,
      day.nlt,
      day.aurora_village_activity,
      day.arrival,
      day.departure,
    ]);
    const planSheet = XLSX.utils.aoa_to_sheet([planHeaders, ...planRows]);
    planSheet["!autofilter"] = { ref: planSheet["!ref"] || "A1" };
    planSheet["!cols"] = planHeaders.map((header, index) => ({
      wch: index === 0 ? 16 : Math.min(Math.max(header.length + 2, 10), 28),
    }));

    const voucherSheet = XLSX.utils.aoa_to_sheet([
      ["Tour", "Reservation ID", "Group ID", "Flight Group", "Breakfast Vouchers", "Breakfast Given", "Supper Vouchers", "Supper Given"],
      ...mealVoucherRecords.map((record) => [
        record.tourName,
        record.reservationNumber,
        record.groupId,
        record.flightGroupName,
        record.breakfastEligible,
        record.breakfastIssued ? "Yes" : "No",
        record.supperEligible,
        record.supperIssued ? "Yes" : "No",
      ]),
      ["Total", "", "", "", mealVoucherRecords.reduce((sum, record) => sum + record.breakfastEligible, 0), `${mealVoucherRecords.filter((record) => record.breakfastIssued).length} tours`, mealVoucherRecords.reduce((sum, record) => sum + record.supperEligible, 0), `${mealVoucherRecords.filter((record) => record.supperIssued).length} tours`],
    ]);
    voucherSheet["!autofilter"] = { ref: voucherSheet["!ref"] || "A1" };
    voucherSheet["!cols"] = [{ wch: 28 }, { wch: 18 }, { wch: 16 }, { wch: 18 }, { wch: 20 }, { wch: 18 }, { wch: 18 }, { wch: 16 }];

    const agentHeaders = ["Agent", "Total Tours"];
    const agentSheet = XLSX.utils.aoa_to_sheet([
      agentHeaders,
      ...agents.map((agent) => [agent.agent, agent.total]),
    ]);
    agentSheet["!autofilter"] = { ref: agentSheet["!ref"] || "A1" };
    agentSheet["!cols"] = [{ wch: 32 }, { wch: 14 }];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, planSheet, "Monthly Plan");
    XLSX.utils.book_append_sheet(workbook, voucherSheet, "Meal Vouchers");
    XLSX.utils.book_append_sheet(workbook, agentSheet, "Agents Summary");
    XLSX.writeFile(workbook, `monthly-plan-${activities[0].date}-to-${activities[activities.length - 1].date}.xlsx`);
    toast.success("Monthly Plan Excel workbook downloaded.");
  };

  const handleSaveVoucherStatus = async (record: MealVoucherRecord, meal: "breakfast" | "supper") => {
    const issued = meal === "breakfast" ? !record.breakfastIssued : !record.supperIssued;
    const key = `${record.tourId}:${record.flightGroupId}:${meal}`;
    setSavingVoucherKey(key);
    try {
      const response = await fetch("/api/meal-vouchers", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tourId: record.tourId,
          flightGroupId: record.flightGroupId,
          periodStart: isCustomRange ? dateFrom : activities[0]?.date,
          periodEnd: isCustomRange ? dateTo : activities[activities.length - 1]?.date,
          meal,
          issued,
        }),
      });
      if (!response.ok) throw new Error("Could not update voucher status");
      setMealVoucherRecords((records) => records.map((item) => item.tourId === record.tourId && item.flightGroupId === record.flightGroupId
        ? { ...item, [meal === "breakfast" ? "breakfastIssued" : "supperIssued"]: issued }
        : item));
      toast.success(`${meal === "breakfast" ? "Breakfast" : "Supper"} voucher status updated.`);
    } catch {
      toast.error("Could not update meal voucher status.");
    } finally {
      setSavingVoucherKey("");
    }
  };

  const handlePrint = () => {
    const printWindow = window.open("", "", "height=900,width=900");
    const monthlyPlanDiv = document.querySelector("[data-print='monthly-plan']");
    const agentsSummaryDiv = document.querySelector("[data-print='agents-summary']");
    const mealVouchersDiv = document.querySelector("[data-print='meal-vouchers']");

    if (printWindow && monthlyPlanDiv && agentsSummaryDiv && mealVouchersDiv) {
      // Extract only the table from the agents summary (not the header with the h2)
      const agentsTable = agentsSummaryDiv.querySelector('table');
      const agentsTableHTML = agentsTable ? agentsTable.outerHTML : '';

      const htmlContent = `
        <html>
          <head>
            <title>Monthly Plan Report</title>
            <style>
              @page { size: landscape; margin: 10mm; }
              html { zoom: 67%; }
              body { font-family: 'Segoe UI', Arial, sans-serif; margin: 20px; background: white; }
              h1 { font-size: 24px; margin-bottom: 10px; color: #1e40af; text-align: center; font-weight: bold; }
              h2 { margin-top: 30px; margin-bottom: 15px; font-size: 16px; color: #1e40af; border-bottom: 3px solid #3b82f6; padding-bottom: 8px; }
              .date-range { color: #666; font-size: 13px; margin-bottom: 20px; text-align: center; font-style: italic; }
              table { width: 100%; border-collapse: collapse; margin-bottom: 30px; font-size: 10px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); }
              th { background: linear-gradient(135deg, #3b82f6 0%, #2563eb 100%); color: white; font-weight: bold; padding: 8px 6px; text-align: center; border: 1px solid #1e40af; }
              td { border: 1px solid #d1d5db; padding: 6px; }
              tr:nth-child(even) { background-color: #f0f9ff; }
              tr:nth-child(odd) { background-color: #ffffff; }
              tr:hover { background-color: #e0f2fe; }
              .voucher-action { display: none; }
              .text-center { text-align: center; }
              .total-row { background: linear-gradient(135deg, #10b981 0%, #059669 100%); color: white; font-weight: bold; }
              .total-row td { border: 2px solid #047857; }
              td:first-child { background-color: #dbeafe; font-weight: 500; }
              tr:nth-child(even) td:first-child { background-color: #bfdbfe; }
              @media print {
                body { margin: 0; padding: 10mm; }
                html { zoom: 67%; }
                th { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                .total-row { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                tr:nth-child(even) { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
              }
            </style>
          </head>
          <body>
            <h1>Monthly Plan Report</h1>
            <p class="date-range">Period: ${(() => {
              const [fromYear, fromMonth, fromDay] = dateFrom.split('-');
              const [toYear, toMonth, toDay] = dateTo.split('-');
              const fromDate = new Date(parseInt(fromYear), parseInt(fromMonth) - 1, parseInt(fromDay));
              const toDate = new Date(parseInt(toYear), parseInt(toMonth) - 1, parseInt(toDay));
              const fromStr = fromDate.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
              const toStr = toDate.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
              return `${fromStr} to ${toStr}`;
            })()}</p>

            <h2>Daily Activities</h2>
            ${monthlyPlanDiv.innerHTML}

            <div style="page-break-before: always;"></div>

            <h2>Meal Vouchers</h2>
            ${mealVouchersDiv.innerHTML}

            <div style="page-break-before: always;"></div>

            <h2>Agents Summary</h2>
            ${agentsTableHTML}
          </body>
        </html>
      `;

      printWindow.document.write(htmlContent);
      printWindow.document.close();
      printWindow.print();
    }
  };

  const monthName = selectedMonth.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
  });

  return (
    <div className="min-h-screen bg-gray-50 p-4 sm:p-8 pt-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex flex-col gap-6 mb-6">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div className="flex items-center gap-2">
              <Calendar className="w-8 h-8 text-blue-600" />
              <h1 className="text-3xl font-bold text-gray-900">Monthly Plan</h1>
            </div>

            {/* Month Navigation */}
            <div className="flex items-center gap-4">
              <button
                onClick={previousMonth}
                className="px-4 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
              >
                ← Previous
              </button>
              <span className="text-lg font-semibold text-gray-700 min-w-40 text-center">
                {monthName}
              </span>
              <button
                onClick={nextMonth}
                className="px-4 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
              >
                Next →
              </button>
            </div>
          </div>

          {/* Date Range Selection */}
          <div className="bg-white p-4 rounded-lg border border-gray-200 shadow-sm">
            <div className="flex flex-col sm:flex-row gap-4 items-end">
              <div className="flex flex-col">
                <label className="text-sm font-medium text-gray-700 mb-1">From Date</label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="flex flex-col">
                <label className="text-sm font-medium text-gray-700 mb-1">To Date</label>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <button
                onClick={handleApplyDateRange}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                Apply
              </button>
              <button
                onClick={resetToCurrentMonth}
                className="px-4 py-2 bg-gray-300 text-gray-700 rounded-lg hover:bg-gray-400 transition-colors"
              >
                Reset
              </button>
              <button
                onClick={handlePrint}
                className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors flex items-center gap-2"
              >
                <Printer className="w-4 h-4" />
                Print
              </button>
              <button
                onClick={handleExportExcel}
                disabled={loading || !!error || activities.length === 0}
                className="px-4 py-2 bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50 transition-colors flex items-center gap-2"
              >
                <FileSpreadsheet className="w-4 h-4" />
                Export Excel
              </button>
            </div>
          </div>
        </div>

        {/* Error Message */}
        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
            <p className="text-red-700">{error}</p>
          </div>
        )}

        {/* Loading State */}
        {loading && (
          <div className="flex justify-center items-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
          </div>
        )}

        {/* Table */}
        {!loading && !error && (
          <div className="bg-white rounded-lg border border-gray-200 shadow-sm" data-print="monthly-plan">
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-gray-100 border-b border-gray-300 sticky top-0 z-30">
                  <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700 sticky left-0 top-0 z-20 bg-gray-100 border-r border-gray-300">Date</th>
                  <th className="px-4 py-3 text-center text-sm font-semibold text-gray-700 bg-blue-50 border-r border-gray-300">Total</th>
                  <th className="px-4 py-3 text-center text-sm font-semibold text-gray-700 border-r border-gray-300">Cameron Fall Hiking</th>
                  <th className="px-4 py-3 text-center text-sm font-semibold text-gray-700 border-r border-gray-300">Ice Fishing</th>
                  <th className="px-4 py-3 text-center text-sm font-semibold text-gray-700 border-r border-gray-300">Dog Sledging</th>
                  <th className="px-4 py-3 text-center text-sm font-semibold text-gray-700 border-r border-gray-300">Snowmobile</th>
                  <th className="px-4 py-3 text-center text-sm font-semibold text-gray-700 border-r border-gray-300">Ice Lake Tour</th>
                  <th className="px-4 py-3 text-center text-sm font-semibold text-gray-700 border-r border-gray-300">City Tour</th>
                  <th className="px-4 py-3 text-center text-sm font-semibold text-gray-700 border-r border-gray-300">Aurora Viewing</th>
                  <th className="px-4 py-3 text-center text-sm font-semibold text-gray-700 border-r border-gray-300">Aurora Village</th>
                  <th className="px-4 py-3 text-center text-sm font-semibold text-gray-700 border-r border-gray-300">Arrival</th>
                  <th className="px-4 py-3 text-center text-sm font-semibold text-gray-700">Departure</th>
                </tr>
              </thead>
              <tbody>
                {activities.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="px-4 py-8 text-center text-gray-500">
                      No activities found for this month
                    </td>
                  </tr>
                ) : (
                  activities.map((day, idx) => (
                    <tr
                      key={day.date}
                      className={`border-b border-gray-300 hover:bg-blue-50 transition-colors ${
                        idx % 2 === 0 ? "bg-white" : "bg-gray-50"
                      }`}
                    >
                      <td className="px-4 py-3 text-sm font-medium text-gray-900 sticky left-0 z-10 bg-inherit border-r border-gray-300">
                        {(() => {
                          const [year, month, dayNum] = day.date.split('-').map(Number);
                          const dateObj = new Date(year, month - 1, dayNum);
                          return dateObj.toLocaleDateString("en-US", {
                            weekday: "short",
                            month: "short",
                            day: "numeric",
                          });
                        })()}
                      </td>
                      <td className="px-4 py-3 text-center text-sm font-bold text-blue-600 bg-blue-50 border-r border-gray-300">
                        {day.count}
                      </td>
                      <td className="px-4 py-3 text-center text-sm text-gray-700 border-r border-gray-300">
                        {day.hiking}
                      </td>
                      <td className="px-4 py-3 text-center text-sm text-gray-700 border-r border-gray-300">
                        {day.fishing}
                      </td>
                      <td className="px-4 py-3 text-center text-sm text-gray-700 border-r border-gray-300">
                        {day.dog_sledging}
                      </td>
                      <td className="px-4 py-3 text-center text-sm text-gray-700 border-r border-gray-300">
                        {day.snowmobile_atv}
                      </td>
                      <td className="px-4 py-3 text-center text-sm text-gray-700 border-r border-gray-300">
                        {day.aurora_village}
                      </td>
                      <td className="px-4 py-3 text-center text-sm text-gray-700 border-r border-gray-300">
                        {day.city_tour}
                      </td>
                      <td className="px-4 py-3 text-center text-sm text-gray-700 border-r border-gray-300">
                        {day.nlt}
                      </td>
                      <td className="px-4 py-3 text-center text-sm text-gray-700 border-r border-gray-300">
                        {day.aurora_village_activity}
                      </td>
                      <td className="px-4 py-3 text-center text-sm text-gray-700 border-r border-gray-300">
                        {day.arrival}
                      </td>
                      <td className="px-4 py-3 text-center text-sm text-gray-700">
                        {day.departure}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {!loading && !error && (
          <div className="mt-8 overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm" data-print="meal-vouchers">
            <div className="border-b border-gray-200 px-6 py-4">
              <h2 className="text-lg font-semibold text-gray-900">Meal Vouchers</h2>
              <p className="mt-1 text-sm text-gray-600">Totals for the selected period. Mark each meal when its vouchers are given to a tour.</p>
            </div>
            <div className="grid grid-cols-1 gap-3 border-b border-gray-200 p-4 sm:grid-cols-3">
              <div className="rounded-lg bg-blue-50 p-3 text-center"><p className="text-xs font-medium uppercase text-blue-700">Breakfast</p><p className="text-xl font-bold text-blue-900">{mealVoucherRecords.reduce((sum, record) => sum + record.breakfastEligible, 0)}</p></div>
              <div className="rounded-lg bg-amber-50 p-3 text-center"><p className="text-xs font-medium uppercase text-amber-700">Supper</p><p className="text-xl font-bold text-amber-900">{mealVoucherRecords.reduce((sum, record) => sum + record.supperEligible, 0)}</p></div>
              <div className="rounded-lg bg-gray-100 p-3 text-center"><p className="text-xs font-medium uppercase text-gray-600">Total</p><p className="text-xl font-bold text-gray-900">{mealVoucherRecords.reduce((sum, record) => sum + record.breakfastEligible + record.supperEligible, 0)}</p></div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-gray-100 border-b border-gray-300">
                    <th className="border-r border-gray-300 px-4 py-3 text-left text-sm font-semibold text-gray-700">Tour</th>
                    <th className="border-r border-gray-300 px-4 py-3 text-left text-sm font-semibold text-gray-700">Flight Group</th>
                    <th className="border-r border-gray-300 px-4 py-3 text-center text-sm font-semibold text-gray-700">Breakfast</th>
                    <th className="border-r border-gray-300 px-4 py-3 text-center text-sm font-semibold text-gray-700">Supper</th>
                  </tr>
                </thead>
                <tbody>
                  {mealVoucherRecords.length === 0 ? (
                    <tr><td colSpan={4} className="px-4 py-8 text-center text-sm text-gray-500">No eligible meal vouchers for this period.</td></tr>
                  ) : mealVoucherRecords.map((record, index) => (
                    <tr key={`${record.tourId}:${record.flightGroupId}`} className={index % 2 === 0 ? "bg-white" : "bg-gray-50"}>
                      <td className="border-r border-gray-300 px-4 py-3 text-sm font-medium text-gray-900">
                        {record.tourName}
                        <span className="mt-1 block text-xs font-normal text-gray-500">{record.reservationNumber}{record.groupId ? ` · Group ${record.groupId}` : ""}</span>
                      </td>
                      <td className="border-r border-gray-300 px-4 py-3 text-sm text-gray-700">{record.flightGroupName}</td>
                      {(["breakfast", "supper"] as const).map((meal) => {
                        const issued = meal === "breakfast" ? record.breakfastIssued : record.supperIssued;
                        const eligible = meal === "breakfast" ? record.breakfastEligible : record.supperEligible;
                        const savingKey = `${record.tourId}:${record.flightGroupId}:${meal}`;
                        return (
                          <td key={meal} className="border-r border-gray-300 px-4 py-3 text-center">
                            <span className="mr-2 text-sm font-medium text-gray-700">{eligible}</span>
                            <span className={`mr-2 text-xs font-semibold ${issued ? "text-green-700" : "text-gray-500"}`}>{issued ? "Given" : "Not given"}</span>
                            <button
                              type="button"
                              className="voucher-action inline-flex items-center gap-1 rounded-md border border-gray-300 bg-white px-2 py-1 text-xs font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-50"
                              disabled={savingVoucherKey === savingKey}
                              onClick={() => handleSaveVoucherStatus(record, meal)}
                            >
                              {issued && <Check className="h-3 w-3" />}
                              {issued ? "Undo" : "Mark given"}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Agents Summary Table */}
        {!loading && !error && (
          <div className="bg-white rounded-lg border border-gray-200 shadow-sm mt-8" data-print="agents-summary">
            <div className="px-6 py-4 border-b border-gray-200">
              <h2 className="text-lg font-semibold text-gray-900">Agents Summary</h2>
              <p className="text-sm text-gray-600 mt-1">
                {(() => {
                  // Parse dates without timezone conversion
                  const [fromYear, fromMonth, fromDay] = dateFrom.split('-');
                  const [toYear, toMonth, toDay] = dateTo.split('-');

                  const fromDate = new Date(parseInt(fromYear), parseInt(fromMonth) - 1, parseInt(fromDay));
                  const toDate = new Date(parseInt(toYear), parseInt(toMonth) - 1, parseInt(toDay));

                  const fromStr = fromDate.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
                  const toStr = toDate.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
                  return `From: ${fromStr} To: ${toStr}`;
                })()}
              </p>
            </div>
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-gray-100 border-b border-gray-300">
                  <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700 border-r border-gray-300">Agent</th>
                  <th className="px-4 py-3 text-center text-sm font-semibold text-gray-700">Total Tours</th>
                </tr>
              </thead>
              <tbody>
                {agents.map((item, idx) => (
                  <tr
                    key={item.agent}
                    className={`border-b border-gray-300 ${
                      idx % 2 === 0 ? "bg-white" : "bg-gray-50"
                    }`}
                  >
                    <td className="px-4 py-3 text-sm font-medium text-gray-900 border-r border-gray-300">
                      {item.agent}
                    </td>
                    <td className="px-4 py-3 text-center text-sm font-bold text-blue-600 bg-blue-50">
                      {item.total}
                    </td>
                  </tr>
                ))}
                {/* Total Row */}
                <tr className="border-b border-gray-300 bg-gray-100 font-bold">
                  <td className="px-4 py-3 text-sm font-semibold text-gray-900 border-r border-gray-300">
                    Total
                  </td>
                  <td className="px-4 py-3 text-center text-sm font-bold text-gray-900 bg-gray-200">
                    {agents.reduce((sum, item) => sum + item.total, 0)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
