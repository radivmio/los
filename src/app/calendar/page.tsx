import type { Metadata } from "next";
import { CalendarClient } from "@/components/CalendarClient";
import { dateKeyFromDate, monthOfDate } from "@/lib/domain/calendar";
import { listProjects } from "@/lib/services/projects-service";
import { listTasks } from "@/lib/services/tasks-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Calendar",
};

export default async function CalendarPage() {
  const [tasks, projects] = await Promise.all([listTasks(), listProjects()]);
  const now = new Date();
  return (
    <CalendarClient
      initialTasks={tasks}
      projects={projects}
      todayKey={dateKeyFromDate(now)}
      initialMonth={monthOfDate(now)}
    />
  );
}
