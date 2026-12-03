import Link from "next/link";

import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { LEGAL_DOCUMENTS, type LegalDocumentId } from "@/content/legal/documents";

const longDate = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("es-CL", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Santiago" });

/** Los textos usan solo títulos "## ", listas "- " y párrafos. */
function Block({ text }: { text: string }) {
  if (text.startsWith("## ")) return <h2 className="pt-4 text-xl font-bold">{text.slice(3)}</h2>;
  if (text.startsWith("- ")) return <ul className="list-disc space-y-1 pl-5">{text.split("\n").map((item) => <li key={item}>{item.slice(2)}</li>)}</ul>;
  return <p>{text}</p>;
}

export function LegalPage({ id }: { id: LegalDocumentId }) {
  const document = LEGAL_DOCUMENTS[id];
  const blocks = document.body.split(/\n{2,}|\n(?=## )|(?<=^## .*)\n/m).map((block) => block.trim()).filter(Boolean);
  return (
    <>
      <SiteHeader />
      <main className="container max-w-3xl pb-14 pt-8 lg:pt-12">
        <h1 className="text-balance text-3xl font-bold">{document.title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">Versión {document.version} · vigente desde el {longDate(document.version)}</p>
        <div className="mt-6 space-y-4 leading-7">{blocks.map((block, index) => <Block key={index} text={block} />)}</div>
        <nav aria-label="Otros documentos legales" className="mt-10 border-t border-border pt-4">
          <ul className="flex flex-wrap gap-x-5">
            {Object.entries(LEGAL_DOCUMENTS).filter(([key]) => key !== id).map(([key, other]) => <li key={key}><Link className="inline-flex min-h-11 items-center text-sm text-primary underline" href={other.path}>{other.title}</Link></li>)}
          </ul>
        </nav>
      </main>
      <SiteFooter />
    </>
  );
}
