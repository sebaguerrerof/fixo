

## 2026-12-10 · Nuevo hero de la home con dos caminos (rama feat/home-hero, sin publicar)

Pedido directo del propietario, fuera de docs/ai/PLAN.md: el chat a pantalla completa como portada no convenció; se vuelve a un hero con dos botones.

Qué hace: hero minimalista con el titular y el texto ya existentes ("Un técnico de confianza para cada arreglo del hogar"; "confianza" en el verde de la marca), y dos acciones: "Chatea con nosotros" (abre en el mismo lugar el chat tipo ChatGPT, con "Volver al inicio"; el foco va al campo de texto y vuelve al botón al cerrar) y "Quiero ser técnico" (/registro/tecnico). Una nota aclara que responde un asistente virtual, sin registrarse, y que las postulaciones de técnicos se revisan antes de publicar. Si ya hay una conversación en la pestaña, el botón dice "Seguir la conversación" y el chat se reabre solo; /#chat también lo abre. Si el agente está apagado (flag), se mantiene el hero anterior con buscador. Sin cifras ni testimonios inventados.

También: se quitó el doble borde de foco del campo del chat (la regla global :focus-visible sumaba un anillo al del contenedor).

Validación local: Vitest, lint, tsc, build, detector de diseño sin hallazgos y capturas de escritorio, móvil y modo oscuro con Playwright. No se corrió npm run ui:audit (auditoría completa del navegador).

Pendiente: autorización para push/PR/merge y deploy (esta vez no hay migración).
