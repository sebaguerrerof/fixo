# Onboarding técnico — SoyFixo

SoyFixo (soyfixo.cl) es un marketplace chileno que conecta clientes con técnicos independientes de servicios a domicilio. Operador: Lunex SpA. Roles: **cliente**, **técnico** y **administrador** (con permisos distintos).

## Stack
Next.js (App Router) · React · TypeScript estricto · Tailwind + design system propio · Supabase (Postgres, Auth, RLS) · Vercel · Vitest · pgTAP (pruebas SQL). Pagos: Flow Sandbox (Mercado Pago en desarrollo).

## Puesta en marcha (local)
Requisitos: Node 24 (`.node-version`), Docker Desktop (para Supabase local), Git.
```powershell
npm ci
Copy-Item .env.example .env.local   # completa sólo con los valores de DESARROLLO que te entregue el propietario
npm run dev                         # http://127.0.0.1:3000
```
Base de datos local: `npx supabase@3.1.0 start` (aplica `supabase/migrations/`). Pruebas SQL: `npm run db:test`. Administrador local de prueba: `npm run local:create-admin`.
Sin configuración válida la app falla cerrada; `NEXT_PUBLIC_DEMO_MODE=true` sólo existe para desarrollo aislado.

## Comandos
`npm run dev` · `npm run typecheck` · `npm run lint` · `npm test` · `npm run build` · `npm run db:test` · `npm run ui:audit` (auditoría de interfaz, lenta).

## Mapa del código (`src/`)
- `app/` rutas (páginas, acciones de servidor, API): `cliente/`, `tecnico/`, `admin/`, páginas públicas y legales.
- `domain/` reglas y tipos puros (sin dependencias de infraestructura), p. ej. `domain/payments/`.
- `services/` casos de uso; `repositories/` acceso a datos (contratos + implementación Supabase/mock); `integrations/` proveedores externos (Supabase, Flow, correo).
- `components/` UI por dominio; `design-system/` tokens; `content/legal/` textos legales (NO editar sin aprobación).
- `supabase/migrations/` esquema y RPC; `supabase/tests/` pruebas pgTAP. La lógica sensible (pagos, estados, permisos) vive en la base de datos y se valida allí.

## Conceptos clave
- **Flujo**: solicitud → cotizaciones → adjudicación → agenda → ejecución → cierre/reseña. Detalle: `docs/product/FLUJO_CLIENTE.md`.
- **Postulación de técnicos**: estados `draft/submitted/needs_information/approved/rejected/suspended`; los documentos pasan por inspección antivirus antes de revisarse.
- **Pagos**: cliente paga Q + comisión; el técnico recibe Q. Órdenes congeladas con su regla de comisión (versionada), cuotas, libro mayor append-only, conciliación. Todo en Sandbox. Ver `docs/product/PAGOS_V2_2_SPRINT_2_MOTOR_FINANCIERO.md` y `PAGOS_V2_2_SPRINT_3_PROVEEDORES.md`.
- **Seguridad**: RLS, RPC `security definer` con `search_path` fijo, validación en servidor, nada de lógica de dinero en el navegador.

## CI
`.github/workflows/ci.yml`: `application` (secrets, lint, typecheck, test, build, smoke, audit), `database` (Supabase local + pgTAP) y `ui-audit`. Todo PR debe pasarlos.

## Qué NO tienes ni necesitas
Acceso a producción, a claves reales, a datos de clientes, a la cuenta de Flow/Mercado Pago real ni a documentos legales internos. Si algo parece faltar para trabajar, pídelo al propietario por el canal acordado.
