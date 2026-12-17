import type { Metadata } from "next";
import { CalendarClient } from "@/components/CalendarClient";
import { dateKeyFromDate, monthOfDate } from "@/lib/domain/calendar";
import { listTasks } from "@/lib/services/tasks-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Calendar",
};

export default async function CalendarPage() {
  const tasks = await listTasks();
  const now = new Date();
  return (
    <CalendarClient
      initialTasks={tasks}
      todayKey={dateKeyFromDate(now)}
      initialMonth={monthOfDate(now)}
    />
  );
}
