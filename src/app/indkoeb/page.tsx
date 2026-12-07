import type { Metadata } from "next";
import { Indkoebsliste } from "@/components/indkoebsliste";

export const metadata: Metadata = { title: "Indkøb" };

export default function Side() {
  return <Indkoebsliste />;
}
