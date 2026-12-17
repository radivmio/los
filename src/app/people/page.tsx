import type { Metadata } from "next";
import { PeopleClient } from "@/components/PeopleClient";
import { listPeople } from "@/lib/services/people-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "People",
};

export default async function PeoplePage() {
  const people = await listPeople();
  return <PeopleClient initialPeople={people} />;
}
