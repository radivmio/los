import type { Metadata } from "next";
import { HomeDashboard } from "@/components/HomeDashboard";
import { dateKeyFromDate, weekDaysForDate } from "@/lib/domain/calendar";
import { listProjects } from "@/lib/services/projects-service";
import { listSites } from "@/lib/services/sites-service";
import { listTasks } from "@/lib/services/tasks-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Home",
};

export default async function HomePage() {
  const [sites, tasks, projects] = await Promise.all([
    listSites(),
    listTasks(),
    listProjects(),
  ]);
  const now = new Date();
  return (
    <HomeDashboard
      sites={sites}
      tasks={tasks}
      projects={projects}
      todayKey={dateKeyFromDate(now)}
      weekDays={weekDaysForDate(now)}
    />
  );
}
