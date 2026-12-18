import type { Metadata } from "next";
import { TasksClient } from "@/components/TasksClient";
import { listPeople } from "@/lib/services/people-service";
import { listProjects } from "@/lib/services/projects-service";
import { listTasks } from "@/lib/services/tasks-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Inbox",
};

export default async function TasksPage() {
  const [tasks, projects, people] = await Promise.all([
    listTasks(),
    listProjects(),
    listPeople(),
  ]);
  return <TasksClient initialTasks={tasks} projects={projects} people={people} />;
}
