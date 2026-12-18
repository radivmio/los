import type { Metadata } from "next";
import { HomeDashboard } from "@/components/HomeDashboard";
import { dateKeyFromDate, weekDaysForDate } from "@/lib/domain/calendar";
import { listSites } from "@/lib/services/sites-service";
import { listTasks } from "@/lib/services/tasks-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Home",
};

export default async function HomePage() {
  const [sites, tasks] = await Promise.all([listSites(), listTasks()]);
  const now = new Date();
  return (
    <HomeDashboard
      sites={sites}
      tasks={tasks}
      todayKey={dateKeyFromDate(now)}
      weekDays={weekDaysForDate(now)}
    />
  );
}
