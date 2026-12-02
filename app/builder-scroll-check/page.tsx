"use client";
import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CatalogBuilder } from "@/components/catalog/catalog-builder";
export default function Preview() {
  const [client] = useState(() => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    const products = Array.from({length:36}, (_, index) => ({
      id: String(index), name: 'Sample finish ' + index, sku: 'SKU-' + index, images: [], tags: [], featured: true,
    }));
    queryClient.setQueryData(["bootstrap"], { vendor:{ business_name:"Sample showroom" }, products, categories:[], catalogs:[], sessions:[] });
    return queryClient;
  });
  return <div className="workspace-shell min-h-dvh md:pl-56"><div data-workspace-theme="light">
    <header className="sticky top-0 z-30 h-14 border-b border-hairline bg-surface-soft" />
    <QueryClientProvider client={client}><CatalogBuilder /></QueryClientProvider>
  </div></div>;
}
