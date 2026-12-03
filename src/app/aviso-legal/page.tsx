import type { Metadata } from "next";

import { LegalPage } from "@/components/legal/legal-page";
import { LEGAL_DOCUMENTS } from "@/content/legal/documents";

export const metadata: Metadata = { title: LEGAL_DOCUMENTS["aviso-legal"].title };
export default function LegalNoticePage() { return <LegalPage id="aviso-legal" />; }
