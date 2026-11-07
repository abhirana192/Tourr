import { RequestHandler } from "express";
import {
  deleteAssignment as deleteAssignmentFromSqlite,
  getAssignments as getAssignmentsFromSqlite,
  saveAssignment as saveAssignmentInSqlite,
} from "../db";

export const getAssignments: RequestHandler = async (req, res) => {
  try {
    const assignments = await getAssignmentsFromSqlite();

    res.json(assignments);
  } catch (error) {
    console.error("Error fetching assignments:", error);
    res.status(500).json({ error: "Failed to fetch assignments" });
  }
};

export const saveAssignment: RequestHandler = async (req, res) => {
  try {
    const {
      assignmentType,
      assignmentKey,
      activityDate,
      van,
      employees,
      vehicles,
    } = req.body;

    if (!assignmentType || !assignmentKey || !activityDate) {
      res.status(400).json({
        error: "Missing required fields: assignmentType, assignmentKey, activityDate",
      });
      return;
    }

    if (vehicles !== undefined && (!Array.isArray(vehicles) || vehicles.some((vehicle) =>
      typeof vehicle?.van !== "string" || !Array.isArray(vehicle.employees) ||
      vehicle.employees.some((employee: unknown) => typeof employee !== "string")
    ))) {
      res.status(400).json({ error: "Invalid vehicle assignments" });
      return;
    }

    const assignment = await saveAssignmentInSqlite(
      assignmentType,
      assignmentKey,
      activityDate,
      van || "",
      employees || "",
      vehicles === undefined ? undefined : JSON.stringify(vehicles),
    );

    res.json(assignment);
  } catch (error) {
    console.error("Error saving assignment:", error);
    res.status(500).json({ error: "Failed to save assignment" });
  }
};

export const deleteAssignment: RequestHandler = async (req, res) => {
  try {
    const { id } = req.params;

    if (!id) {
      res.status(400).json({ error: "Missing assignment ID" });
      return;
    }

    const success = await deleteAssignmentFromSqlite(id);

    if (!success) {
      res.status(404).json({ error: "Assignment not found" });
      return;
    }

    res.json({ success: true });
  } catch (error) {
    console.error("Error deleting assignment:", error);
    res.status(500).json({ error: "Failed to delete assignment" });
  }
};
