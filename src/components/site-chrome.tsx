"use client";

import { usePathname } from "next/navigation";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import type { SessionUser } from "@/lib/auth";
import type { NavCategory } from "@/lib/nav";
import type { HeaderCMS } from "@/app/actions/header-cms";

const HIDDEN_ROUTES = ["/admin"];

function useHidden() {
  const pathname = usePathname();
  return HIDDEN_ROUTES.some(r => pathname.startsWith(r));
}

export function SiteChrome({ session, categories, chrome }: {
  session: SessionUser | null;
  categories: NavCategory[];
  chrome: HeaderCMS;
}) {
  if (useHidden()) return null;
  return <Header session={session} categories={categories} chrome={chrome} />;
}

export function SiteFooter({ categories }: { categories: NavCategory[] }) {
  if (useHidden()) return null;
  return <Footer categories={categories} />;
}
