# SoyFixo — Marketplace de técnicos

Marketplace chileno que conecta clientes con técnicos independientes de servicios a domicilio (operado por Lunex SpA). Tres roles: cliente, técnico y administrador. Stack: Next.js, React, TypeScript estricto, Tailwind, Supabase y Vercel.

> **Estado:** en marcha blanca. Los pagos funcionan sólo en modo prueba (Flow Sandbox); **no hay cobros reales**. Los textos legales los define un abogado y no se modifican sin aprobación.

## Inicio rápido
Node 24 (`.node-version`) y Docker (Supabase local).
```powershell
npm ci
Copy-Item .env.example .env.local   # sólo valores de desarrollo
npm run dev
```
Sin configuración válida la app falla cerrada. Guía completa: [docs/dev/ONBOARDING.md](docs/dev/ONBOARDING.md).

## Comandos
`npm run dev` · `npm run typecheck` · `npm run lint` · `npm test` · `npm run build` · `npm run db:test` (pruebas SQL, requiere Docker).

## Documentación
- [CONTRIBUTING.md](CONTRIBUTING.md): flujo de trabajo y reglas.
- [docs/dev/ONBOARDING.md](docs/dev/ONBOARDING.md): arquitectura y puesta en marcha.
- [docs/dev/BACKLOG.md](docs/dev/BACKLOG.md): metas y tareas.
- [docs/product/FLUJO_CLIENTE.md](docs/product/FLUJO_CLIENTE.md): flujo del cliente.
- Pagos: [motor financiero](docs/product/PAGOS_V2_2_SPRINT_2_MOTOR_FINANCIERO.md) y [proveedores](docs/product/PAGOS_V2_2_SPRINT_3_PROVEEDORES.md).

## Arquitectura

```text
App Router / componentes
        ↓
Servicios de aplicación
        ↓
Contratos de repositorio y proveedores
        ↓
Adapters Supabase y proveedores externos
```

La interfaz no usa SDKs de infraestructura directamente. La autenticación, los repositorios y proveedores externos se mantienen detrás de servicios y contratos intercambiables.

## Comandos de calidad

```bash
npm run lint
npm run typecheck
npm run test
npm run build
npm run test:smoke
npm run secrets:check
npm audit
npm audit --omit=dev
```

El workflow [CI](.github/workflows/ci.yml) incluye checks de aplicación y pruebas pgTAP locales. No contiene despliegues. antes de cualquier push o integración Git–Vercel.

Consulta [supabase/README.md](supabase/README.md) para la configuración de producción y [marketplace_tecnicos_master.md](marketplace_tecnicos_master.md) para la especificación de producto.
