

## 2026-12-10 · El inicio ya no reabre el chat solo (rama fix/hero-no-auto-resume, sin publicar)

Pedido directo del propietario, fuera de docs/ai/PLAN.md: con una conversación en curso, al cargar la página debe verse siempre el inicio; el chat solo se abre al apretar el botón.

Cambio: se quitó la reapertura automática del hero. Si hay una conversación guardada en la pestaña (sessionStorage), el botón dice "Seguir la conversación" y al apretarlo vuelve el chat con sus mensajes; el enlace /#chat desde otra página sigue abriéndolo (ir a /#chat estando ya en / solo cambia el hash y no recarga). Esto corrige lo anotado en la entrada del hero con dos caminos ("el chat se reabre solo").

Validación local: Vitest, lint, tsc, build y prueba con Playwright (sin conversación, con conversación guardada y recarga, apretar el botón, volver, y /#chat).

Pendiente: autorización para push/PR/merge y deploy (sin migración).
