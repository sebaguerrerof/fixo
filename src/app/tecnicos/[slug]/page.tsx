import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { buttonVariants } from "@/components/ui/button";
import { CredentialCard } from "@/components/technicians/credential-card";
import { brand } from "@/design-system/brand";
import { declaredTrades } from "@/domain/entities/technician";
import { formatClp } from "@/lib/utils";
import { TechnicianDirectoryService } from "@/services/technicians/technician-directory-service";
import { hiringStatusText } from "@/components/shared/hiring-status";
import { loadMarketplaceSettings } from "@/services/marketplace/marketplace-settings";
import { loadTechnicianReviews } from "@/services/reviews/review-service";
import { TechnicianReviews } from "@/components/technicians/technician-reviews";

type TechnicianPageParams = Promise<{ readonly slug: string }>;

export async function generateMetadata({ params }: { readonly params: TechnicianPageParams }): Promise<Metadata> {
  const technician = await new TechnicianDirectoryService().getPublicProfile((await params).slug);
  return { title: technician && ["active", "verified"].includes(technician.status) ? technician.displayName : "Técnico no encontrado" };
}

export default async function TechnicianProfilePage({ params }: { readonly params: TechnicianPageParams }) {
  const { slug } = await params;
  const [technician, settings, reviews] = await Promise.all([new TechnicianDirectoryService().getPublicProfile(slug), loadMarketplaceSettings(), loadTechnicianReviews(slug)]);
  if (!technician || !["active", "verified"].includes(technician.status)) notFound();
  return (
    <>
      <SiteHeader />
      <main className="container space-y-8 pb-14 pt-8 lg:pt-12">
        <Link className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline" href="/tecnicos">Volver al directorio</Link>
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-14">
          <div><CredentialCard animateStamp technician={technician} variant="page" /></div>
          <div className="space-y-8">
            {technician.bio.trim() ? (
              <section>
                <h2 className="text-2xl">Sobre su trabajo</h2>
                <p className="mt-3 max-w-prose leading-7 text-muted-foreground">{technician.bio}</p>
              </section>
            ) : null}
            <section>
              <h2 className="text-2xl">Rubros declarados</h2>
              <ul className="mt-3 flex flex-wrap gap-2">{declaredTrades(technician).map((specialty) => <li className="rounded-sm border border-foreground/40 px-2.5 py-1 text-sm font-medium" key={specialty}>{specialty}</li>)}</ul>
            </section>
            <section>
              <h2 className="text-2xl">Cobertura declarada</h2>
              <p className="mt-3">{technician.coverageAreas.join(" · ") || technician.city}</p>
            </section>
            <section className="border-t border-border pt-6">
              <h2 className="text-2xl">Información del servicio</h2>
              <p className="mt-3">Valor referencial: <strong className="tabular">{technician.startingPriceClp > 0 ? formatClp(technician.startingPriceClp) : "A convenir"}</strong></p>
              <p className="mt-2 max-w-prose text-sm leading-6 text-muted-foreground">El valor fue declarado por el técnico. {hiringStatusText(settings.paymentsSandboxOpen, "short")}</p>
              <Link className={`${buttonVariants({ size: "lg" })} mt-4`} href={`/solicitar?tecnico=${technician.slug}`}>Pedir cotización a este técnico</Link>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">Solo este técnico verá tu solicitud durante 24 horas. Si no puede, podrás abrirla a otros.</p>
            </section>
          </div>
        </div>
        <TechnicianReviews rating={technician.metrics.rating} reviewCount={technician.metrics.reviewCount} reviews={reviews} />
      </main>
      <SiteFooter />
    </>
  );
}
