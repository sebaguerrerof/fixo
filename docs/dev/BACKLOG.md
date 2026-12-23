# Backlog inicial del desarrollador (borrador para aprobación del propietario)

Cómo usarlo: una tarea a la vez, en orden. Cada tarea = una rama = un PR con la plantilla. Estado: **Lista** (se puede tomar), **Bloqueada** (depende de una decisión o de un tercero), **Después**.
El propietario confirma o reordena este listado en la reunión de arranque; las metas de 30/60/90 días son una propuesta.

## Meta 1 — Dominar el proyecto y mejorar la calidad (semanas 1–2)
- **T1 Entorno local funcionando** (Lista). Criterio: `npm run dev`, `npm test` y `npm run db:test` en verde en su máquina; documenta en un PR lo que faltaba en `docs/dev/ONBOARDING.md`.
- **T2 Primer arreglo pequeño** (Lista). Criterio: un bug o mejora menor elegida con el propietario, PR con pruebas y CI verde.
- **T3 Cobertura de pruebas en flujos clave** (Lista). Criterio: pruebas de componentes/servicios para cotizar, aceptar y pagar (Sandbox) sin cambiar comportamiento.

## Meta 2 — Textos y avisos honestos (semanas 2–4)
- **T4 Retirar promesas no cumplidas en la interfaz** (Lista). Ej.: imagen de compartir (`src/app/opengraph-image.tsx`) dice "urgencias resueltas" y la página de urgencias dice que no hay atención urgente. Criterio: ningún texto promete garantías, seguros, plazos o urgencias que no existen.
- **T5 Aviso de "modo prueba" consistente** (Lista). Criterio: en todo flujo de pago Sandbox se ve el aviso; pruebas que lo verifican.
- **T6 Autorización específica de foto pública** (Bloqueada: requiere texto aprobado por el abogado). Criterio: casilla opcional sin premarcar, versionada, con retiro; las fotos no se publican sin ella.

## Meta 3 — Pagos y rentabilidad (semanas 4–8)
- **T7 Panel de administración de rentabilidad y conciliación** (Lista tras revisar el PR de rentabilidad). Criterio: pantalla con cobrado, comisión, costo estimado/real, margen por trabajo y rubro, operaciones bloqueadas, diferencias de conciliación; Sandbox separado de producción.
- **T8 Panel del técnico: pagos recibidos y estados** (Lista tras T7). Criterio: muestra aprobado / acreditado / disponible sin prometer inmediatez.
- **T9 Evidencia de materiales (comprobantes)** (Bloqueada: política de comprobantes pendiente de decisión). Criterio: subida privada con permisos por rol y retención definida.
- **T10 Adaptador Mercado Pago Split 1:1 en modo prueba** (Bloqueada: documentación oficial y credenciales de prueba del propietario). Criterio: crear/consultar pagos, OAuth del técnico, webhooks idempotentes, sin cobros reales.

## Meta 4 — Operación y cumplimiento (semanas 8–12)
- **T11 Solicitudes de derechos de datos (acuse y resolución)** (Después). Criterio: registro de solicitudes con acuse de recibo y seguimiento.
- **T12 Mejoras de accesibilidad y auditoría de interfaz** (Después). Criterio: `npm run ui:audit` sin hallazgos nuevos y revisión WCAG básica de las pantallas principales.

## Fuera de alcance (no tocar sin autorización escrita)
Producción, migraciones remotas, claves reales, textos legales publicados, activación de cobros reales, cambios de porcentajes o tarifas.
