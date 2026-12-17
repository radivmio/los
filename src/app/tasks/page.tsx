import type { Metadata } from "next";
import { TasksClient } from "@/components/TasksClient";
import { listTasks } from "@/lib/services/tasks-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Inbox",
};

export default async function TasksPage() {
  const tasks = await listTasks();
  return <TasksClient initialTasks={tasks} />;
}
