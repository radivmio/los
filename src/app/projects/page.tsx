import type { Metadata } from "next";
import { ProjectsClient } from "@/components/ProjectsClient";
import { dateKeyFromDate } from "@/lib/domain/calendar";
import { listProjects } from "@/lib/services/projects-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Projects",
};

export default async function ProjectsPage() {
  const projects = await listProjects();
  return (
    <ProjectsClient
      initialProjects={projects}
      todayKey={dateKeyFromDate(new Date())}
    />
  );
}
