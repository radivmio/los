import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PersonDetail } from "@/components/PersonDetail";
import { findPerson } from "@/lib/services/people-service";

export const dynamic = "force-dynamic";

interface PersonPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: PersonPageProps): Promise<Metadata> {
  const { id } = await params;
  const person = await findPerson(id);
  return { title: person ? person.name : "Person not found" };
}

export default async function PersonPage({ params }: PersonPageProps) {
  const { id } = await params;
  const person = await findPerson(id);
  if (!person) {
    notFound();
  }
  return <PersonDetail person={person} />;
}
