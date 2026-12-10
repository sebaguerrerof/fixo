"use client";
import { ArrowRight, MessageCircle } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { HeroScene } from "@/components/home/hero-scene";
import { HomeAgentChat, readStored, STORAGE_KEY } from "@/components/home/home-agent-chat";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function hasStoredConversation(): boolean {
  try { return readStored(window.sessionStorage.getItem(STORAGE_KEY)) !== null; } catch { return false; }
}

/**
 * Home hero with two clear paths: talk to the assistant (the chat opens in place, ChatGPT/Claude-like) or apply as a technician.
 * A conversation already started in this tab turns the button into "Seguir la conversación"; only a /#chat link opens the chat on load.
 */
export function HomeHero({ brandName, suggestions }: { readonly brandName: string; readonly suggestions: readonly string[] }) {
  const [open, setOpen] = useState(false);
  const [resume, setResume] = useState(false);
  const [focusChat, setFocusChat] = useState(false);
  const chatButton = useRef<HTMLButtonElement>(null);
  const returned = useRef(false);

  useEffect(() => {
    // The page always loads on the hero. A conversation in progress only changes the button to "Seguir la conversación";
    // the chat opens when the visitor asks for it (or follows a /#chat link).
    setResume(hasStoredConversation());
    if (window.location.hash === "#chat") setOpen(true);
  }, []);

  useEffect(() => { if (!open && returned.current) chatButton.current?.focus(); }, [open]);

  function openChat() { setFocusChat(true); setOpen(true); }
  function closeChat() { returned.current = true; setResume(hasStoredConversation()); setFocusChat(false); setOpen(false); }

  if (open) return <HomeAgentChat brandName={brandName} focusOnMount={focusChat} onBack={closeChat} suggestions={suggestions} />;

  return (
    <section className="relative isolate overflow-hidden border-b border-border">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(55%_50%_at_50%_0%,hsl(var(--primary)/0.14),transparent),radial-gradient(45%_55%_at_90%_100%,hsl(var(--success)/0.10),transparent)]" />
      <HeroScene />
      <div className="container flex min-h-[min(40rem,calc(100dvh-5rem))] flex-col items-center justify-center py-10 text-center sm:py-24">
        <div className="animate-enter flex flex-col items-center">
          <h1 className="max-w-4xl text-balance text-4xl leading-[1.02] sm:text-6xl sm:leading-[0.98] lg:text-7xl">Un técnico de <span className="text-success">confianza</span> para cada arreglo del hogar.</h1>
          <p className="mt-5 max-w-xl text-pretty text-base leading-7 sm:mt-6 sm:text-lg sm:leading-8 text-muted-foreground">{brandName} publica solo perfiles revisados por su equipo. Mira la experiencia y la cobertura de cada uno, y acuerda el trabajo antes de empezar.</p>
          <div className="mt-8 flex w-full max-w-md flex-col gap-3 sm:mt-10 sm:max-w-none sm:flex-row sm:justify-center">
            <button className={cn(buttonVariants({ size: "lg" }), "sm:min-w-64")} onClick={openChat} ref={chatButton} type="button">
              <MessageCircle aria-hidden="true" className="size-5" />{resume ? "Seguir la conversación" : "Chatea con nosotros"}
            </button>
            <Link className={cn(buttonVariants({ size: "lg", variant: "outline" }), "sm:min-w-64")} href="/registro/tecnico">
              Quiero ser técnico<ArrowRight aria-hidden="true" className="size-5" />
            </Link>
          </div>
          <p className="mt-5 max-w-md text-sm leading-6 text-muted-foreground">Te responde nuestro asistente virtual, sin registrarte. Si eres técnico, revisamos tu postulación antes de publicar tu perfil.</p>
        </div>
      </div>
    </section>
  );
}
