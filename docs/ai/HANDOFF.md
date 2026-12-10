

## 2026-12-10 · Fondo ilustrado del hero (rama feat/hero-scene, sin publicar)

Pedido directo del propietario, fuera de docs/ai/PLAN.md: fondo con ilustraciones simples, animadas en 3D pero livianas.

Qué hace: cinco baldosas redondeadas (como el logo) con un ícono de oficio (llave inglesa, rayo, gota, llave, rodillo) que flotan y giran despacio, apiladas en capas con translateZ para dar grosor. Colores del design system (azul de marca y verde del check), en claro y oscuro. En móvil quedan cuatro, pequeñas y en las esquinas para no tapar el texto.

Costo: solo CSS 3D y íconos de lucide-react ya instalados; sin librerías nuevas (no Three.js), sin imágenes. Solo anima transform (compositor); se pausa con IntersectionObserver al salir de vista; con "reducir movimiento" queda quieto (regla global ya existente). Es decorativo: aria-hidden y sin eventos de puntero. Código en src/components/home/hero-scene.tsx y utilidades .hero-* en globals.css.

Validación local: Vitest, lint, tsc, build, detector de diseño sin hallazgos y capturas con Playwright (escritorio, móvil, oscuro); 10 animaciones activas y pausa comprobada al hacer scroll. No visto en un dispositivo real.

Pendiente: autorización para push/PR/merge y deploy (sin migración).
