import { notFound } from "next/navigation";
import { ComponentFixture } from "./fixture";

export const dynamic = "force-dynamic";

export default function ComponentTestPage() {
  if (process.env.NODE_ENV !== "development" || process.env.VIZORA_COMPONENT_TEST !== "1") notFound();
  return <ComponentFixture />;
}
