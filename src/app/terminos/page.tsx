import { permanentRedirect } from "next/navigation";

/** Dirección anterior: los enlaces ya publicados siguen funcionando. */
export default function OldTermsPage() { permanentRedirect("/terminos-y-condiciones"); }
