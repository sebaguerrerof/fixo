import type { Metadata } from "next";

import { LegalPage } from "@/components/legal/legal-page";
import { LEGAL_DOCUMENTS } from "@/content/legal/documents";

export const metadata: Metadata = { title: LEGAL_DOCUMENTS["cookies"].title };
export default function CookiesPage() { return <LegalPage id="cookies" />; }
