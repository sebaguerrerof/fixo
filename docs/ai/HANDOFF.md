

## 2026-12-10 · Las baldosas del hero responden al cursor (rama feat/hero-pointer, sin publicar)

Pedido directo del propietario, fuera de docs/ai/PLAN.md: que las baldosas del fondo del hero también se animen con el cursor.

Qué hace: con el mouse sobre el hero, cada baldosa se desplaza en sentido contrario al cursor (efecto de profundidad, cada una con su propia distancia: 10 a 30 px) y se inclina hacia él; al salir vuelven al centro con una transición suave (450 ms). Se suma a la flotación y el giro lentos que ya tenían.

Costo y seguridad: un solo listener (pointermove/pointerleave) en la sección del hero, una escritura de variables CSS (--px, --py) por cuadro de animación, sin librerías. Solo se activa con mouse real ((hover: hover) and (pointer: fine), pointerType mouse); en táctil no hace nada; con "reducir movimiento" no se registra el listener. Sigue siendo decorativo y pausado fuera de vista. Función pura pointerToUnit con prueba (acotada a -1..1).

Validación local: Vitest, lint, tsc, build, detector de diseño sin hallazgos y prueba con Playwright (mouse en esquinas, salida del cursor, táctil y reduced motion). No probado con un mouse real en un equipo de usuario.

Pendiente: autorización para push/PR/merge y deploy (sin migración).
