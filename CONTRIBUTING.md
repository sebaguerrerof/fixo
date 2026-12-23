# Cómo trabajamos en SoyFixo

Reglas para quien desarrolla en el proyecto. Léelas completas antes de tu primer PR.

## Flujo de trabajo
1. Toma una tarea de `docs/dev/BACKLOG.md` (una a la vez, la que esté marcada "Lista").
2. Crea una rama desde `main`: `feat/<tema>`, `fix/<tema>` o `docs/<tema>`.
3. Cambios pequeños y enfocados: un PR = una tarea. Commits claros (`feat:`, `fix:`, `docs:`, `test:`, `chore:`).
4. Abre un PR hacia `main` con la plantilla. La CI debe quedar en verde (`application`, `database`, `ui-audit`).
5. El propietario revisa y hace el merge. No hagas merge de tus propios PR ni push directo a `main`.

## Calidad mínima antes de pedir revisión
`npm run typecheck`, `npm run lint` y `npm test` en verde. Si tocas SQL, agrega o actualiza pruebas en `supabase/tests/` (se ejecutan en la CI con `supabase test db`).

## Reglas estrictas
- **Secretos:** nunca subas claves, tokens ni `.env`. Usa `.env.local` (ignorado por git). No pegues credenciales en issues, PR ni chats.
- **Datos reales:** no hay acceso a producción ni a datos de usuarios reales. Trabaja con Supabase local o el proyecto de desarrollo que se te entregue.
- **Pagos:** Flow/Mercado Pago sólo en Sandbox/pruebas. Está prohibido activar cobros reales o cambiar el modo de producción.
- **Textos legales** (`src/content/legal/`, `/privacidad`, términos, casillas de consentimiento): no se modifican sin aprobación escrita del propietario (los redacta un abogado). Las versiones antiguas no se editan: se crea una nueva.
- **Base de datos:** migraciones sólo aditivas y reversibles cuando sea posible, en `supabase/migrations/` con marca de tiempo. Nunca se aplican a remoto desde un PR.
- **Roles y permisos (RLS):** cliente, técnico y administrador tienen permisos distintos. No debilites políticas de acceso; ante la duda, pregunta.
- **Dependencias:** no agregues ni actualices dependencias sin avisar y justificarlo en el PR.
- **Design system:** usa los componentes y tokens existentes (`src/components/ui`, `src/design-system`). No estilos sueltos.
- **No prometer funciones que no existen** en textos de la interfaz (garantías, seguros, plazos, atención urgente).

## Convenciones técnicas
TypeScript estricto; validaciones en el servidor; montos en CLP enteros; sin lógica financiera en el navegador. Mira cómo está resuelto algo parecido antes de crear un patrón nuevo.

## Dudas y decisiones
Si una tarea exige una decisión de producto, legal o de arquitectura que no está escrita, deténte y pregunta al propietario con una propuesta concreta (opciones y recomendación).
