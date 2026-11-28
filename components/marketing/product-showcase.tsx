"use client";

import * as Tabs from "@radix-ui/react-tabs";
import Link from "next/link";
import { ArrowUpRight, LayoutDashboard, Smartphone } from "lucide-react";
import { demoSelectionPath } from "@/components/marketing/sample-selection";

const tabClass = "inline-flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold text-[#555365] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5947c7] data-[state=active]:bg-white data-[state=active]:text-[#33218f] data-[state=active]:shadow-sm sm:px-4";

export function ProductShowcase({ salesPreview }: { salesPreview: React.ReactNode }) {
  return (
    <Tabs.Root defaultValue="sales" className="min-w-0">
      <Tabs.List aria-label="Product demo views" className="mb-4 inline-flex flex-wrap gap-1 rounded-xl bg-[#ece9fa] p-1">
        <Tabs.Trigger value="sales" className={tabClass}>
          <LayoutDashboard size={16} aria-hidden="true" /> Sales workspace
        </Tabs.Trigger>
        <Tabs.Trigger value="customer" className={tabClass}>
          <Smartphone size={16} aria-hidden="true" /> Customer link
        </Tabs.Trigger>
      </Tabs.List>
      <Tabs.Content value="sales" className="rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#5947c7]">
        {salesPreview}
      </Tabs.Content>
      <Tabs.Content value="customer" className="rounded-2xl border border-[#e4e0f4] bg-white p-3 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#5947c7] sm:p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-1 text-sm">
          <p className="text-[#555365]">Try saving an option and comparing two finishes.</p>
          <Link href={demoSelectionPath} className="inline-flex items-center gap-1 font-semibold text-[#4331a2] hover:underline">
            Open full demo <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        </div>
        <iframe
          src={demoSelectionPath}
          title="Interactive customer selection demo"
          loading="lazy"
          allow="clipboard-write"
          className="block h-[32rem] w-full rounded-xl border border-[#e4e0f4] bg-white"
        />
      </Tabs.Content>
    </Tabs.Root>
  );
}
