import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProjectDetail } from "@/components/ProjectDetail";
import { dateKeyFromDate, monthOfDate } from "@/lib/domain/calendar";
import { listPeople } from "@/lib/services/people-service";
import { findProject } from "@/lib/services/projects-service";

export const dynamic = "force-dynamic";

interface ProjectPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: ProjectPageProps): Promise<Metadata> {
  const { id } = await params;
  const project = await findProject(id);
  return { title: project ? project.name : "Project not found" };
}

export default async function ProjectPage({ params }: ProjectPageProps) {
  const { id } = await params;
  const [project, people] = await Promise.all([findProject(id), listPeople()]);
  if (!project) {
    notFound();
  }
  const now = new Date();
  return (
    <ProjectDetail
      project={project}
      people={people}
      todayKey={dateKeyFromDate(now)}
      initialMonth={monthOfDate(now)}
    />
  );
}
