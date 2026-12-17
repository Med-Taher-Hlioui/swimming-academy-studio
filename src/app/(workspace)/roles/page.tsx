import type { Metadata } from "next";
import { RolesDemo } from "@/features/demo/roles-demo";

export default function Roles() {
  return <RolesDemo />;
}

export const metadata: Metadata = { title: "Quatre espaces" };
