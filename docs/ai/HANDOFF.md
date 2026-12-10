# HANDOFF — Sprint 06 (Infraestructura, servicios y preparación para producción)

Última actualización: 2026-11-13. Implementador: Claude Code. Plan: `docs/ai/PLAN.md` (copia en `docs/production/SPRINT_06_IMPLEMENTATION_PLAN.md`).

**Nota sobre este archivo.** Al empezar el Sprint 06, `docs/ai/HANDOFF.md` estaba vacío en el árbol de trabajo (cambio externo: 561 líneas eliminadas respecto a `HEAD`). El plan (§2) indica no restaurar ni sobrescribir cambios ajenos, y no había contenido que sobrescribir; este archivo se reinició con el Sprint 06. El HANDOFF completo del Sprint 05 sigue íntegro en Git: `git show HEAD:docs/ai/HANDOFF.md` (y en `docs/production/SPRINT_05_REPORT.md` y `SPRINT_05_CODEX_REVIEW_PACKAGE.md`). No se hizo `commit`: `PLAN.md` y este archivo figuran modificados por cambios externos y el plan no autoriza push/merge.

## 1. Estado

**Sprint 06 iniciado; Etapa 1 parcial (sólo lo comprobable sin autorización externa).** Nada remoto fue consultado, creado ni modificado. Sin contratación, DNS, correo externo, migraciones, despliegue ni cambios de producción. Pagos reales siguen apagados (sin cambios).

### Por qué no se avanza más (el plan lo exige)
El plan §1 dice que su aprobación **autoriza documentarlo, no implementar recursos remotos**: crear/modificar servicios, DNS/nameservers/Auth/SMTP, correo externo, push/merge, migraciones remotas, workers y despliegues requieren autorización específica. Las etapas 2 a 6 están casi enteramente en ese terreno; la Etapa 1 necesita además "inventario de sólo lectura autorizado" y decisiones del propietario (titulares, presupuesto, RPO/RTO). No hay contradicción entre el plan y el código real que impida seguir; hay **autorizaciones y datos pendientes**.

## 2. Cambios realizados (sólo documentación, sin código)

| Archivo | Contenido |
| --- | --- |
| `docs/production/SPRINT_06_IMPLEMENTATION_PLAN.md` | Copia literal de `docs/ai/PLAN.md` (entregable del plan §6). |
| `docs/production/INFRASTRUCTURE_INVENTORY.md` | Inventario parcial fechado: lo verificado hoy (repositorio local, API pública de GitHub) separado de antecedentes del Sprint 05 y de lo PENDIENTE/NOT TESTED; desviaciones, presupuesto sin importes y decisiones pendientes. |
| `docs/production/ENVIRONMENT_MATRIX.md` | Matriz de variables por destino (producción, validación, preview/fork, CI, workers), sólo nombres; pruebas de aislamiento exigidas (NOT TESTED). |
| `docs/production/LAUNCH_RUNBOOK.md` | Borrador de liberación/reversión: precondiciones con estado actual, mecanismo manual (CLI o enlace Git con producción manual), procedimiento, criterios y pasos de rollback, ensayo previo. Todo NOT TESTED. |
| `docs/production/BACKUP_RESTORE_RUNBOOK.md` | Borrador de respaldo/restauración por 5 capas (datos, Auth, Storage, configuración, claves), restore aislado con cron/envíos apagados, RPO/RTO propuestos (por aprobar). NOT TESTED. |
| `docs/production/MONITORING_RUNBOOK.md` | Borrador de qué vigilar, umbrales propuestos, consulta manual de salud de Flow, monitor externo, pruebas de alertas y guía de respuesta. NOT TESTED. |
| `docs/ai/HANDOFF.md` | Este archivo. |

No se creó `vercel.json`, no se añadieron dependencias, no se tocaron migraciones ni código.

## 2b. Inventario de sólo lectura ejecutado (2026-11-13, tras "autorizo")
Alcance autorizado por el propietario (interpretado como el inventario de sólo lectura que se pidió): Vercel, Supabase de producción y DNS público. Sin escrituras, sin recursos creados. Resultado completo en `docs/production/INFRASTRUCTURE_INVENTORY.md`. Hallazgos principales:
- **Vercel: plan Hobby** (no admisible para lanzamiento comercial según el plan); proyecto sin enlace Git (despliegues por CLI, sin SHA); variables sólo en Production; sin `FIXO_TRUSTED_IP_HEADER` ni `FIXO_INVITATIONS_ENABLED`; despliegue vigente identificado para rollback.
- **Supabase: sin ningún respaldo** (`backups: []`, PITR apagado; plan probablemente Free, sin confirmar). 14/14 migraciones sincronizadas; cron activo; 3 buckets privados, 0 objetos; región `ca-central-1`.
- **DNS:** ya delegado a Cloudflare; apex→www con 308 correcto; TLS válido hasta 2027-02-06; **sin MX, SPF, DKIM ni DMARC**; sin DS (DNSSEC off). CAA no comprobado.
- **GitHub:** CI sigue bloqueado por facturación.
- No consultado: panel Cloudflare, registrador, Zoho, plan/facturación de proveedores, Auth (SMTP/redirects/MFA), salud actual del worker de Flow.
Los runbooks de respaldo y la matriz de entornos se actualizaron con estos hallazgos.

## 2c. CI de GitHub: primera ejecución verde (2026-11-13)
Tras levantarse el bloqueo de facturación, `gh run rerun 43458718551` (intento 3, SHA `cc2d56e`) terminó en **success**: `application` (secrets:check, lint, typecheck, test, build, test:smoke, `npm audit` prod y completo) y `database` (`supabase start`, `db reset`, `test db`, `test-payments-postgres.mjs`, integración de pagos local aislada). Es la primera ejecución real del workflow y confirma de forma independiente la evidencia local del Sprint 05 para ese SHA. No cubre commits posteriores (`c7762af`, `b5b2ce9`, `dc93050`, etc. son sólo de documentación o ya estaban incluidos en `cc2d56e`; cualquier SHA candidato de liberación necesita su run). Resuelve la desviación D4; criterio de aceptación 2 del Sprint 06: CI real verde del candidato, **cumplido para `cc2d56e`**, y sigue pendiente la validación aislada y la protección de rama.

## 2d. Respaldo manual de producción (2026-11-13, autorizado: "si hazlo")
Sólo lectura sobre producción (`db dump`); sin cambios remotos. 76 tablas y 1 708 filas, verificadas contra conteos exactos en vivo (coinciden, salvo 1 fila esperable del cron en `payment_worker_ticks`); esquema con 43 tablas, 15 políticas, 130 funciones y 21 triggers. Cifrado AES-256 con descifrado verificado; **texto plano borrado**; archivo y clave en carpetas locales distintas **fuera del repositorio** (`C:/Users/sebag/fixo-backups/` y `C:/Users/sebag/fixo-backup-keys/`). Evidencia sanitizada en `docs/production/sprint-06-evidence/prod-backup-2026-11-13.json`; detalle y límites en `BACKUP_RESTORE_RUNBOOK.md` §9. **Límites:** mismo equipo (no es copia externa), clave no separada de verdad, **restore no ensayado**, sin Vault ni configuración de Auth, puntual (no programado). Efecto lateral local: arranqué Docker Desktop (estaba apagado) para `pg_dump`; sigue abierto. Mi primer intento con rutas `/c/...` creó archivos vacíos que luego se sobrescribieron.

## 2e. Ensayo de restauración local (2026-11-13, autorizado: "Sí, ensaya la restauración en local")
Destino: contenedor Docker efímero y aislado (loopback, `supabase/postgres:17.11.0.018`), eliminado al terminar junto con el texto plano descifrado; el stack local que ya existía (`supabase_*_fixo`) no se tocó; producción sólo en lectura. **PASS local con hallazgos** (detalle en `BACKUP_RESTORE_RUNBOOK.md` §10 y `sprint-06-evidence/restore-rehearsal-2026-11-13.json`):
- Conteos: 76/76 tablas, 1 708/1 708 filas; digests idénticos en 13 tablas clave; estructura idéntica (43 tablas, 15 políticas, 130 funciones, 21 triggers, RLS).
- **Hallazgo crítico:** la restauración ingenua dejó **79/130 funciones y 11/43 tablas más permisivas que producción** (p. ej. `anon` ejecutaba `payment_prepare`); causa: `pg_dump` + `pg_default_acl` del destino. Remedio probado (reconciliación con instantánea de privilegios de producción → 130/130 y 43/43 idénticas). El respaldo del 2026-11-13 **no incluye** esa instantánea: debe añadirse al procedimiento.
- Auth/Storage exigen que GoTrue/storage-api hayan migrado el esquema antes de cargar datos (apliqué sus migraciones en el destino).
- La copia no tenía jobs de cron ni conexiones salientes.
- **Errores míos durante el ensayo:** mi primer chequeo dio "0 errores" con 0 filas cargadas (filtro sólo de la palabra ERROR y conversión de rutas de Git Bash); lo detecté al comparar conteos y lo rehice; mis primeros conteos de Auth/Storage fallaron por esquemas sin migrar.
- **NOT TESTED:** inicio de sesión con usuario restaurado, la app contra la copia, restauración en proyecto hospedado, Vault/configuración de Auth, RPO/RTO (la sesión tomó ~4 min con 18 MB, no es un RTO). Criterio 6 del plan: **sigue sin cumplirse**.

## 2f. Instantánea de privilegios incorporada al procedimiento de respaldo (2026-11-13, autorizado: "Añade la instantánea de privilegios...")
- **Herramientas nuevas** (sin dependencias, sin cambios de esquema ni de producción): `scripts/backup/privilege-snapshot.mjs` (solo lectura, `--read-only`), `scripts/backup/privilege-reconcile.mjs` (genera SQL; no se conecta a nada; falla con `RAISE` si queda cualquier diferencia), `scripts/backup/privileges-lib.mjs` (+ `.d.mts`) y `src/integrations/backup/privileges.test.ts` (5 tests). Procedimiento en `BACKUP_RESTORE_RUNBOOK.md` §3 (paso 4), §4 (verificación obligatoria) y §11.
- **Instantánea real tomada** de producción (175 objetos), **cifrada con la clave del respaldo** y con descifrado verificado: `fixo-prod-privileges-2026-11-13.json.enc`; texto plano borrado. Evidencia sin datos en `sprint-06-evidence/prod-backup-2026-11-13.json`.
- **Validación en una restauración efímera nueva** (contenedor eliminado): verificación falla antes (90 objetos distintos = el hallazgo), reconciliación pasa, verificación posterior pasa, una manipulación (EXECUTE a `anon`, TRUNCATE a `authenticated`) y un objeto ausente se detectan, y la reconciliación repara la manipulación.
- **Errores míos corregidos durante la construcción:** identidades truncadas a 63 bytes por una columna `name` en un `UNION`, y dependencia del `search_path`; los detectó la propia verificación. Un parche mío de Python falló sin aplicar nada y lo rehice con ediciones directas.
- Verificado: `tsc` y `eslint .` limpios; vitest completo 389 PASS / 8 omitidos (incluye los 5 tests nuevos). NOT TESTED: secuencias, privilegios por columna, ejecución en un proyecto Supabase hospedado.
- Nada subido: sin commit ni push (el plan no los autoriza); archivos nuevos sin versionar.

## 3. Comprobaciones hechas hoy (VERIFICADO)
- Repositorio local: scripts de `package.json`, `.node-version` (24.22.2), 14 migraciones, `ops/inspection-worker.service`, `scripts/*worker*.mjs`, `.env.example`, ausencia de `vercel.json` y de `ops/notification-worker.service`.
- GitHub (API pública, sólo lectura): repositorio **público**, rama por defecto `codex/sprint-04-job-management`; el run de CI `43458718551` (SHA `cc2d56e`) falló sin arrancar por el bloqueo de facturación en los intentos 1 y 2 y **pasó en verde en el intento 3** (ver §2c).

## 4. Pruebas
No aplican: no hubo cambios de código. No se ejecutaron `lint`/`typecheck`/`test` en esta pasada (sin cambios que validar). La evidencia de pruebas del Sprint 05 no se reutiliza como evidencia nueva (plan Etapa 1).

## 5. Riesgos y pendientes (para el propietario / Codex)

**Autorizaciones que necesito, por separado y con alcance explícito** (cada una desbloquea trabajo concreto):
1. ~~Inventario de sólo lectura~~ **hecho** para Vercel, Supabase y DNS público; falta Cloudflare (panel), registrador y Zoho (sin acceso desde aquí: lo aporta el propietario).
2. Crear el proyecto Supabase y el proyecto Vercel de **validación** y su presupuesto (Etapa 2).
3. ~~Bloqueo de facturación de GitHub~~ **resuelto**; CI verde para `cc2d56e`. Pendiente: proteger la rama y decidir la rama de liberación.
4. Cualquier cambio de DNS/NS/DS/MX, Auth/SMTP, correo externo, workers y despliegue: autorización específica y ventana, ya preparado su paquete (Etapa 4 y 5).

**Datos que sólo el propietario puede dar** (plan §3, puntos 1–5): titulares/administradores/planes/regiones/recuperación de cada servicio y si existe un servidor Linux; casillas y remitente transaccional; presupuesto, volumen y canal de alertas; RPO/RTO y destino de respaldo; procedimiento de liberación Vercel/GitHub.

**Riesgos abiertos visibles**: repositorio público con identificadores de producción en manifiestos (decisión de visibilidad y escaneo del historial pendiente, Etapa 6); rama por defecto remota = rama de trabajo; plan de Vercel (¿Hobby?) y de Supabase sin inventariar; no hay monitor externo, host de workers ni adaptador de correo real; `FIXO_TRUSTED_IP_HEADER` sin definir; clave de tokens Flow única (rotación sin drenar rompe tokens pendientes).

**Heredados del Sprint 05 (limitaciones, no resueltas aquí):** orden externa Sandbox `11657296` pendiente (aceptada); escenarios Sandbox sin evidencia real (anulado, duplicado, respuesta de creación perdida, mismatch, consulta fallida, orden callback/retorno); notificaciones sólo `capture`; inspector sin hosting permanente; restauración integral y staging sin acreditar.

## 6. Siguiente paso recomendado
Con las autorizaciones 1 y 3 (y los datos de §5), completar el inventario de lectura y el presupuesto (cierra Etapa 1). Los tres runbooks (LAUNCH, BACKUP_RESTORE, MONITORING) quedaron redactados como borradores NOT TESTED. **No** se hizo el diseño del adaptador CPaaS (depende de verificar contrato, región y capacidad de la cuenta, que requieren acceso a Zoho). Discrepancia detectada: `CI_VERCEL_RELEASE_PLAN.md` menciona la CLI Supabase 3.0.0 y `ci.yml` usa 3.1.0 (no se cambió nada; anotada en el LAUNCH_RUNBOOK).

## Corrección de la revisión de Codex (1 ALTO, 2 MEDIOS) — instantánea de privilegios — 2026-11-13
Sólo herramientas y documentación de respaldo; sin cambios de esquema ni de producción (sólo lecturas `--read-only` para volver a tomar la instantánea).
1. **ALTO, objetos extra y snapshot incompleta.** La verificación compara ahora **en ambas direcciones**: falla si el destino tiene en `public`/`private` un objeto que el origen no tenía (excepciones sólo explícitas, `--allow-extra`), si falta alguno, o si difiere un privilegio. La instantánea (versión 2) lleva tipo, proyecto, fecha, esquemas, roles, **conteos y digest**; `parseSnapshot` rechaza versión distinta, falta de un esquema, conteos o digest incorrectos: una fila sola o un recorte no generan SQL. Los objetos de extensiones se excluyen a propósito en ambos lados. Pruebas con PostgreSQL real: función extra ejecutable por `anon` (ambos modos; el reconcile fallido no cambia nada), tabla/secuencia extra, excepción explícita y parcial, instantáneas recortadas/editadas/antiguas.
2. **MEDIO, WITH GRANT OPTION.** Se registra (`rol:PRIV:GRANT`, con `bool_or` entre otorgantes), se compara, se concede con `with grant option` y se revoca si sobra. Pruebas PostgreSQL con diferencia **únicamente** en esa opción, en las dos direcciones, y mutación que lo confirma.
3. **MEDIO, metadatos como SQL.** `project` (ref de 20 caracteres), `takenAt` (ISO), `kind` y `version` se validan estrictamente y además se fuerzan a una línea antes del comentario; ni en modo normal ni en `--verify-only` puede aparecer una sentencia antes de `BEGIN`. Pruebas con saltos de línea en ambos campos (unitarias y PostgreSQL).
4. **Adicional mío (no estaba en la revisión):** la reconciliación ejecutaba `format('revoke ... %s', r.o)` con el texto de la instantánea: una instantánea manipulada podía inyectar SQL por el nombre del objeto. Ahora el DDL usa identificadores resueltos del catálogo del destino por OID; prueba PostgreSQL con un nombre `…; create table pwned…` (no se crea nada).
- **Reemplazo del archivo cifrado:** la instantánea v1 ya no la acepta la herramienta; se volvió a tomar de producción (v2, 175 objetos, digest `67968b49…`), se cifró con la misma clave (descifrado verificado) y reemplazó a la v1; texto plano borrado.
- **Validación real:** en una restauración efímera con el esquema real: verificación falla antes (90 objetos distintos), reconcilia OK, verificación OK (175), una función extra y una diferencia sólo en la delegación se detectan. Pruebas de mutación: sin la comprobación de extras y sin la opción de delegación los tests fallan.
- **Resultados:** `tsc` y `eslint .` limpios; vitest 393 PASS / 8 omitidos; `scripts/test-privilege-reconcile.mjs` 9/9 PASS (PostgreSQL 17.11 embebido); `actionlint` OK tras añadir el paso al job `database` de `ci.yml`.
- **Errores míos durante la corrección:** la herramienta de escritura convirtió `\u2028` en un carácter real y rompió una expresión regular (detectado por `node --check`); dos parches de Python abortaron sin aplicar nada y se rehicieron con ediciones directas.
- **NOT TESTED:** el nuevo paso en GitHub Actions (sin push); privilegios por columna; roles distintos de los cuatro; ejecución en un proyecto Supabase hospedado. Sin commit ni push.

## Ramas, PR y protección en GitHub (2026-11-13, autorizado paso a paso)
Autorizaciones del propietario: elegir **`main` protegida + PR**; "Sí, ejecútalo por pasos" (subir `main`, cambiar la rama por defecto, crear el PR, configurar la protección); y, tras un bloqueo de permisos al intentar mergear sin autorización explícita, "Si autorizo" para el **merge**. Verificación previa de lectura: en GitHub sólo existía la rama de trabajo (por defecto, sin protección, sin PR); `main` y las demás ramas de sprint sólo en el equipo local y contenidas íntegras en la rama de trabajo (historia lineal).
1. `git push origin main` (rama nueva en `58ba08a`, sin force).
2. **PR #1** `codex/sprint-04-job-management` → `main` (https://github.com/sebaguerrerof/fixo/pull/1); CI: `application` y `database` verdes en `push` y en `pull_request`.
3. Rama por defecto = `main`.
4. **Protección de `main`:** checks `application` y `database` (al día), PR obligatorio con 0 aprobaciones (un solo propietario no puede aprobarse a sí mismo), sin force-push ni borrado, `enforce_admins` activado, conversaciones resueltas.
5. **Merge del PR #1** con commit de merge (`155ca18`; 38 commits conservados); la rama de trabajo no se borró. Mergear no publica nada (Vercel no está enlazado a Git; despliegues por CLI).
- **Un intento mío fue bloqueado** por el sistema de permisos: mergear antes de tener autorización explícita; no se rodeó. Se esperó la respuesta del propietario.
- **Pendiente (decisión del propietario):** visibilidad. Eligió volver a privado, pero la protección de ramas en repositorios privados requiere plan de pago de GitHub y el bloqueo de facturación apareció con el repositorio privado. **No se cambió.** El repositorio sigue público.
- **Pendiente:** el CI sobre `main` (run `43480877665` al escribir esto, en curso); a partir de ahora todo cambio a `main` entra por PR, incluidos estos documentos (se commitean en la rama de trabajo y requieren un PR nuevo, que necesita autorización para mergear).
- Local: `main` actualizada por fast-forward (`git fetch origin main:main`); no se cambió de rama ni se tocaron `PLAN.md`, `AGENTS.md`, `CLAUDE.md`.

## Visibilidad del repositorio y revisión del historial (2026-11-13)
- **Decisión del propietario: dejar el repositorio PÚBLICO por ahora** (había elegido volver a privado, pero la protección de ramas en repositorios privados exige plan de pago de GitHub y el bloqueo de facturación apareció con el repositorio privado). No se cambió nada en GitHub.
- **Revisión del historial (solo lectura, 47 commits de `main`):** ningún JWT, clave `sb_secret`, token de Supabase/GitHub/Vercel, clave privada, URL de base de datos con contraseña ni clave de Flow; ningún `.env` real versionado (solo `.env.example`). `docs/production/sprint-01-evidence/secrets.json` es la salida del escáner (`checked: 311, findings: []`). Las 2 coincidencias de `SUPABASE_SERVICE_ROLE_KEY=` son un marcador de posición de 21 caracteres (no JWT, no `sb_secret`), hoy comentado y vacío.
- **Hallazgos menores:** (1) una dirección de correo de un tercero usada por error en un diagnóstico del Sprint 05 aparecía en la nota del manifiesto y como dato de un test: este PR la redacta y cambia el dato de prueba por `stranger@example.com`; **sigue visible en el historial anterior** (limpiarlo exigiría reescribir historia, que no se hace sin orden expresa del propietario y que además rompería los SHA ya referenciados en los PR); (2) los manifiestos contienen identificadores de operación (ref del proyecto Supabase, UUID de cuentas sintéticas inertes, número de orden de Flow Sandbox), que no dan acceso por sí solos; (3) el correo de autor de git del propietario figura en los commits, lo normal en un repositorio público.
- Verificado antes de este cambio: la dirección del propietario usada como pagador de Sandbox no aparece en ningún archivo ni commit.

## Sprint 06 Etapa 2 - proyectos de validacion (2026-11-13, autorizado por el propietario)
- **Vercel: CREADO** `fixo-validation` (`prj_WlTIrZNp7nVCANvDPM46tiusnQ46`, equipo `sebastian-guerreros-projects`, plan Hobby, sin costo). Sin enlace a Git, proteccion SSO `all_except_custom_domains` (igual que produccion), framework Next.js y Node 24.x alineados con `fixo-marketplace`. No se enlazo el directorio local (`.vercel` sigue apuntando a produccion), no se desplego nada, sin variables de entorno ni dominio.
- **Supabase: NO CREADO (bloqueado).** Organizacion `fixo` en plan Free; `--size` no se admite en Free (sin costo). La creacion fallo con `free_project_limit`: la cuenta administradora ya tiene 2 proyectos gratuitos activos (limite). No se pauso ni borro ningun otro proyecto. Para continuar el propietario debe elegir: (a) subir la organizacion `fixo` a Pro (costo mensual por cotizar, y daria backups); (b) pausar/borrar proyectos ajenos a Fixo; (c) otra cuenta.
- Se genero una contrasena de base para el futuro proyecto en `C:/Users/sebag/fixo-backup-keys/validation-db-password.txt` (local, fuera del repo); no se uso porque no se creo el proyecto.
- Pendiente de Etapa 2: proyecto Supabase, migraciones canonicas, fixtures sinteticos, matriz de variables, pruebas de aislamiento positivas y negativas. Sin cambios de codigo ni push.

## Rediseno UX/UI y marca SoyFixo - primera entrega (2026-11-13, rama `design/soyfixo-redesign`, sin commit ni push)
Decisiones del propietario: mismo color, tema oscuro incluido, logo SVG simple, textos de pago con SoyFixo, mejoras necesarias, correr en paralelo con el Sprint 06, reescribir textos donde mejore. Preplan: `docs/design/UI_REDESIGN_PREPLAN.md`.
- **Fundaciones:** tokens claro/oscuro en `src/app/globals.css` (colores semanticos incl. soft/border por estado, inverse, sombras, movimiento) y `tailwind.config.ts` (solo nombres semanticos). Fuente Geist autohospedada (`geist@1.9.2`, unica dependencia nueva) via `next/font`. Tema oscuro con script previo al primer render (`src/design-system/theme.ts`) y `ThemeToggle`.
- **Marca:** `src/design-system/brand.ts` (unica fuente de "SoyFixo"), `Logo`/`LogoMark` SVG con tokens, `src/app/icon.svg`, `manifest.ts`, metadatos y `viewport.themeColor`. Textos visibles de ~27 archivos cambiados a SoyFixo (incl. "Comision SoyFixo (F)" y asunto de la orden Flow). **No** se renombraron cookies, salts, prefijo `fixo-sbx-`, correos demo, paquete, rutas ni DB.
- **Primitivas:** Button (loading, targets 44px), Badge/Alert con tonos semanticos, Skeleton (shimmer) + SkeletonText/Card + LoadingRegion, Input/Textarea/Select/Label/Field, Spinner, Reveal (scroll), EmptyState con icono. Header, bottom-nav movil (safe-area), nuevo `SiteFooter`, home rediseñada con copy nuevo, `loading.tsx` raiz.
- **Control:** regla ESLint `no-restricted-syntax` bloquea clases de paleta literales y hex en `src/**/*.tsx`; ~37 usos existentes migrados a tokens. Test `src/design-system/brand.test.ts` bloquea "Fixo" suelto en texto visible.
- **Verificado:** `eslint .` y `tsc` limpios; vitest 395 PASS / 8 omitidos; `npm run build` OK (env CI) y `test:smoke` PASS; capturas con Playwright a 390 y 1280 px en claro y oscuro sin desborde horizontal ni errores de consola (home y login).
- **Incidente mio:** intente cerrar el servidor de desarrollo con `taskkill` sobre todos los `node.exe`; el sistema de permisos lo bloqueo con razon (afectaria otros procesos). Lo cerre solo por PID del puerto 3100.
- **NO HECHO (siguientes fases):** restyling del resto de paginas (login, como-funciona, tecnicos, solicitar, urgencia, paneles cliente/tecnico/admin) y migracion de `<input>` sueltos a `Field`; pagina de catalogo `/design`; skeletons de paginas publicas; imagen Open Graph; Radix/axe/Lighthouse y pruebas visuales; reescritura de copy en paginas restantes; revisar contraste AA en todas las pantallas oscuras. Los `.enc`, Supabase y Vercel de validacion (Etapa 2 Sprint 06) siguen como antes.

## Correccion de la revision de Codex (2 MEDIOS, 3 BAJOS) - rediseno SoyFixo - 2026-11-14 (rama `design/soyfixo-redesign`, sin commit ni push)
1. **MEDIO, home invisible si falla la hidratacion.** `Reveal` ya no depende de una clase `.js` puesta por el script inicial (eliminada de `theme.ts` y del CSS). El servidor entrega el bloque visible (`data-armed="false"`); solo tras montar, si hay `IntersectionObserver`, no hay `prefers-reduced-motion` y el bloque esta bajo el pliegue, se arma (oculta) y se revela al intersectar. Si ya esta en pantalla no se oculta (sin parpadeo). Verificado en navegador: con JavaScript desactivado 0 de 18 bloques transparentes; con JS 18 armados bajo el pliegue y 0 ocultos tras hacer scroll.
2. **MEDIO, titulo ilegible en oscuro.** `como-funciona` usaba `text-background` sobre `bg-inverse`; ahora `text-inverse-foreground` (contraste medido en navegador 15,39:1, antes 1,13:1). Nueva prueba: ninguna superficie `bg-inverse` puede usar `text-background/foreground/muted-foreground` (mutacion confirmada: reintroducir el fallo la rompe).
3. **BAJO, marca duplicada.** El nombre se escribe solo en `src/design-system/brand.ts` (y la palabra partida del logo); los otros 27 archivos lo importan (`brand.name`). El test ahora detecta cualquier "SoyFixo" fuera de esos dos modulos, ademas del "Fixo" suelto. **Regresion propia detectada y corregida:** `next.config.ts` carga `src/integrations/supabase/config.ts` sin resolver el alias `@/`, y mi import con alias rompia el arranque; ahora usa ruta relativa (el build previo habia pasado antes de centralizar).
4. **BAJO, area tactil.** Nueva utilidad `.touch-area` (pseudo-elemento de al menos 44 x 44 px centrado) aplicada a Button (todas las variantes), Logo, enlaces del footer, "Ver todos" y enlaces de las tarjetas de tecnico. Medido en la home movil: ningun control visible bajo 44 px.
5. **BAJO, pruebas.** Dependencia de desarrollo nueva `jsdom@31.0.1`; Vitest ahora incluye `*.test.tsx` con JSX automatico. Pruebas nuevas: `reveal.test.tsx` (HTML de servidor visible, sin IntersectionObserver, movimiento reducido, ya en pantalla, armado/reveal/disconnect), `theme-toggle.test.tsx` (persistencia, almacenamiento bloqueado, script inicial con preferencia/sistema/almacenamiento bloqueado), `button.test.tsx` (handler, `loading` bloquea clics y marca `aria-busy`, area tactil) y `tokens.test.ts`. Mutacion de Reveal (ocultar en servidor) rompe 3 pruebas.
- **Hallazgo adicional por la prueba de contraste (AA 4.5:1 en ambos temas, 20 pares):** fallaban `success-foreground`/`success` (4,46), `info-foreground`/`info` (4,04), texto de marca sobre `inverse` (3,63) y `destructive-foreground` en oscuro (4,27/4,50). Ajustados: `--success` 152 60% 30%, `--info` 201 85% 35%, nuevo token `--inverse-accent` (clase `text-inverse-accent`, usada en paneles oscuros), `--destructive` oscuro 60% con texto oscuro. El turquesa de marca no cambia.
- **Resultados:** `eslint .` y `tsc` limpios; vitest 454 PASS / 8 omitidos; `npm run build` OK (env CI) y `test:smoke` PASS; verificacion en Chromium (390 px, claro/oscuro).
- **No hecho:** regresion visual por capturas de referencia en CI (no hay baseline ni Playwright en el workflow; se sustituyo por la prueba de contraste de tokens y la comprobacion en navegador de esta sesion, que no es automatica). Se cerro el servidor de desarrollo solo por PID del puerto 3100.

## Segunda correccion de la revision de Codex (2 MEDIOS, 1 BAJO) - rediseno SoyFixo - 2026-11-14 (rama `design/soyfixo-redesign`, sin commit ni push)
1. **MEDIO, areas tactiles del footer solapadas.** Los enlaces del footer tienen ahora una caja real `flex min-h-11 items-center` sin `touch-area` ni `space-y`; ya no hay pseudoelementos que se pisen. Nuevo auditor de navegador `scripts/ui/audit-ui.mjs` (`npm run ui:audit -- <url>`): comprueba area >= 44 px en movil (24 px en escritorio, WCAG 2.5.8), **solapes entre areas de controles** y que un clic en el centro y justo dentro de los bordes llega al control correcto (`elementFromPoint`). Mutacion confirmada: con el footer anterior reporta "areas tactiles solapadas (12px)" entre "Buscar tecnicos" y "Como funciona", y otros pares.
2. **MEDIO, contraste en `AuthCard`.** "Volver a ingresar" vuelve a `text-primary` (estaba sobre `bg-background`; mi reemplazo masivo de colores lo dejo en `text-inverse-accent`) y ahora tiene caja de 44 px. El mismo auditor mide el contraste real de cada texto contra su fondo efectivo en claro/oscuro y movil/escritorio: con el error reintroducido reporta 1,80:1; corregido, pasa.
3. **BAJO, tema con almacenamiento bloqueado.** El script inicial lee `localStorage` y `matchMedia` en `try/catch` separados: si el almacenamiento falla, sigue con la preferencia del sistema. Pruebas: almacenamiento bloqueado + sistema oscuro -> oscuro; + sistema claro -> claro; `matchMedia` no disponible no descarta una preferencia guardada.
- **Hallazgos adicionales del auditor, corregidos:** iniciales del `Avatar` 4,49:1 (ahora `bg-secondary text-secondary-foreground`); `eyebrow` 4,30:1 y `timeline-number` 4,47:1 (texto `secondary-foreground`, misma tonalidad mas oscura; el turquesa de marca no cambia); insignia del login `text-primary` sobre panel oscuro (ahora `text-inverse-accent`, error de mi reemplazo masivo).
- **Estado del auditor:** pasa (`AUDITORIA OK`) en `/`, `/como-funciona`, `/terminos`, `/privacidad` en claro y oscuro, movil y escritorio. **Paginas aun sin migrar** (`/tecnicos`, `/login`, `/registro`, `/recuperar-contrasena`) se reportan como PEND y no hacen fallar la auditoria salvo `--all`: ahi hay inputs de 20 px, enlaces de 18-20 px, checkbox de 16 px y botones de 38 px (trabajo de la fase de paginas). Falsos positivos excluidos a proposito: overlay de desarrollo de Next y texto con degradado (`text-gradient`).
- **Resultados:** `eslint .` y `tsc` limpios; vitest 455 PASS / 8 omitidos; `npm run build` OK (env CI) y `test:smoke` PASS.
- **No hecho:** el auditor no corre en CI (necesita un servidor y Chromium); es manual. Servidor de desarrollo cerrado por PID.

## Tercera correccion de la revision de Codex (2 MEDIOS) - auditor de UI - 2026-11-14 (rama `design/soyfixo-redesign`, sin commit ni push)
Solo herramientas de verificacion (`scripts/ui/`); sin cambios de codigo de la aplicacion.
1. **MEDIO, el auditor aceptaba 404.** Ahora cada ruta declara un contrato (`audit-lib.mjs`, `auditRoute`): estado HTTP exacto (200 por defecto), **URL final igual a la pedida** (una redireccion solo pasa si la ruta declara `finalPath`) y un **elemento identificador visible** (`selector` + texto). Una ruta sin identificador declarado falla. Reproduccion de Codex: el CLI contra un servidor que devuelve 404 en todo ahora termina con `AUDITORIA CON 36 HALLAZGOS` y codigo 1 (antes: 32 OK, codigo 0).
2. **MEDIO, el hit testing omitia controles bajo el pliegue y los bordes.** `hitTestAudit` lleva **cada control al centro del viewport** (`scrollIntoView`) antes de probar, y sondea con `elementFromPoint` el **centro y los cuatro bordes** de su area interactiva (rectangulo mas el `::before` ampliado, recortado al viewport). Un clic que llega a otro elemento se informa con el borde afectado.
- **Autopruebas negativas** (`scripts/ui/test-audit-ui.mjs`, `npm run ui:audit:selftest`, servidor local de fixtures, 9/9 PASS): pagina sana; control compacto con area ampliada libre; 404; redireccion inesperada; redireccion declarada; 200 vacio; ruta sin identificador; **control cubierto bajo el pliegue**; **cobertura solo del borde superior del area ampliada**. Mutaciones confirmadas: quitar el scroll rompe la prueba de pagina sana; sondear solo el centro rompe la del borde.
- **Auditoria real:** `AUDITORIA OK`, codigo 0 (20 combinaciones OK; 12 PEND de paginas aun sin migrar, no cuentan salvo `--all`). `/recuperar-contrasena` pasa y cuenta como migrada.
- **Resultados:** `eslint .`, `tsc` y vitest (455 PASS / 8 omitidos) limpios. Servidores de prueba cerrados por PID.
- **No hecho:** ni el auditor ni sus autopruebas corren en CI (requieren Chromium y, el primero, un servidor); son manuales.

## Cuarta correccion de la revision de Codex (1 MEDIO) - auditor de UI: paginas invisibles - 2026-11-14 (rama `design/soyfixo-redesign`, sin commit ni push)
Solo `scripts/ui/`; sin cambios de codigo de la aplicacion.
- **Visibilidad efectiva.** Nuevo ayudante en pagina (`installVisibilityHelper`): opacidad efectiva = producto de la opacidad de todos los ancestros; 0 si el elemento o un ancestro es `display:none`, o el elemento esta `visibility:hidden/collapse` o no tiene caja. El **identificador de pagina** debe ser efectivamente visible (con una ventana de 3 s porque las animaciones de entrada parten transparentes). Los **textos** y **controles** auditados usan la misma regla, y la **opacidad acumulada de los ancestros se mezcla con el color del texto** al medir el contraste.
- **Sin resultados satisfactorios vacios.** Un OK exige al menos 1 texto visible auditado y al menos `minControls` controles visibles (1 por defecto; la ruta puede declarar `minControls: 0`). Si no, informa "0 textos visibles auditados: resultado no valido" o "0 controles visibles auditados".
- **Autopruebas (15/15 PASS)**, nuevas: encabezado con `visibility:hidden`; pagina completa con `opacity:0`; identificador dentro de ancestro `display:none`; texto desvanecido por la opacidad de un ancestro (contraste); pagina sin controles falla por defecto y pasa solo con `minControls: 0`. Mutaciones confirmadas: volver a "visible = tiene caja" rompe 2 pruebas, ignorar la opacidad de ancestros rompe 1, quitar la guarda de contenido rompe 1.
- **Auditoria real:** `AUDITORIA OK`, codigo 0 (20 OK, 12 PEND de paginas sin migrar). `eslint`, `tsc` y vitest (455 PASS / 8 omitidos) limpios. Servidor de desarrollo cerrado por PID.
- **No hecho:** sigue manual (Chromium); no corre en CI.

## Quinta correccion de la revision de Codex (3 MEDIOS) - auditor de UI: eventos, opacidad de grupo, degradados - 2026-11-14 (rama `design/soyfixo-redesign`, sin commit ni push)
Herramientas en `scripts/ui/` y un ajuste de token que la auditoria mas estricta hizo aflorar.
1. **Control que no recibe eventos.** El clic debe llegar al control o a un **descendiente**; un ancestro ya no cuenta. Unica excepcion explicita: el `<label>` asociado (`hit.control === element`). Un punto fuera de pantalla es fallo, no omision. Caso negativo: boton con `pointer-events:none` dentro de un contenedor (falla); caso positivo: `<label>` que cubre su checkbox (pasa).
2. **Opacidad de grupo.** El contraste compone **texto y fondo juntos**: cadena `html -> elemento`, cada nodo pinta su fondo y su subarbol se mezcla con **su** opacidad sobre lo que hay debajo (blanco sobre tarjeta negra con `opacity:.5` sobre blanco = 3,98:1, antes 5,28:1 aceptado). Pruebas: la tarjeta semitransparente falla y la misma opaca pasa.
3. **Degradados.** Se mide el contraste en **cada parada de color** (peor caso) y el fondo base; un fondo con imagen o con un degradado que no se sabe interpretar (`oklch`, `lab`, `color-mix`, `var()`, `url()`) se informa como **"contraste NO VERIFICADO"** y cuenta como fallo, nunca se omite. Pruebas: texto negro sobre `linear-gradient(black, black)` = 1:1; blanco sobre degradado negro-blanco falla en el tramo claro; degradado claro con texto negro pasa; `oklch` = NO VERIFICADO. El texto con degradado propio (`text-gradient`) sigue sin poder medirse, pero ahora el CLI lo **declara** ("nota") en vez de callarlo.
- **Autopruebas: 23/23 PASS.** Mutaciones confirmadas: aceptar ancestros rompe la de `pointer-events:none`; **atenuar solo el texto y dejar el fondo intacto (el error reportado) devuelve cero hallazgos y rompe la de opacidad de grupo**; ignorar degradados rompe la de 1:1; omitir fondos no interpretables rompe la de NO VERIFICADO. (Una primera mutacion mia era invalida: eximia solo el ultimo nodo; la reemplace por una fiel al error.)
- **Hallazgo real del auditor estricto:** `muted-foreground` en claro (42%) daba 4,37:1 sobre el degradado teñido del hero. Ajustado a `215 16% 37%`; el turquesa de marca no cambia. La prueba de tokens sigue pasando.
- **Auditoria real:** `AUDITORIA OK`, codigo 0 (20 OK; 12 PEND de paginas sin migrar). `eslint`, `tsc` y vitest (455 PASS / 8 omitidos) limpios. Servidor cerrado por PID.
- **Limites:** aproximacion declarada: varias capas de degradado superpuestas se miden por separado (cada parada sobre el color base), no por combinacion. Sigue manual (Chromium), sin CI.

## Sexta correccion de la revision de Codex (2 MEDIOS) - auditor de UI: modelo de degradados - 2026-11-14 (rama `design/soyfixo-redesign`, sin commit ni push)
Solo `scripts/ui/`; sin cambios de codigo ni de tokens de la aplicacion.
1. **El peor caso no siempre es una parada.** El auditor muestrea ademas los colores **interpolados entre paradas consecutivas** (16, 8, 4 o 2 pasos segun cuantas combinaciones resulten; interpolacion lineal en sRGB premultiplicado, como CSS). Texto `#757575` sobre `linear-gradient(#000,#fff)` (4,56:1 y 4,61:1 en los extremos) ahora falla con ~1,2:1 en el centro. Si las combinaciones superan el limite incluso con 2 pasos, o el degradado no se puede interpretar, informa NO VERIFICADO.
2. **La base solo cuenta donde se ve.** `backgroundColor` ya no se incluye siempre: se compone **debajo** de cada capa de degradado, de modo que un degradado **opaco** que cubre todo la oculta (blanco sobre degradado negro opaco: 21:1 con base blanca o negra, antes un falso 1:1), mientras que la base se ve a traves de **transparencias** (degradado transparente) y donde una capa **no cubre toda la caja** (`background-size` explicito o `no-repeat`). Se leen las capas reales (`background-image`, `-size`, `-repeat` por capa) y se apilan de abajo hacia arriba sobre la base.
- **Autopruebas: 31/31 PASS**, nuevas: gris en el centro del degradado; degradado negro opaco con base blanca y con base negra (mismo resultado); degradado transparente con base blanca (falla) y negra (pasa); degradado negro al 50% con base blanca (falla, gris) y negra (pasa); capa parcial con base blanca (falla). Mutaciones confirmadas: solo paradas rompe la del centro; incluir siempre la base rompe 2; asumir que toda capa cubre la caja rompe la parcial.
- **Auditoria real:** `AUDITORIA OK`, codigo 0 (20 OK, 12 PEND, 0 NO VERIFICADO), incluido el hero con degradados radiales superpuestos. `eslint`, `tsc` y vitest (455 PASS / 8 omitidos) limpios. Servidor cerrado por PID.
- **Limites declarados:** el peor caso se toma sobre **todo el degradado**, sin ubicar el texto dentro de el (conservador: puede rechazar un texto que solo esta en la zona clara de un degradado); posiciones de parada y "color hints" se ignoran (se asume cualquier mezcla entre dos paradas consecutivas, incluso en paradas duras); el texto con degradado propio sigue sin medirse (declarado como nota). Manual (Chromium), sin CI.

## Septima correccion de la revision de Codex (1 MEDIO) - auditor de UI: espacios de interpolacion - 2026-11-14 (rama `design/soyfixo-redesign`, sin commit ni push)
Solo `scripts/ui/`; sin cambios de codigo ni de tokens de la aplicacion.
- **Hallazgo:** el auditor aceptaba `linear-gradient(in hsl longer hue, ...)` y otros espacios, extraia las paradas RGB y las interpolaba como sRGB; Chromium pinta distinto (centro ~`rgb(0,180,5)`, 2,79:1 con blanco) y el auditor daba cero fallos.
- **Correccion:** solo se implementa la interpolacion **sRGB** (la de por defecto; Chromium elimina un `in srgb` explicito al serializar, comprobado con una sonda de 19 modos). Cualquier clausula `in <espacio>` distinta de `srgb` hace que el degradado sea **"contraste NO VERIFICADO"** (fallo). Cubre `hsl` (con o sin metodo de matiz como `longer hue`), `hwb`, `lab`, `lch`, `oklab`, `oklch`, `srgb-linear`, `display-p3`, `xyz`/`xyz-d50`, `a98-rgb`, `rec2020`, `prophoto-rgb`. No se implementaron conversiones de espacios: se prefirio no adivinar.
- **Autopruebas: 49/49 PASS**, nuevas: 16 casos negativos (uno por espacio, incluido el reproducido `in hsl longer hue`) que exigen NO VERIFICADO; y 2 positivos (sRGB explicito y por defecto sobre rojo-azul con texto blanco: se miden y pasan). Mutacion confirmada: aceptar cualquier espacio rompe 13 casos (los otros 3 ya los atrapaba el filtro previo de `oklab/oklch`).
- **Auditoria real:** `AUDITORIA OK`, codigo 0 (20 OK, 12 PEND, 0 NO VERIFICADO). `eslint`, `tsc` y vitest (455 PASS / 8 omitidos) limpios. Servidor cerrado por PID.
- **Limites vigentes:** peor caso sobre todo el degradado (sin ubicar el texto); posiciones de parada y color hints ignorados; texto con degradado propio sin medir (nota); manual (Chromium), sin CI.

## Rediseno SoyFixo - segunda entrega: paginas publicas pendientes (2026-11-14, rama `design/soyfixo-pages`, desde `main` 923a6e0)
Paginas: `/login`, `/registro`, `/registro/tecnico`, `/recuperar-contrasena`, `/tecnicos`. Solo capa de presentacion; la logica de los formularios (zod, `AuthenticationService`, react-hook-form, parseo de `FormData`) no cambio.
- **Primitivos nuevos:** `Checkbox` + `CheckboxRow` (caja de 20 px con area de 44 px, marca dibujada solo con tokens, `.checkbox` en `globals.css`), `IconInput` (icono decorativo que no intercepta clics; `trailing` declarado con `data-field-adornment`), `TextLink` (enlace independiente de 44 px).
- **Formularios:** `SignInForm`, `sign-up-forms` y `RecoveryForm` reescritos con `Field`/`Input`/`IconInput`/`Checkbox`/`Alert`/`Button loading`; el boton mostrar/ocultar contrasena tiene 44 px y `aria-pressed`; ids y `aria-describedby` coherentes (`<campo>-msg`); `inputMode` en correo y telefono. Login con un solo `h1` visible por ancho, sombra `shadow-lift` (se elimino un `rgba` literal), tarjetas de registro con `TextLink`.
- **`/tecnicos`:** busqueda de 44 px con `role="search"`, filtros y orden como `nav` con `aria-current`, plural correcto del contador, `EmptyState` con accion, `Reveal` escalonado, `SiteFooter` y nuevo `loading.tsx` con skeletons (titulo, buscador, chips, tarjetas).
- **Auditor (`scripts/ui`):** 54/54 autopruebas. Nuevas reglas, todas con prueba negativa y mutacion: (1) enlaces **dentro de una frase** exentos del tamano minimo (WCAG 2.5.8 "inline"), se declaran en notas y siguen con hit testing; (2) un control declarado con `data-field-adornment` puede cubrir su campo (el mismo diseno sin declarar sigue siendo solape y clic desviado); (3) los elementos en linea partidos en varios renglones se sondean por **renglon**, no por el centro de la union. Rutas nuevas: `/login`, `/registro`, `/registro/tecnico`, `/tecnicos` pasan a "migradas".
- **Hallazgos reales que saco el auditor y se corrigieron:** los chips de rubro recortaban los 2 px superiores de su area tactil por el `overflow-x-auto` (se anadio `py-1`); el panel lateral del login en oscuro tenia manchas de degradado (alfa .32/.30) que bajaban el texto a 2,48:1 (ahora .14/.12).
- **Resultados:** `npm run ui:audit -- <url> --all` -> `AUDITORIA OK` en las 9 rutas x claro/oscuro x movil/escritorio (36/36); `eslint`, `tsc`, vitest 461 PASS / 8 omitidos, `npm run build` y `test:smoke` OK. Capturas revisadas (login claro movil, tecnicos oscuro movil).
- **NO hecho:** paneles autenticados (cliente, tecnico, admin), `/solicitar`, `/urgencia`, `/tecnicos/[slug]`, `/perfil`, `/auth/*` y ~25 componentes con `<input>`/`<select>` sueltos (lista: `grep -rln "<input\|<select\|<textarea" src`); catalogo `/design`; imagen Open Graph. El auditor no cubre paginas que exigen sesion. Sin push ni PR todavia.

## Correccion de la revision de Codex (2 MEDIOS) - auditor de UI: renglones y excepcion inline - 2026-11-14 (rama `design/soyfixo-pages`)
Solo `scripts/ui/`; sin cambios de la aplicacion.
1. **Enlaces multilinea.** El hit testing recorre **todos los renglones** del enlace (`getClientRects()`), cada uno en su centro y cuatro puntos, e indica "renglon N de M". Para fragmentos de texto en linea las sondas laterales van al 10 % / 90 % y las verticales al 20 % / 80 % (el borde a 1 px da falsos positivos por espacio final y avances subpixel; se comprobo con una sonda de depuracion). Los controles con caja siguen sondeandose a 1 px del borde real. Pruebas negativas: capa sobre el **segundo** renglon y sobre el **ultimo**.
2. **Excepcion inline (WCAG 2.5.8).** Un enlace solo se exime si (a) esta en `display: inline`, (b) no esta en `nav`/`role=navigation|menu|menubar|tablist|toolbar` y (c) su bloque tiene al menos 12 caracteres de **texto narrativo visible ajeno a enlaces, botones y controles**. Antes contaba el texto del padre, incluidos otros enlaces. Pruebas negativas: tres enlaces de 20 px en un `<nav>`; tres enlaces pequenos en un `div` sin frase; un enlace en frase **dentro de un `<nav>`**; un enlace `inline-flex` junto a un parrafo. Positiva: enlace en frase, y enlace en frase partido en dos renglones. Las notas del informe declaran las exenciones.
- **Hallazgo de mi propio auditor al endurecerlo:** media contraste **a media transicion** (p. ej. "1 disponibles" a 3,98:1 mientras `Reveal` aparecia) y daba un fallo intermitente. Ahora espera a que no haya animaciones ni transiciones finitas en curso (las infinitas, como el shimmer, se ignoran); si no se estabiliza en 6 s, falla con "medicion no fiable". Pruebas: texto gris que aparece en 1,5 s (pasa solo si se espera) y animacion infinita (no bloquea). Mutaciones confirmadas.
- **Autopruebas: 62/62 PASS.** Mutaciones: solo el primer renglon rompe 2; contar texto del padre sin exclusion de nav rompe 3; quitar solo la exclusion de nav rompe 1; contar enlaces como texto narrativo rompe 1; no exigir `display: inline` rompe 1; quitar la espera de animaciones rompe 1.
- **Auditoria real:** `--all` -> 36/36 OK, **dos corridas seguidas** sin diferencias. `eslint`, `tsc`, vitest (461 PASS / 8 omitidos) limpios. Servidor cerrado por PID.
- **Limites vigentes:** manual (Chromium), sin CI; peor caso sobre todo el degradado; solo interpolacion sRGB; texto con degradado propio sin medir (nota); no entra a paginas con sesion.

## Rediseno SoyFixo - tercera entrega: paginas con sesion (2026-11-14, rama `design/soyfixo-dashboards`, desde `main` b81aba0 con los PR #4 y #5)
Solo capa de presentacion; sin cambios de logica, RLS, esquema ni API.
- **Compartidos nuevos:** `PageHeader` (un h1, eyebrow, descripcion, acciones), `Pagination` (Anterior/Siguiente con 44 px, resumen `aria-live`), `DashboardLoading` (skeleton) y `DashboardError` (con `Alert`; conserva el aviso sobre repetir una accion posiblemente registrada). `DashboardShell` rehecho: cabecera con `glass`, `ThemeToggle`, avatar de 44 px, navegacion lateral con `aria-current` y objetivos de 44 px, scroll horizontal en movil.
- **Paginas y formularios:** `/cliente` (PageHeader, EmptyState con accion, Pagination), `/solicitar` y `CreateServiceRequestForm` (Field/Input/Select/Textarea/Alert, misma logica), `/perfil` (cabecera con `TextLink` y tema), `LogoutButton`, `TechnicianManagementPanel` (busqueda de 44 px, filtros como botones `aria-pressed`, EmptyState) y `TechnicianDetailManagement` (Field/Select/Textarea/Alert). `/urgencia`: la cabecera era un degradado rojo-ambar con texto blanco (1,83:1, fallo real); ahora `bg-destructive` solido.
- **Auditor (`scripts/ui`, 73/73 autopruebas):** inicio de sesion con las cuentas demo (`as: customer|technician|admin`, falla con causa clara si no hay modo demo; la navegacion lenta o fallida es un hallazgo de la ruta, no un cierre de la corrida); `--only=<prefijos>` y **error explicito si un prefijo no coincide con ninguna ruta** (Git Bash convierte `--only=/cliente` en `C:/Program Files/Git/cliente` y antes se omitia en silencio: ejecutar con `MSYS_NO_PATHCONV=1`); barras fijas/sticky no cuentan como solape con contenido que hace scroll (el hit test con scroll prueba la alcanzabilidad; una capa fija que traga clics se sigue detectando); texto en controles deshabilitados no se mide (WCAG 1.4.3, declarado en notas). 34 rutas con sus identificadores.
- **Resultados:** auditoria `--all` -> **136/136 OK** (34 rutas x claro/oscuro x movil/escritorio: 10 publicas, 12 cliente/tecnico y 12 admin con sesion demo). `eslint`, `tsc`, vitest 468 PASS / 8 omitidos, `npm run build` y `test:smoke` OK. Servidor cerrado por PID.
- **LIMITE IMPORTANTE:** en modo demo varias vistas **no renderizan su contenido real** porque el codigo exige persistencia ("Esta vista requiere persistencia real"): `/cliente/trabajos`, `/tecnico/trabajos`, `/tecnico/postulacion`, `/admin/solicitudes`, `/admin/trabajos`, `/admin/postulaciones`, `/admin/requisitos`, `/perfil` (formulario). De ellas solo se audita su **estado de error**; sus listas y formularios reales (job-list, job-workspace, job-command-form, job-evidence-form, professional-application-form, profile-form, create-quote-form, paneles de pagos y admin) necesitan el stack local de Supabase y **no estan cubiertos ni migrados**. Tampoco las rutas con parametros dinamicos salvo `/tecnicos/camila-rojas` y `/admin/tecnicos/camila-rojas`, ni `/auth/*`.
- **Pendiente:** migrar esos ~20 componentes con `<input>`/`<select>` sueltos y auditarlos con Supabase local (Docker) y sesion real o fixtures; catalogo `/design`; imagen Open Graph; auditor en CI (Chromium + servidor).

## Impeccable (pbakaus/impeccable) instalado para el frontend (2026-11-14, rama `chore/impeccable`, desde `main` b81aba0)
Pedido del propietario: instalar el repo y usarlo para que la web no parezca hecha con IA.
- **Origen verificado:** repositorio oficial `pbakaus/impeccable` (Apache-2.0, ~110 mil estrellas, activo). Se reviso el codigo del lanzador antes de instalar: el paquete npm es un shim; el "engine" (binario) se descarga solo de las releases oficiales de GitHub y se **verifica con SHA-256 contra `engine-checksums.txt`** (falla cerrado si no hay checksum). Version fijada: `impeccable@4.9.1`, engine 0.1.23. No se anadio nada a `package.json` (se usa por `npx`/lanzador).
- **Instalacion:** `npx impeccable@4.9.1 install --yes --providers=claude --project --no-hooks`. Solo Claude Code, alcance de proyecto. **Sin el hook automatico a proposito:** los hooks de Claude Code se ejecutan fuera de la aprobacion de permisos y arrancan un binario descargado en cada edicion; el detector se corre a mano. Se puede activar despues con `/impeccable hooks on`.
- **Archivos:** `.claude/skills/impeccable/` (SKILL.md, 41 referencias, lanzador), `.claude/agents/impeccable-*` (4 subagentes), `PRODUCT.md` (contexto de producto, escrito con las respuestas del propietario: usuario primero el cliente, diferencial "confianza verificable", nada inventado + espanol de Chile), `.impeccable/config.json` (`telemetry: false`). `.gitignore` excluye el binario (`.claude/skills/impeccable/scripts/bin/`, 21 MB, se vuelve a descargar verificado) y `.claude/settings.local.json`. La telemetria tambien se desactivo a nivel usuario (`~/.impeccable/config.json`).
- **Linea base del detector (`impeccable detect`):** codigo `src`: texto con degradado (`.text-gradient`) y fondo de cuadricula (`.surface-grid`). Paginas renderizadas (home, tecnicos, login, como-funciona): **fuente sobreusada (Geist, la elegida en la entrega 1)**; **11 "icon tiles" sobre titulo** repetidos (rubros y pasos), degradado cian (`ai-color-palette`), punto que pulsa (`.live-indicator`), tarjetas anidadas (login), huerfanas de texto (`straggler`) y **placeholders del login a 4,2:1** (mi auditor `scripts/ui` no mide placeholders: gap a cerrar).
- **Pendiente (decision del propietario):** la direccion visual. El skill exige decidirla con el usuario (`new-work`): fuente distintiva, jerarquia tipografica mas marcada, quitar iconos-en-cuadro/degradados/halos/pulso, y revisar copy. Ver propuesta en la respuesta de esta sesion. No se ha cambiado ningun archivo de `src`.

## Camino 1 con Impeccable: refinar y quitar los rasgos de "hecho con IA" (2026-11-14, rama `design/impeccable-refine`)
Base: `design/soyfixo-dashboards` + `chore/impeccable` (esta rama incluye el commit de los paneles, aun sin push).
- **Tipografia:** Geist (en la lista de fuentes sobreusadas del detector) sustituida por **Barlow** (cuerpo) y **Barlow Semi Condensed** (titulares): una familia de rotulacion/senaletica en dos anchos, autohospedada por `next/font/google` (se descarga en el build). Se elimino la dependencia `geist`. `h1-h4` usan `font-display`; `text-wrap: pretty` en parrafos (sin huerfanas); `caret-color`, `accent-color`, `scrollbar-color` con tokens.
- **Rasgos quitados (segun el piso de calidad del skill):** eyebrows/kickers sobre titulos (prohibicion sin excepcion: `SectionHeading`/`PageHeader` ya no tienen `eyebrow`), iconos-en-cuadro sobre titulos (`CategoryCard`, `EmptyState`, login/registro/solicitar/urgencia), texto con degradado, halos/orbes/cuadricula decorativa, punto que pulsa, vidrio y blur en cabeceras y barra inferior, tarjetas anidadas (login), entradas escalonadas identicas en cada seccion, hover con elevacion. CSS eliminado: `.text-gradient`, `.surface-grid`, `.hero-*`, `.login-showcase`, `.eyebrow`, `.glass`, `.work-card`, `.live-indicator`, `.timeline-*`.
- **Paginas reescritas sin cambiar contenido factual:** home (titular grande, columna "Donde estamos hoy" honesta, rubros como texto, pasos numerados con filete), como-funciona, login (panel solido, sin tarjeta), registro, directorio, cabeceras.
- **Placeholders:** el detector encontro placeholders a 2,5:1 (home) y 4,2:1 (login). Causa: el preflight de Tailwind (`input::placeholder`) ganaba por especificidad a mi `::placeholder`; corregido, y **mi auditor ahora mide placeholders** (antes no, no son nodos de texto) con prueba negativa y positiva.
- **Auditor:** el sondeo fraccionario (10/90 %) se aplica tambien a enlaces en linea de una sola linea (con la nueva tipografia el ajuste subpixel producia un falso positivo en el borde derecho). 75/75 autopruebas.
- **Resultados:** `impeccable detect`: **0 hallazgos en `src`** y paginas renderizadas limpias (home, tecnicos, login, registro, como-funciona); `scripts/ui` `--all`: 34 rutas x 4 variantes OK; `eslint`, `tsc`, vitest 468 PASS / 8 omitidos, `build` (con la descarga de fuentes) y `test:smoke` OK.
- **Siguiente (camino 2):** redisenar el mundo visual de las superficies publicas con las direcciones del skill; requiere que el propietario elija una direccion.

## Camino 2 con Impeccable: direccion visual "Carne verificado" (2026-11-14, rama `design/impeccable-refine`)
- **Ronda de direcciones (skill `new-work`):** `concept-seed` (modo Persuade) repartio 6 mundos del catalogo (origami Miura, esmaltes de ceramica, vumetros, zine dibujado, tela op-art, caratula de casete): **descartados**, ninguno identifica al cliente que busca un tecnico ni aclara el producto. Se armaron 7 direcciones propias fundamentadas (carne verificado, orden de trabajo, senaletica de taller, plano de la casa, cajonera de ferreteria, cuaderno de obra, mapa de comunas); el sorteo asigno la 7 (mapa de comunas). Se presentaron asignada, favorita y "directorio de siempre" con vistas previas; **el propietario eligio "Carne verificado"**. La ronda se hizo con la herramienta de preguntas en vez de la pagina local del skill (no se puede bloquear esperando un navegador). Telemetria desactivada, no se envio la eleccion.
- **Mundo:** el perfil publicado como credencial. `CredentialCard` (variante tarjeta y variante pagina): franja de tinta con la marca, recuadro de foto con iniciales (no hay fotos), campos rotulados con lineas punteadas (rubro, comuna, experiencia declarada, valor ref.), borde de 2 px, pie con la **direccion publica real del perfil** como "numero" y **sello "Perfil aprobado"** solo para perfiles `active`/`verified` (se estampa una vez, `animateStamp`, una por pantalla; `prefers-reduced-motion` lo neutraliza). `CredentialSlot` = ranura vacia honesta ("Carne pendiente") cuando aun no hay perfiles. **Nada inventado:** sin numero de serie, fecha de revision ni foto (hay prueba que lo impide).
- **Superficies:** home (heroe con carne real o ranura), directorio (cada tecnico es un carne con enlace estirado), pagina de perfil (carne grande + secciones), "como funciona" (nueva seccion "Que significa 'perfil aprobado'": revision de postulacion, antecedentes y requisitos del rubro; aclara que NO son resenas ni garantia del trabajo). Niveles de encabezado corregidos (`headingLevel`, y `/tecnicos` ahora tiene `h1`).
- **Detector:** `impeccable detect` 0 hallazgos en `src` y limpio en home, directorio, perfil y como-funciona; encontro un salto de nivel de encabezado (h1 -> h3) que se corrigio.
- **Auditor `scripts/ui` (77/77 autopruebas):** nueva regla de **enlaces estirados** (`::after` con inset 0): se mide y se sondea el area real de la tarjeta, no el texto del enlace; pruebas con mutacion (se ignoran -> 2 fallan) y con borde cubierto. 34 rutas x 4 variantes OK.
- **Resultados:** `eslint`, `tsc`, vitest 476 PASS / 8 omitidos, `build` y `test:smoke` OK.
- **Alcance NO cubierto:** paneles con sesion siguen con el mundo "refinado" (camino 1), sin el lenguaje del carne; no hay fotos reales ni resenas (siguen sin existir); imagen Open Graph y pagina `/design` pendientes. En modo demo se ve a Camila Rojas porque son datos de ejemplo.

## Correccion de la revision de Codex (1 MEDIO, 1 BAJO) - enlaces estirados y encabezados (2026-11-14, rama `design/impeccable-refine`)
1. **MEDIO, tarjetas con bordes bloqueados.** El enlace estirado (`::after` con `inset: 0`) seguia entrando en la rama de "fragmento de texto en linea" y se sondeaba al 20 %/80 %. Ahora (a) un enlace estirado **no** es un fragmento: se sondean sus bordes reales a 1 px, y (b) el area medida es la **caja de relleno (padding box) del ancestro posicionado**, descontando su borde (`clientLeft/Top/Width/Height`), que es lo que cubre el `::after`. Pruebas nuevas con franjas bloqueadoras delgadas: 10 px abajo, 2 px abajo, 10 px arriba, 6 px a la derecha y 3 px a la izquierda, mas tarjeta con borde de 2 px sin nada encima (pasa; con el borde exterior daba falso fallo). Mutaciones: volver a la rama de fragmentos rompe 5 pruebas; usar la caja exterior rompe 5.
2. **BAJO, portada vacia h1 -> h3.** `CredentialSlot` admite `headingLevel` (2|3, por defecto 3) y el heroe se extrajo a `HeroCredential`, que usa h2 en ambos estados. Pruebas de la portada **con y sin perfiles** (secuencia de encabezados `[1, 2]`) y de `CredentialSlot` por defecto; mutacion confirmada.
- **Hallazgo adicional por una regla nueva del auditor (orden de encabezados, sin saltos de nivel):** en los paneles habia saltos reales `h1 -> h3` (`/admin`, `/admin/configuracion`, `/admin/tecnicos/[slug]`, `/tecnico`, `/tecnico/oportunidades`, `/tecnico/pagos`). Causa: `CardTitle` era siempre un `h3`. Ahora es `h2` por defecto (`as="h3"` dentro de una seccion con su propio h2); los `h3` sueltos de los paneles de pagos quedan bajo ese h2. Pruebas de `Card`. 85/85 autopruebas del auditor.
- **Verificado:** `eslint`, `tsc`, vitest 481 PASS / 8 omitidos; auditoria de navegador de las 12 rutas publicas y de cliente (60/60 OK, ya con la regla de encabezados).
- **NO VERIFICADO tras el ultimo cambio:** (a) la auditoria de las rutas de tecnico y admin con sesion (76 combinaciones) **fue detenida por el sistema por falta de memoria** al 88 %; antes de detenerse mostro 19 fallos: 18 eran los saltos de encabezado ya corregidos y 1 fue un inicio de sesion demo que no salio de `/login` (probablemente por la falta de memoria). No se reinicio. (b) `npm run build` y `test:smoke` no se repitieron despues de cambiar `CardTitle`. **Pendiente:** repetir ambos cuando haya memoria libre y el propietario lo indique (o dejar que lo haga el CI).

## Correccion de la revision de Codex (2 MEDIOS) - transformaciones CSS y verificacion de CardTitle (2026-11-14, rama `design/impeccable-refine`)
1. **MEDIO, area clicable con transformaciones.** `getBoundingClientRect()` esta en coordenadas del viewport (con transformaciones) y `clientWidth/Height/Left/Top` en pixeles de layout; el calculo mezclaba ambos y una tarjeta sana con `scale(.8)` se sondeaba fuera de si misma. Ahora cada longitud de layout se multiplica por la razon caja renderizada / caja de layout del nodo (`layoutScale`), tanto en el padding box del ancestro como en el area ampliada `::before`, en `staticAudit` y en `hitTestAudit`. **Rotacion, sesgo, 3D y la propiedad individual `rotate`** (en el control o en cualquier ancestro) no se reducen a una escala: se informan como **"area tactil NO VERIFICADO"** y el control se omite del resto de comprobaciones en vez de adivinarlo. Pruebas: tarjeta escalada, ancestro escalado, escala no uniforme, traslacion + escala, propiedad `scale`, franja de 10 px (abajo) y de 6 px (derecha, con ancestro escalado) bloqueando bajo escala, rotacion, sesgo, `rotate` y ancestro rotado. Mutaciones: dimensiones de layout sin escalar rompe 6 pruebas; no marcar lo no soportado rompe 4. **96/96 autopruebas.**
2. **MEDIO, regresion de `CardTitle` incompleta.** Se completo el barrido de navegador sobre las rutas con sesion y se ejecuto build/smoke sobre el SHA candidato (abajo).
- **SHA candidato verificado: `72ea9fb`** (los commits posteriores solo tocan este documento). Sobre ese arbol: `eslint` y `tsc` limpios; vitest 481 PASS / 8 omitidos; `npm run build` (env CI) OK; `npm run test:smoke` PASS.
- **Barrido de navegador `scripts/ui --all` (34 rutas x claro/oscuro x movil/escritorio, auditor final):** tecnico 28/28, admin 48/48, publicas y cliente 60 combinaciones (59 a la primera). **Una combinacion fallo la primera vez** (`dark/escritorio /solicitar`: "no aparece el elemento identificador", 0 textos medidos) con el equipo casi sin memoria (0,3-0,5 GB libres) y el servidor de desarrollo compilando en frio; **repetida 3 veces seguidas pasa 12/12**, asi que se trato como intermitente del entorno. Para que no vuelva a dar un falso fallo, las rutas del CLI esperan hasta 10 s por el identificador (`identifyTimeout`, 3 s por defecto en las autopruebas).
- **Memoria:** una corrida anterior fue detenida por el sistema por falta de memoria (no por el codigo). Se repitio en tandas mas cortas y con el servidor cerrado antes del build. El equipo sigue con poca memoria libre; conviene cerrar otras aplicaciones antes de auditorias largas. No se toco WSL/Docker.
- **Lo que NO prueba esta verificacion:** el contenido real de las vistas que en modo demo renderizan su estado de error (necesitan Supabase local); transformaciones no soportadas (se declaran NO VERIFICADO); el auditor no corre en CI. Publicar sigue requiriendo la decision del propietario.

## Paginas pendientes: formularios con controles sueltos migrados + catalogo `/design` (2026-11-15, rama `design/forms-catalog`, desde `main` 0df3644)
Solo presentacion: se conservan nombres de campos, `FormData`, acciones del servidor, idempotencia, versiones de politica, consentimientos y recargas.
- **Migrados al design system (Field/Input/Select/Textarea/Checkbox/Alert/Button `loading`/Pagination/PageHeader):** `ProfessionalApplicationForm` (alta del tecnico; historial sin borde de acento), `ProfileForm`, `/auth/update-password` + `PendingSubmit`, `CreateQuoteForm`, `RequestPhotoForm`, `JobCommandForm` + campos reutilizables (`JobFieldInput/Select/Textarea`, `JobReason`, `JobMessage`; se elimina `jobInputClass`), `JobEvidenceForm`, `JobWorkspace`, `JobList`, formularios de pagos (`PaymentCheckoutButton`, `ExtraChargeResponse`, `ExtraChargeProposalForm`, `FeePolicyForm`), admin (`ProfessionalDecisionForm`, `RequirementVersionForm`, `AccountControls`, `InvitationsPanel` y los filtros/paginacion de `/admin/solicitudes`, `/postulaciones`, `/usuarios`, `/usuarios/auditoria`, `/requisitos`), y el formulario del asistente de urgencias. Los unicos `<input>` crudos que quedan son campos `hidden` y los buscadores propios de home/directorio/admin.
- **Nuevo `PriceBreakdown`** (desglose Q/F/T como recibo, filetes punteados como el carne) usado en pago y respuesta a adicional; tiene prueba.
- **Catalogo `/design`:** renderiza esos formularios con datos de ejemplo (aplicacion, perfil, cotizacion, pagos, trabajos, admin, urgencia) para que la auditoria llegue a pantallas que exigen sesion o persistencia real. **Solo existe con `NODE_ENV=development` y `NEXT_PUBLIC_DEMO_MODE=true`; en cualquier otro entorno es 404** (3 pruebas con mutacion + comprobacion nueva en `scripts/smoke-production.mjs`). `noindex`.
- **Auditor:** rutas nuevas `/design`, `/auth/update-password`, `/auth/callback` (estado "enlace no disponible").
- **Hallazgo real que saco la auditoria de `/design`:** el enlace "Descargar documento" (turquesa sobre `bg-muted`) daba 4,48:1; las filas de documentos pasan a fondo de tarjeta con borde.
- **Verificado:** `eslint`, `tsc`, vitest 486 PASS / 8 omitidos. Auditoria de navegador: **`/design` 8/8 en tres corridas** (233-234 textos, 104 controles, contraste, areas tactiles, hit testing y orden de encabezados) y `/auth/*` 8/8. Un 404 transitorio de `/design` aparecio justo tras editar un archivo (servidor recompilando); el auditor lo informo y no se repitio.
- **NO VERIFICADO (memoria):** la auditoria de las rutas con sesion fue detenida **otra vez por el sistema por falta de memoria** (0,1 GB libres con todo lo mio cerrado). Alcanzo 42 combinaciones: 39 OK y 3 con "el inicio de sesion demo no salio de /login" (sin hallazgos de contraste, tamano ni clics). **No se ejecuto `npm run build` ni `test:smoke`** sobre este cambio (el smoke ahora tambien exige 404 en `/design`): se dejan al CI o a una maquina con memoria. No se reinicio nada sin que se pida.
- **Sigue sin cubrir:** el contenido real de listas de trabajos/postulaciones/solicitudes del admin (necesita Supabase local, no viable con esta memoria); `/design` cubre los formularios, no esas listas; el lenguaje del carne en paneles; Open Graph; auditor en CI.

## Correccion de la revision de Codex (1 MEDIO, 1 BAJO) - validacion integrada y ids duplicados en `/design` (2026-11-15, rama `design/forms-catalog`)
1. **BAJO, ids duplicados en `/design`.** Los formularios con `name` repetidos (`city`, `headline`, `bio`, `description`...) usaban `id`/`htmlFor` fijos y al montarse juntos las etiquetas apuntaban al campo de otro formulario. Ahora `id`, `htmlFor` y `aria-describedby` se prefijan con `useId()` (los `name` no cambian) en `ProfessionalApplicationForm`, `ProfileForm`, `CreateQuoteForm`, `EmergencyWizard` y `CreateServiceRequestForm`. Nueva prueba `src/app/design/catalog-a11y.test.tsx` que **renderiza el catalogo completo** y comprueba: ids unicos, cada etiqueta apunta a un control **del mismo formulario**, todo `aria-labelledby` resuelve, todo control tiene nombre accesible, y los nombres de campo repetidos conservan una etiqueta propia. Mutacion (ids fijos otra vez) rompe 4 de las 5.
2. **MEDIO, validacion integrada.** Nuevas pruebas de **comportamiento de envio** (jsdom, acciones del servidor simuladas, datos sinteticos) que verifican payload exacto, consentimientos, errores, bloqueo durante el envio y reintentos idempotentes: `payment-forms` (pago, respuesta y propuesta de adicional, politica de comision: sin consentimiento no se inicia; solo ids/version/consentimiento/clave, nunca un monto; mismo `idempotencyKey` en reintento ambiguo y nuevo tras fallo definitivo; total distinto bloquea el checkout), `application-form` (borrador tipado, validacion, HTTPS, consentimiento de envio, estados bloqueados), `job-forms` (comando con `expectedRevision`, la confirmacion NO viaja en el payload, operationId conservado), `admin-forms` (decision, requisitos, cuentas, invitaciones con confirmacion), `auth-pages` (**enlace valido** de recuperacion e invitacion, `/auth/callback` solo con token y tipo validos, recuperar contrasena con mensaje neutro) y `auth-forms` (registro de cliente y tecnico, inicio de sesion). **Cada suite se valido con mutaciones** (quitar `required` del consentimiento, quitar la guarda de doble envio, enviar el monto, regenerar el operationId, aceptar cualquier tipo de enlace, etc.).
- **Defectos reales encontrados al escribirlas y corregidos:** (a) el `pattern="[a-z0-9-]{2,60}"` de la clave de requisito es **invalido con el flag `v`** que usan los navegadores (verificado en Chromium) y se ignoraba en silencio: ahora `(?:[a-z0-9]|-){2,60}`; (b) el registro mostraba el **ultimo** error de cada campo (p. ej. "Incluye un numero") en vez del primero ("Usa al menos 12 caracteres"); (c) tras iniciar sesion nunca se volvia a `/solicitar` ni `/urgencia` porque `safeContinuation` no las permitia (el propio sitio redirige alli): se agregan a la lista blanca (el filtro de redirecciones externas sigue, con pruebas); (d) el inicio de sesion no ignoraba un segundo envio en vuelo (ahora si, con una referencia propia: mi primera version con `isSubmitting` bloqueaba todo y las pruebas lo detectaron).
- **Hallazgo del humo de produccion:** `/design` se servia como pagina estatica con estado **200** (cuerpo = fallback de "no encontrado", **sin** exponer el catalogo, pero un "soft 404"); con la ruta dinamica seguia en 200 porque el `loading.tsx` raiz envuelve cada pagina en Suspense. Solucion: el **middleware** responde un 404 real antes de renderizar salvo en desarrollo con demo (4 pruebas, mutacion confirmada; con `VERCEL_ENV` el guardian de entorno ya responde 503). **El humo ahora pasa** y asegura el 404.
- **Auditor `scripts/ui` (97/97 autopruebas):** el inicio de sesion demo espera a que aparezcan los botones y **reintenta el clic** (3 intentos) si la pagina se hidrata tarde (dos causas reales de fallos intermitentes: clic antes de hidratar y conteo de botones antes de que existan); con pruebas y mutacion.
- **Verificado en este SHA:** `eslint`, `tsc` limpios; **vitest 583 PASS / 8 omitidos**; **`npm run build` OK y `npm run test:smoke` PASS** (incluye el 404 de `/design`). Auditoria de navegador: tecnico **28/28** (tras endurecer el inicio de sesion), `/design` 8/8 y `/auth/*` 8/8 (corridas previas), y una tanda de cliente/catalogo/auth/directorio que llego a 24 combinaciones: **23 OK y 1 fallo de inicio de sesion demo** con el equipo a **0,0 GB de memoria libre**; el sistema detuvo esa tanda (segundo plano) y **no se reinicio**.
- **NO VERIFICADO:** el barrido de navegador **completo con sesion de todas las rutas sobre este SHA** (faltan cliente/solicitar/perfil/urgencia y admin completos; ya pasaron en SHAs anteriores sin cambios de estas rutas, pero no sobre este) y los **envios reales contra Supabase** (las pruebas usan acciones simuladas; nada toca produccion ni una base real). Recomendado: dejar que el CI corra build/humo y repetir el barrido con memoria libre.

## Paginas pendientes de diseno: ultimos controles, carne en los paneles, Open Graph y auditor en CI (2026-11-15, PRs #9 a #13, todos mergeados en `main`)

- **#9 (e5dbee8):** ultimos controles sueltos migrados al design system (`tecnico/postulacion/error.tsx`, boton de cerrar sesion en `account-access.tsx`). Regresion propia: la pagina de error de postulacion quedo sin `h1` y la detecto el auditor.
- **#10 (6c28783):** `CredentialCard` con variante `own` (sin enlace; sin direccion publica ni sello hasta que el perfil este aprobado; nada inventado) en `/tecnico`; el error de postulacion usa `PageHeader` y recupera su `h1`. +3 tests.
- **#11 (fa2546c):** imagen Open Graph y Twitter (`src/app/opengraph-image.tsx`, `twitter-image.tsx`, `twitter.card` en el layout), 1200x630 desde los tokens de marca. **Limite:** usa la tipografia por defecto de `next/og`, no Barlow (no se cargan fuentes remotas).
- **#12 (f2713f8):** job `ui-audit` en `.github/workflows/ci.yml`: autopruebas del auditor y auditoria completa contra `next dev` en :3101 con `NEXT_PUBLIC_DEMO_MODE=true`, con calentamiento previo de rutas. Un build de produccion **rechaza el modo demo a proposito** (`assertServerEnvironment`); esa proteccion no se toco. Dura ~12 min. **No es check obligatorio** en la proteccion de `main` (ajuste de GitHub, del owner). Incidente: un `git commit -a` incluyo por error cambios locales ajenos de `docs/ai/PLAN.md`; se revirtieron con un commit posterior (sin force-push), por lo que el historial de la rama los muestra anadidos y quitados, sin efecto neto.
- **#13 (365e334):** carne del tecnico en las cotizaciones del cliente (`/cliente/solicitudes/[id]`, variante `card`, enlaza al perfil publico) y en el detalle de tecnico del admin (variante `own`).
- **Para ver los paneles demo en local:** `next dev` compila cada ruta nueva en 20-50 s en este equipo y el clic parece no hacer nada. `NEXT_PUBLIC_DEMO_MODE=true npx next dev --turbopack -p 3102` compila en 1-5 s. Un clic en los botones demo durante la hidratacion inicial de `/login` se pierde.
- **Verificado:** `eslint`, `tsc` limpios; vitest 586 PASS / 8 omitidos; CI `application`, `database` y `ui-audit` en verde en #12 y #13. Barrido de navegador completo (`--all`, 148 combinaciones ruta x tema x viewport, cuentas demo) **OK**, ejecutado antes de #13; tras #13 se re-audito `/admin` y `/cliente` (OK). Cierra el **NO VERIFICADO** de la seccion anterior.
- **NO VERIFICADO / limites:** contenido real con Supabase (en demo varias listas muestran su estado de error); `/cliente/solicitudes/[id]` no esta en el auditor y solo se reviso en escritorio; la direccion del carne se parte en dos lineas en la columna de cotizaciones (cosmetico).

## Seleccion de region y comunas en la postulacion de tecnicos (2026-11-18, rama `feat/commune-selector`, desde `main` d34be64+)

- **Pedido del owner:** la comuna de cobertura debe ser seleccionable: primero region, luego una o varias comunas (p. ej. Las Condes, Providencia, Nunoa, Vitacura).
- **Dato base:** `src/domain/geo/chile-communes.ts` con las 16 regiones y 346 comunas (helpers `canonicalCommune`, `isCommune`, `regionOfCommune`, `communesOfRegion`; `MAX_COVERAGE_COMMUNES = 20`, el mismo limite que ya aplica la base de datos). **Transcrita de memoria**: los conteos por region cuadran con los oficiales pero **la lista debe revisarse contra la fuente oficial (SUBDERE) antes de lanzar**.
- **UI:** `src/components/technicians/coverage-fields.tsx`: region -> comuna base (campo `city`, select) y cobertura multiple (checkboxes por region, chips con quitar, hasta 20, de cualquier region; la comuna base se suma sola; cada comuna viaja como campo `coverageAreas`). Valores antiguos de texto libre que no son comuna se descartan con aviso visible (no se guardan en silencio). Usado en `/registro/tecnico`, `/tecnico/postulacion` y `/perfil`.
- **Servidor:** `src/domain/geo/commune-schemas.ts` (`communeSchema`, `coverageListSchema`, `coverageCsvSchema`) en `technicianRegistrationInputSchema`, `professionalInputSchema` y `professionalDraftSchema`: solo nombres oficiales, sin repetidos, maximo 20, normalizados a su ortografia oficial (`nunoa` -> `Nunoa` con tilde). **Sin cambios de esquema SQL ni de dependencias**: se sigue guardando `text[]` de nombres; el cruce con solicitudes (`private.normalized_commune`) no cambia.
- **Verificado:** `eslint`, `tsc` limpios; vitest **608 PASS / 8 omitidos** (tests nuevos del selector, de los esquemas y del listado; 2 tests existentes se actualizaron porque escribian la comuna en un campo de texto). Registro de tecnico real en el navegador contra el Supabase local de Docker: quedo `city = Providencia` y `coverage_areas = {Providencia, Las Condes, Nunoa, Vitacura, Vina del Mar}` (con tildes), incluida una comuna de otra region. Auditor de UI en `/registro` y `/registro/tecnico` OK en los 4 casos tema x viewport.
- **NO VERIFICADO / limites:** `/tecnico/postulacion` y `/perfil` solo por tests (mismo componente), no con datos reales; perfiles existentes con texto libre deben volver a elegirse; **el formulario de solicitar servicio del cliente sigue pidiendo la comuna como texto** y deberia usar la misma lista (el cruce cliente-tecnico depende de estos nombres): siguiente paso propuesto.
- **Contexto de desarrollo local (en otras ramas, aun sin mergear a `main`; no forma parte de este cambio):** Supabase de Fixo se movio a los puertos 57320-57329 porque Windows reserva 54318-54417; `.env.development.local` (ignorado por git) apunta al Docker local con `FIXO_APP_URL=http://127.0.0.1:3000`; `npm run dev` pasa a escuchar solo en 127.0.0.1; `npm run local:create-admin` crea un superadmin local con contrasena por teclado; cambio de contrasena en `/perfil` y `/perfil` dentro del panel de cada rol.

## Entorno de desarrollo local con Supabase en Docker (2026-11-18, rama `chore/local-dev-setup`, apilada sobre `feat/commune-selector` / PR #17)

- **Problema:** el registro en `localhost` fallaba con "No pudimos completar la solicitud". Causa: `.env.local` (un `vercel env pull`) apuntaba al Supabase remoto con `FIXO_APP_URL=https://www.soyfixo.cl`, y `/api/auth` solo acepta peticiones cuyo origen coincide con `FIXO_APP_URL`.
- **Entorno local (no versionado):** `.env.development.local` (ignorado por git; en `next dev` tiene prioridad sobre `.env.local`) con la API del Docker local, sus llaves por defecto y `FIXO_APP_URL=http://127.0.0.1:3000`. Abrir la app en `http://127.0.0.1:3000`, no en `localhost` ni en la IP de red: el origen y el `site_url` del correo deben coincidir. El correo de confirmacion llega al buzon local (Mailpit) en `http://127.0.0.1:57324`.
- **Puertos de Supabase (`supabase/config.toml`):** Windows reservaba 54318-54417 (rango de WinNAT/Hyper-V) y Docker no podia publicar 54321/54322/54324 tras reiniciar. Fixo pasa al bloque **57320-57329** (API 57321, base 57322, Mailpit 57324, etc.). Quien tenga el stack levantado debe reiniciarlo (`supabase stop` + `supabase start`); el respaldo conserva los datos. CI lee las URLs con `supabase status`, no se ve afectado. El stack aparte de integracion (`scripts/test-supabase-integration.mjs`, 54331-54334) NO se toco y tambien cae en el rango reservado.
- **`npm run dev`** ahora es `next dev -H 127.0.0.1`: solo escucha en loopback (antes exponia el servidor, conectado a la base local con su llave de servicio, a toda la red).
- **`npm run local:create-admin -- correo@x.cl [Nombre Apellido]`** (`scripts/dev/`): crea un superadmin REAL en el Supabase local (el registro publico nunca puede otorgar ese rol). Contrasena por teclado sin eco (hay que correrlo en una terminal normal, no con `!` de Claude Code) o `FIXO_LOCAL_ADMIN_PASSWORD`. Correcciones de la revision de Codex: (1) antes de escribir verifica que la API del `.env` y el contenedor de base de datos son el **mismo stack** (el `supabase_kong_<proyecto>` publica ese puerto) y promueve por el **UUID** devuelto por Auth, no por correo; si el UUID no esta en el contenedor falla sin informar exito; (2) el `.env` se lee con `util.parseEnv` (comillas, espacios, comentarios, `export`). Logica en `scripts/dev/local-admin-lib.mjs`; `vitest.config.mts` ahora tambien ejecuta `scripts/dev/**/*.test.mjs`.
- **Verificado:** vitest **618 PASS / 8 omitidos**; `eslint` limpio; con el Docker real: creacion, reejecucion sobre cuenta existente, rechazo de un contenedor de otro stack (sin crear nada), `.env` con comillas, y registro + confirmacion + inicio de sesion de una cuenta de prueba (borradas despues).
- **NO VERIFICADO / limites:** solo Windows + Docker Desktop; el teclado oculto del prompt no se pudo probar en una terminal interactiva desde la sesion del agente (si la contrasena se viera al escribir, ajustar); los runbooks historicos en `docs/production/` siguen citando los puertos 543xx.

## Catalogo publico de servicios, sin iniciar sesion (2026-11-20, rama `feat/public-services-catalog`, desde `main` 597e074)

- **Pedido del owner:** seguir la tonica de 2x3.cl, donde los servicios se ven sin tener cuenta. No pude leer 2x3.cl directamente (devolvio 403): la estructura sale de las URLs y resultados de busqueda (pagina por servicio, por comuna y ficha publica del profesional). No se copio texto ni diseno de ese sitio.
- **Paginas nuevas (publicas):** `/servicios` (catalogo), `/servicios/[rubro]` (tecnicos verificados del rubro + enlaces por comuna, una region a la vez con `?region=`; Metropolitana por defecto) y `/servicios/[rubro]/[comuna]` (tecnicos del rubro que atienden esa comuna). Slug de comuna en `src/domain/geo/commune-slug.ts` (unico entre las 346; rubro o comuna invalidos dan 404). Cada pagina tiene `title`, `description` y `canonical`.
- **Tambien:** `src/app/sitemap.ts` (inicio, catalogo, rubros y rubro x comuna, ~2.780 URLs; se genera por solicitud porque los rubros vienen de la base), enlace "Servicios" en el encabezado y las tarjetas de rubro del inicio ahora llevan a `/servicios/[rubro]`.
- **Cambio de comportamiento:** el filtro `city` de `matchesClientFilters` pasa de "contiene el texto" a comuna exacta (sin tildes ni mayusculas) sobre `city` + `coverageAreas`. Nadie lo usaba antes; la busqueda libre `q` de `/tecnicos` no cambia.
- **Copy honesto:** las paginas dicen que la contratacion y los pagos todavia no estan habilitados (no se promete "pago protegido" como 2x3).
- **Verificado:** `tsc` y `eslint` limpios; vitest **622 PASS / 8 omitidos** (nuevos: slugs de comuna y filtro de comuna exacto); auditor de UI OK en las 3 rutas nuevas (claro/oscuro, movil/escritorio) y 404 con `noindex`; `/servicios/...` agregadas al auditor.
- **NO hecho / limites:** (1) `/solicitar` sigue exigiendo sesion: pedir sin cuenta (guardar el formulario y pedir registro al enviar) toca autenticacion y datos y necesita aprobacion aparte. (2) Con la base real aun no hay tecnicos publicados, asi que las listas se ven vacias (estado vacio con enlace a solicitar); probado con los datos demo. (3) Sin precios de visita ni resenas en las tarjetas como 2x3 (no hay esos datos aun). (4) La lista de comunas sigue pendiente de revisar contra SUBDERE. (5) El sitemap usa `brand.url`; hay que confirmar que sea el dominio de produccion.

## Comuna elegida de la lista en la solicitud de servicio del cliente (2026-11-18, rama `feat/customer-commune-selector`, desde `main` 597e074)

- **Por que:** el cruce cliente-tecnico (`private.marketplace_eligible`) compara `service_requests.location_label` con `technician_profiles.coverage_areas` normalizando tildes y mayusculas. Con la cobertura de los tecnicos ya elegida de la lista oficial (PR #17), la comuna de la solicitud tambien debe serlo para que el cruce no dependa de como la escriba el cliente.
- **Cambio:** componente compartido `src/components/shared/commune-select.tsx` (region -> comuna, controlado) usado en `/solicitar` (`create-service-request-form.tsx`, integrado con react-hook-form via `watch/setValue`). `serviceRequestInputSchema.locationLabel` ahora es `communeSchema`: solo comunas oficiales, normalizadas a su ortografia oficial (`nunoa` -> `Nunoa` con tilde); un valor vacio o desconocido se rechaza con "Elige una comuna de la lista.". Sin cambios de esquema SQL, de RPC ni de dependencias; las solicitudes ya guardadas con texto libre no se tocan.
- **Decision:** el flujo de **urgencia** (`emergency-wizard.tsx`, "Donde te encuentras?") NO se cambio a proposito: es una descripcion libre de hasta 180 caracteres, solo funciona en demo y hoy su matching no usa la comuna; exigir region + comuna agrega pasos justo donde importa la rapidez. Reevaluar cuando la urgencia se habilite de verdad.
- **Verificado:** `eslint`, `tsc` limpios; vitest **627 PASS / 8 omitidos** (tests nuevos: `CommuneSelect`, el formulario de solicitud sin y con comuna, y el esquema); registro real de un cliente en el Supabase local + solicitud creada desde el navegador: quedo `location_label = Nunoa` (con tilde), status `submitted`; auditor de UI en `/solicitar` OK en los 4 casos tema x viewport. Los datos de prueba se borraron.
- **NO VERIFICADO / limites:** el cruce completo con un tecnico aprobado (que esa solicitud aparezca en sus oportunidades) no se probo de punta a punta; solo se verifico que el nombre guardado es el oficial. La lista de comunas sigue pendiente de revision contra la fuente oficial (SUBDERE). El buscador publico `/tecnicos` ("buscar por problema, especialista o comuna") sigue siendo texto libre.

## Pedir un servicio sin cuenta: la cuenta se pide al enviar (2026-11-20, rama `feat/request-without-account`, apilada sobre `feat/customer-commune-selector` / PR #20)

- **Pedido del owner:** como 2x3.cl, ver y empezar un servicio sin estar logueado. Aprobado por el owner ("tienes mi aprobacion para todo lo que me dijiste").
- **Que cambia:** `/solicitar` ya no redirige al login: cualquiera ve y llena el formulario (tecnicos y admin siguen yendo a `/perfil`). Al enviar sin sesion (boton "Continuar y enviar") se guarda un **borrador en este dispositivo** y se lleva a `/login?continuar=%2Fsolicitar`; al volver, el formulario lo restaura con el aviso "Recuperamos tu borrador". Si la sesion expira justo al enviar, pasa lo mismo.
- **Sin cambios de servidor, esquema ni autenticacion:** la accion `submitServiceRequest` sigue exigiendo cliente con sesion (rechaza sin sesion y a otros roles); no se guarda nada en la base hasta que hay cuenta.
- **Borrador (`src/components/service-requests/request-draft.ts`):** `localStorage` (clave `fixo.service-request-draft.v1`), vence a las 24 h, se borra al registrar la solicitud. **Guarda solo la parte publica** (titulo, rubro, descripcion, comuna, fecha y horario). **Nunca guarda direccion, referencia ni informacion privada**: se reingresan. Elegido localStorage (no sessionStorage) porque el correo de confirmacion de una cuenta nueva abre otra pestana.
- **Precarga desde las paginas de servicio:** "Solicitar este servicio" lleva a `/solicitar?rubro=<slug>[&comuna=<slug>]` con rubro y comuna elegidos (valores invalidos se ignoran).
- **Ajuste de `CommuneSelect`:** la region sigue a la comuna cuando esta llega despues del montaje (borrador/precarga).
- **Verificado:** `tsc` y `eslint` limpios; vitest **641 PASS / 8 omitidos** (nuevos: borrador, flujo de visitante, precarga); navegador real (modo demo): servicio+comuna -> `/solicitar` precargado -> "Continuar y enviar" -> `/login?continuar=%2Fsolicitar` -> al volver, borrador restaurado; auditor de UI OK en `/solicitar` y `/servicios`.
- **NO verificado / limites:** (1) el ciclo completo con cuenta nueva y correo de confirmacion contra Supabase local (Docker estaba apagado). (2) Tras crear cuenta y confirmar, el usuario entra por `/login` y debe volver a `/solicitar` (el registro no arrastra `continuar`); el borrador sigue ahi hasta 24 h. (3) El borrador es por dispositivo y navegador; en equipo compartido queda visible hasta vencer o enviarse. (4) El flujo de urgencia (`/urgencia`) no cambia.

## Guia de auditoria para Codex: que commits revisar y que ignorar (2026-11-20, rama `feat/request-without-account`)

**Por que existe:** una revision de Codex solo vio `git diff` del arbol local (`docs/ai/PLAN.md` y `next-env.d.ts`) y no pudo auditar nada, porque el trabajo ya esta commiteado. Para auditar hay que dar un commit, PR o rango; aqui estan.

**No es parte del trabajo de Claude (no revisar como tal, nunca se commitea):**
- `docs/ai/PLAN.md` modificado: es el Sprint 06 puesto por el owner/Codex. Claude no lo toca.
- `next-env.d.ts`: lo regenera `next dev`; apunta a `.next-dev` porque `next.config.ts` usa `distDir` distinto en desarrollo. No es un error.
- `AGENTS.md` y `CLAUDE.md`: sin seguimiento, ajenos.

**Trabajo de producto a auditar (todo sobre `main`; el rango se pide con `git diff <base>..<cabeza>`):**

| PR | Que es | Estado | Commit / rango |
|---|---|---|---|
| #17 | Region y comunas del tecnico | mergeado | `7d56108` |
| #18 | Entorno local, puertos 573xx y script de admin local | mergeado | `597e074` |
| #19 | Catalogo publico de servicios (`/servicios`) | mergeado | commit `fb191c1`, merge `6188f93` |
| #20 | Cliente elige la comuna de la lista | abierto | `main..feat/customer-commune-selector` (commit `48daa98`) |
| #21 | Pedir sin cuenta (borrador en el dispositivo) | abierto, apilado sobre #20 | `feat/customer-commune-selector..feat/request-without-account` (commit `6b52b8b`) |

Comandos utiles: `git show fb191c1 --stat`, `git diff main..feat/customer-commune-selector`, `git diff feat/customer-commune-selector..feat/request-without-account`, `gh pr diff 20`, `gh pr diff 21`.

**Que mirar con atencion (riesgos conocidos):**
1. **#21, privacidad del borrador:** `src/components/service-requests/request-draft.ts` guarda en `localStorage` solo campos publicos y nunca direccion, referencia ni informacion privada (hay un test). Revisar que ningun otro lugar escriba datos del formulario en el navegador.
2. **#21, autenticacion:** no cambia `submitServiceRequest` ni la sesion; sigue exigiendo cliente con sesion en el servidor. Revisar que `src/app/solicitar/page.tsx` no exponga nada nuevo a un visitante (solo categorias, publicas) y que tecnicos/admin sigan redirigidos a `/perfil`.
3. **#20, datos:** `serviceRequestInputSchema.locationLabel` pasa a `communeSchema` (comuna oficial, canonicalizada). Las solicitudes antiguas con texto libre no se migran. Lista de 346 comunas transcrita de memoria: pendiente de verificar contra SUBDERE.
4. **#19, comportamiento:** el filtro `city` de `matchesClientFilters` pasa de "contiene" a comuna exacta. El sitemap (`src/app/sitemap.ts`) usa `brand.url`: confirmar que es el dominio de produccion. Las paginas publicas no prometen pagos ni contratacion.
5. **#18, seguridad local:** el script `scripts/dev/create-local-admin.mjs` solo opera si la API y el contenedor son el mismo stack local; la contrasena no se imprime ni se guarda.

**Ya verificado en cada PR:** `tsc`, `eslint`, vitest (641 PASS / 8 omitidos en #21), auditor de UI (`npm run ui:audit`) y CI (`application`, `database`, `ui-audit`). Cada PR tiene su seccion de HANDOFF con lo NO verificado.

**Ramas locales sin subir:** `design/customer-nav` (PR #16, abierto, sin mergear) y `design/profile-in-shell` (perfil dentro del panel de cada rol y cambio de contrasena, apilada sobre la anterior). Aun sin PR propio ni revision.

## Correcciones a la revision de Codex sobre "pedir sin cuenta" (2026-11-20, rama `feat/request-without-account`, PR #21)

Codex reviso el PR #21 y dejo 3 hallazgos. Estado de cada uno:

1. **MEDIO, perdida del formulario si falla el almacenamiento: corregido.** `saveDraft` ahora devuelve `true/false` y relee lo guardado (algunos navegadores aceptan la escritura y no conservan nada). Si falla, el formulario **no navega**: se queda en pantalla con el aviso "No pudimos guardar tu borrador" y el boton "Ingresar de todos modos" (el usuario decide, sabiendo que tendra que reescribir). Tests: `setItem` que lanza, escritura que no se conserva, y el flujo del formulario con `Storage.prototype.setItem` fallando.
2. **MEDIO, el registro no conserva la continuacion: resuelto con otro mecanismo, NO con `continuar` en el registro.** El borrador ya sobrevive en el navegador; ahora el panel del cliente (`/cliente`, donde aterriza el enlace de confirmacion del correo) muestra el aviso "Tienes una solicitud sin enviar" con "Retomar solicitud" (-> `/solicitar`, que restaura el borrador) y "Descartar borrador" (`resume-request-banner.tsx`, con tests). **Decision y por que:** pasar `continuar` por `emailRedirectTo` obligaria a que el enlace de Supabase coincida con la lista de URLs permitidas incluyendo el parametro; si no coincide, Supabase cae al `site_url` y se rompe la confirmacion de TODAS las cuentas nuevas. Eso toca autenticacion y configuracion de Supabase (local y remota) y no pude validarlo (Docker apagado), asi que no lo hice. Si el owner prefiere la continuacion exacta, hay que (a) agregar el destino a `additional_redirect_urls`, (b) validarlo con `safeContinuation` en `/api/auth` y en `confirmAuthLink`, y (c) probar el ciclo real con una cuenta nueva.
3. **BAJO, el estado vacio perdia servicio y comuna: corregido.** `ServiceListing` recibe `requestHref`; las paginas de rubro y de rubro+comuna pasan el mismo destino que el boton superior. Test de ambos enlaces y del valor por defecto.

- **Verificado:** `tsc` y `eslint` limpios; vitest **647 PASS / 8 omitidos**.
- **NO verificado:** el ciclo completo con una cuenta nueva y correo de confirmacion contra Supabase (Docker apagado); en particular, que tras confirmar el correo el usuario aterrice en `/cliente` y vea el aviso. El comportamiento del aviso solo esta probado con tests de componente.

## Menu unico del cliente, sin anclas muertas, y direccion del carne entera (2026-11-20, rama `design/customer-nav`, PR #16)

- **Origen:** `docs/ai/ROLE-PAGES-PLAN.md`, items C1, C2 y C5 (ya marcados hechos en el plan). Sin decisiones de producto pendientes.
- **C1, tres menus distintos para el cliente:** ahora hay UNA definicion, `customerNavigation` en `src/features/customer/customer-navigation.ts` (Mis solicitudes `/cliente`, Mis trabajos `/cliente/trabajos`, Mi perfil `/perfil`), usada por el panel (`/cliente`), el detalle de solicitud (`/cliente/solicitudes/[id]`) y los trabajos (`job-shell.tsx`). Test del contenido y orden del menu.
- **C2, enlace roto `/cliente#pagos`:** desaparece con la unificacion (el menu del detalle apuntaba a un ancla que no existe; tambien se va `/cliente#solicitudes` como entrada de menu).
- **C5, direccion del carne partida en dos lineas** (cosmetico): el pie de `credential-card.tsx` usa `flex-wrap` con `items-end`, de modo que la direccion no se corta a media palabra.
- **Integracion con `main`:** se actualizo la rama con `main` (PR #19, #20 y #21) sin conflictos; en `/cliente` conviven el menu unico y el aviso "Tienes una solicitud sin enviar" del PR #21.
- **Verificado:** `tsc` y `eslint` limpios; vitest **648 PASS / 8 omitidos** tras la actualizacion; CI del PR (`application`, `database`, `ui-audit`) en verde antes de actualizar la rama; el auditor de UI cubre las paginas del cliente.
- **NO verificado / limites:** no se miraron las paginas del cliente con datos reales (solo demo y auditor); el CI debe volver a pasar tras la actualizacion con `main`. Quedan del plan C3, C4 y C6 (necesitan decisiones o cambios de esquema) y el resto de roles.

## Cuenta dentro del panel del rol y cambio de contrasena (2026-11-20, rama `design/profile-in-shell`)

- **X1, `/perfil` fuera del panel:** la pagina de cuenta ahora se muestra dentro del shell de cada rol (cliente, tecnico, moderador/superadmin) en vez de como pagina suelta (`src/app/perfil/page.tsx`, commit `fde2ab3`).
- **X2, cambio de contrasena** (commit `21604ca`): formulario con contrasena actual + nueva + repetir (`change-password-form.tsx`) y server action `changePasswordAction` (`src/app/perfil/password-actions.ts`). Verifica la actual con `signInWithPassword` antes de `updateUser`, exige que la nueva cumpla `newPasswordSchema`, sea distinta de la actual y coincida, y despues revoca las OTRAS sesiones (`signOut({scope:"others"})`). No devuelve ni registra secretos. En modo demo responde que no esta disponible.
- **Sin cambios de esquema, dependencias ni API publica.** Auditor de UI: se agrego la ruta correspondiente en `scripts/ui/audit-ui.mjs`.
- **Integracion con `main`:** la rama se actualizo con `main` (incluye PR #16) sin conflictos.
- **Verificado:** `tsc` y `eslint` limpios; vitest **664 PASS / 8 omitidos**; tests del formulario y de la action (credencial incorrecta, misma contrasena, no coincide, demo, fallo de revocacion).
- **NO verificado / limites:** el cambio de contrasena no se probo contra Supabase local real (Docker apagado); `signInWithPassword` dentro de la action puede contar contra los limites de intentos de Auth (revisar en el proyecto real); el CI debe pasar en el PR.

## Detalle de solicitud del cliente en el design system (2026-11-22, rama `design/request-detail`)

- **C4, detalle sin migrar:** `/cliente/solicitudes/[id]` usa ahora `PageHeader` (un solo h1 con la descripcion), secciones con el mismo titulo que `/cliente` (`text-lg font-semibold`) y el titulo de cada cotizacion como h3 bajo "Cotizaciones recibidas" (antes saltaba de nivel). El estado y la comuna quedan en una linea bajo el titulo. Sin cambios de logica, datos, esquema ni dependencias.
- **Auditor de UI:** se agrego `/cliente/solicitudes/req-02` (solicitud demo con varias cotizaciones). Resultado local: OK en claro/oscuro y movil/escritorio (390 y 1280 px).
- **Plan de paginas por rol:** se marcan hechos X1, X2 y A3 (PR #22) y C4.
- **Verificado:** `tsc` y `eslint` limpios; el auditor pasa en las 4 combinaciones.
- **NO verificado / limites:** solo con datos demo; el detalle con solicitud real (fotos, datos privados, trabajo adjudicado, cotizaciones aceptadas) necesita el stack local de Supabase (Docker estaba apagado). El CI debe pasar en el PR.

## Perfil del tecnico con verificacion y documentos (2026-11-22, rama `design/technician-profile`)

- **T3, el perfil no mostraba documentos ni verificaciones:** `/tecnico/perfil` ahora incluye "Verificacion y documentos" (`verification-summary.tsx`): estado de la postulacion, la observacion de administracion si pide mas antecedentes, y cada documento vigente con su inspeccion y revision. Es solo lectura: subir o reemplazar documentos sigue en "Mi postulacion". No ofrece descarga (eso sigue en la postulacion, solo para documentos inspeccionados).
- **T5, recorrido duplicado (parcial):** la pagina usa `PageHeader` y dice donde editar cada cosa (datos profesionales en Mi postulacion, contacto en Editar mi cuenta); el enlace "Ver perfil publico" pasa al encabezado. NO se fusionaron las tres paginas ni se cambio el menu: eso es una decision de producto, por eso T5 queda abierto en el plan.
- **Sin cambios de esquema, dependencias ni API.** Lee la postulacion con el servicio existente (`loadProfessionalApplication`); si no esta disponible (modo demo, falla de base de datos) el resumen simplemente no se muestra y el resto de la pagina funciona.
- **Verificado:** `tsc` y `eslint` limpios; 2 tests nuevos del resumen; auditor de UI OK en `/tecnico/perfil` (claro/oscuro, movil/escritorio).
- **NO verificado / limites:** el resumen con una postulacion real (documentos, observacion) no se vio en navegador: en modo demo no se muestra y Docker estaba apagado. El CI debe pasar en el PR.

## Correcciones a la revision de Codex sobre el perfil del tecnico (2026-11-22, rama `design/technician-profile`)

- **Hallazgo MEDIO (integracion sin probar):** el resumen ahora se probo contra el Supabase local real (stack `fixo`, puertos 57321/57322, `NEXT_PUBLIC_DEMO_MODE=false`, `FIXO_APP_URL` apuntando al puerto del servidor de prueba) con un tecnico SINTETICO (`t3-*@local.invalid`, creado por la API admin; 3 corridas de prueba. La API `deleteUser` no los borra porque `private.professional_events` (auditoria) los referencia sin cascada, asi que se limpiaron por SQL en la base LOCAL, incluidos sus eventos; quedan 0). Con sesion iniciada en el navegador real, `/tecnico/perfil` mostro: seccion "Verificacion y documentos", estado "Requiere antecedentes", la observacion de administracion, el documento Identidad ("Inspeccionado · Aprobado"), el Certificado ("En cuarentena · Pendiente"), y NO mostro el documento reemplazado. Con la funcion `professional_application` renombrada temporalmente (se restauro), la pagina muestra el aviso "No pudimos cargar tu verificacion" y el resto de la pagina sigue funcionando.
- **Cambio de comportamiento:** antes cualquier error de carga ocultaba la seccion en silencio; ahora se muestra un aviso (`Alert` de advertencia) salvo en modo demo, donde no hay base de datos y la seccion simplemente no se muestra.
- **Hallazgo BAJO (tests):** `verification-summary.test.tsx` ahora comprueba, dentro de cada documento, las etiquetas de inspeccion (Inspeccionado, En cuarentena, Contenido rechazado) y de revision (Aprobado, Pendiente, Rechazado). 3 tests.
- **Observacion encontrada durante la prueba (ya existia, no se cambio):** `findByUserId` usa `technician_categories!inner`, asi que un tecnico recien registrado SIN ningun rubro guardado ve "Perfil tecnico no disponible" en `/tecnico/perfil` (y la seccion de verificacion no aparece). Tambien: insertar una categoria reinicia la postulacion a borrador (comportamiento esperado de "antecedentes modificados"). Queda como decision: mostrar el perfil aunque no haya rubros.
- **NO verificado:** la prueba uso datos insertados por SQL (no la subida real de documentos por la UI, que ya cubre `scripts/test-professional-browser.mjs` contra el proyecto remoto de validacion, no ejecutado aqui); el script de prueba es temporal y no se agrego al repositorio.

## Perfil profesional del tecnico en una sola pagina (2026-11-22, rama `design/technician-profile-merge`)

Decision del owner: que el perfil se vea aunque no haya rubros, y fusionar si es mas simple. Evaluacion y resultado:

- **Por que fusionar:** el tecnico tenia el mismo dato en TRES lugares: `/perfil` (contacto + un editor profesional para borradores), `/tecnico/postulacion` (formulario completo: antecedentes, documentos, consentimiento, envio, historial) y `/tecnico/perfil` (solo lectura). El formulario de postulacion ya muestra estado, observacion del equipo, documentos y historial, de modo que el resumen de solo lectura del PR #24 era redundante.
- **Resultado:** `/tecnico/perfil` ("Mi perfil profesional") ES ahora la pagina de la postulacion (estado, observaciones, datos editables mientras la revision lo permite, documentos, envio, historial). `/tecnico/postulacion` redirige (permanente) a `/tecnico/perfil`. El menu pierde "Mi postulacion". `/perfil` queda solo con contacto y contrasena, y enlaza a "Mi perfil profesional" (se quita su editor profesional duplicado; la RPC `update_my_profile` y su parametro `professional` no se tocan, la UI envia `null`).
- **Sin rubros:** la pagina lee la postulacion por `professional_application` (no por `findByUserId`, que exigia al menos un rubro), asi que un tecnico recien registrado ve su formulario y puede elegir rubros. El enlace "Ver perfil publico" aparece solo si esta publicado.
- **Se elimina** `verification-summary.tsx` y su test (PR #24), por redundante. `error.tsx`/`loading.tsx` pasan a `/tecnico/perfil` con el texto "perfil profesional". El auditor deja `/tecnico/postulacion` (ahora redirige) y espera el estado de error en `/tecnico/perfil` en modo demo. `scripts/test-professional-browser.mjs` (manual, remoto) usa la ruta y el titulo nuevos.
- **Sin cambios de esquema, dependencias ni API publica.** Cambios de rutas visibles al usuario: ver arriba.
- **Verificado:** `tsc` y `eslint` limpios; vitest 664 PASS / 8 omitidos; auditor OK en `/tecnico/perfil` y `/perfil`. Probado en navegador real contra el Supabase local (tecnico sintetico): sin rubros se ve el formulario y el estado Borrador; `/tecnico/postulacion` redirige; el menu ya no tiene "Mi postulacion"; `/perfil` muestra solo contacto; con rubro, observacion y documento se ven; y guardar un cambio desde la pagina persiste en BD ("Borrador guardado"). Los usuarios sinteticos y sus eventos se borraron de la base local (0 restos).
- **NO verificado / limites:** no se ejecuto la subida real de documentos ni el envio a revision por la UI; en modo demo `/tecnico/perfil` solo muestra el estado de error (como ya pasaba con la postulacion); el CI debe pasar en el PR.

## Preparacion del MVP para invitar tecnicos (2026-11-25, rama `launch/mvp-readiness`)

Pedido del owner: antes de enviar invitaciones por WhatsApp, tener en produccion una version MVP. Decisiones del owner: Zoho para casillas, Resend para correos automaticos; seguir la recomendacion (primera tanda se registra y completa perfil; inspeccion de documentos desde su equipo, sin servidor por ahora). Tiene acceso a Supabase y Cloudflare. **Nada remoto se modifico ni desplego.**

Fuera del alcance del `PLAN.md` actual (Sprint 06 documenta; no autoriza recursos remotos): publicar, configurar DNS/Auth/SMTP y migrar siguen requiriendo autorizacion especifica.

### Estado observado (solo lectura, 25-11)
- `www.soyfixo.cl` sirve el despliegue `dpl_6iKVzhNq9JRrC1J4KhdbqTfGjfqU` (12-11, referencia de rollback): marca "Fixo" en `/registro/tecnico` y `/servicios` responde 404.
- No se observaron registros MX ni TXT en `soyfixo.cl`.
- En Vercel (Production) existen los nombres de las variables que el codigo actual necesita; `FIXO_INVITATIONS_ENABLED` y `FIXO_TRUSTED_IP_HEADER` no estan definidas (la segunda solo afecta pagos). No se leyeron valores.
- Migraciones locales: 14 (ultima `20261112120000`), el mismo numero que el inventario de produccion del 13-11. Reconfirmar antes de publicar.
- La conexion MCP de Supabase de esta sesion no incluye el proyecto Fixo: Auth, SMTP, administradores y requisitos de produccion estan SIN VERIFICAR.

### Entregado en la rama
- `docs/production/MAIL_SETUP_GUIDE.md`: Zoho, Resend, DMARC, Supabase Auth, consultas de solo lectura y prueba completa. NOT TESTED.
- `supabase/templates/*.html` y asuntos en `supabase/config.toml`: marca SoyFixo y color turquesa (decian "fixo"). En produccion hay que pegarlas a mano en el panel.
- `scripts/inspection-worker.mjs`: opcion nueva `--drain` (procesa la cola y termina). `--once` y el modo continuo no cambian.
- `scripts/ops/inspeccionar-documentos.ps1` y `docs/production/LOCAL_INSPECTION_GUIDE.md`: ejecucion manual en Windows; configuracion y clave fuera del repositorio; no toma documentos de la cola si faltan firmas o tienen mas de 47 h.
- `docs/production/LEGAL_DRAFTS.md`: borradores de privacidad y terminos, SIN aprobar y NO publicados en la web.

### Verificado / NO verificado
- Verificado: sintaxis del worker; con un proyecto inexistente `--drain` termina con codigo 1 sin repetir; el script de PowerShell 5.1 corta con mensaje claro ante falta de configuracion, de variables, de firmas y firmas vencidas, y `-SoloComprobar` no procesa nada (con binarios falsos).
- NO verificado: inspeccion real (ClamAV no esta instalado), `--drain` con cola real, envio de correo, plantillas en un cliente de correo.

### Pendientes antes de invitar
1. Correo, DNS y Auth segun la guia (owner).
2. Datos del responsable y aprobacion legal; publicar los textos. La ley 21.719 tenia vigencia 2026-12-01; fuentes secundarias informan postergacion despachada por el Congreso sin confirmar publicacion: verificar.
3. La version de terminos esta fija en la base (`'2026-11-08'` en `handle_new_user`): publicar textos nuevos requiere una migracion (autorizacion del owner).
4. Definir eliminacion de cuentas (`professional_events` impide borrado en cascada).
5. Respaldo de produccion antes de publicar; copia fuera del equipo. Vercel Hobby no admite uso comercial.
6. Publicar `main` (autorizacion), humo y prueba completa con correo externo.

## Despliegue de produccion de `main` en Vercel (2026-11-25, autorizado por el owner: "hagamos deploy en vercel tambien")

- **Publicado:** `main` en `c5919cd`, con Vercel CLI 50.27.1 desde un worktree limpio (sin archivos locales ni `.env*.local`), `vercel deploy --prod -m gitSha=...`.
- **Despliegue nuevo:** `dpl_GUqHTCfjV8qFM5FxP7YHeSUFMHeU` (`fixo-marketplace-2zvo7oonf-...`), Ready, alias `www.soyfixo.cl`.
- **Rollback:** despliegue anterior `dpl_6iKVzhNq9JRrC1J4KhdbqTfGjfqU` (12-11). Solo aplicacion: no hubo cambios de base, variables ni DNS.
- **Precondiciones:** `application` y `database` verdes en `main` para `c5919cd`; PR #25 con los seis checks verdes; sin commits en `supabase/migrations` desde el despliegue anterior. NO se consultaron las migraciones aplicadas en produccion (sin acceso al proyecto desde esta sesion) y NO se hizo respaldo previo (cambio solo de aplicacion).
- **Humo (solo lectura, sin crear datos):** 200 en `/`, `/servicios`, rubro y comuna, `/tecnicos`, `/registro`, `/registro/tecnico`, `/login`, `/recuperar-contrasena`, `/privacidad`, `/terminos`, `/solicitar`, `/como-funciona`, `/sitemap.xml`; `/design` 404; `/cliente`, `/tecnico`, `/tecnico/perfil`, `/tecnico/postulacion`, `/perfil`, `/admin` redirigen (307) a `/login`, tambien con cookie falsa; apex 308 a `www`; login con credencial inexistente responde el error de credenciales (400), y con origen ajeno 403; confirmacion de Flow 503 con token invalido (interruptor apagado) y retorno 303. Sin modo demostracion.
- **NO verificado en produccion:** registro real, correo de confirmacion, sesion iniciada, subida de documentos, panel admin, salud del worker de Flow (`payment_worker_health()`), prueba de navegador completa.
- **Estado para invitar:** NO listo. Faltan correo/SMTP/Auth, textos legales (la web aun muestra "Version de desarrollo"), administrador y requisitos verificados, inspeccion de documentos y la prueba completa. El registro publico ya esta abierto en la web (tambien lo estaba antes).

## Carga de requisitos por rubro: masiva y desde Excel (2026-11-29, autorizada por el owner: "Si, vamos con la A, autorizo las dependencias, carpeta SoyFixo")

- **Fuera de `PLAN.md`** (no se modifico). Rama `admin/requirements-import`; commit, push y PR autorizados por el owner ("Haz push y PR de esta rama"). Sin merge ni deploy.
- **Que hace:** en `/admin/requisitos` (superadmin) el formulario permite elegir varios o todos los rubros; nueva carga `.xlsx` con ejemplo descargable (`/api/admin/requirements-template`), vista previa (nuevos / cambian / sin cambios), errores por fila y guardado solo tras motivo y confirmacion. No elimina requisitos. "Todos" se expande; una fila de rubro con la misma clave la reemplaza. Maximo 200 filas y 512 KB.
- **Sin cambios de base:** usa `admin_version_requirement` (no crea version si nada cambio). El guardado NO es atomico: si falla a mitad informa cuantos quedaron y se puede repetir.
- **Dependencias nuevas (versiones exactas):** `read-excel-file@9.3.20`, `write-excel-file@4.1.1`; `npm audit`: 0 vulnerabilidades.
- **Cambio interno:** `versionProfessionalRequirement` se reemplazo por `applyRequirements` (`src/app/admin/requisitos/actions.ts`).
- **Plantilla en Drive:** "SoyFixo - Requisitos por rubro", carpeta SoyFixo del owner. Editarla no cambia la web.
- **Pruebas:** `tsc`, `lint`, `build` y `npm test` (683 pasan, 8 omitidas). Navegador contra Supabase LOCAL (Edge, `next dev --turbopack` por falta de memoria): descarga, vista previa sin guardar, 16 guardados, segunda carga sin cambios, errores, archivo falso rechazado, formulario a 8 rubros, anonimo 404, movil sin desborde. Datos sinteticos y cuentas temporales eliminados.
- **No verificado:** `scripts/test-professional-browser.mjs`, auditor UI, lectura de un `.xlsx` exportado por Google Sheets o guardado por Excel, funcionamiento en Vercel.
- **Produccion (consultas del owner, 29-11):** 14 migraciones (ultima 20261112120000), 3 superadmin (uno es la cuenta sintetica del Sprint 05, pendiente confirmar suspendida y vetada), NINGUN requisito configurado: sin ellos los tecnicos no pueden subir documentos ni enviar la postulacion.

## Merge del PR #27 y despliegue de produccion (2026-11-29, autorizado por el owner: "Dale con el Merge PR 27 y despliega")

- **Merge:** PR #27 en `main` como `9923ac0`; los seis checks del PR en verde. En `main`, `application` y `database` verdes antes de desplegar (`ui-audit` de `main` aun corria).
- **Despliegue:** `dpl_avLJ9gvxAbxuPBn8yu2hWDRCvvyD` (`fixo-marketplace-95str2ul5-...`), Ready, alias `www.soyfixo.cl`. Vercel CLI 50.27.1 desde un worktree limpio, `vercel deploy --prod --yes -m gitSha=...`.
- **Rollback:** despliegue anterior `dpl_GUqHTCfjV8qFM5FxP7YHeSUFMHeU`. Solo aplicacion: sin cambios de base, variables ni DNS; sin respaldo previo.
- **Humo (solo lectura):** 200 en paginas publicas; `/design` 404; privadas, incluida `/admin/requisitos`, 307; `/api/admin/requirements-template` sin sesion 404.
- **Correo en produccion:** el owner configuro Zoho, Resend y SMTP en Supabase, agrego DMARC (verificado por DNS) e informo que el registro envia el correo. No informados: recuperacion de contrasena y cabeceras SPF/DKIM/DMARC.
- **NO verificado en produccion:** descarga del ejemplo y carga con sesion de superadmin, lectura del `.xlsx` exportado por Google Sheets. Los requisitos por rubro siguen sin configurar hasta que el owner haga la carga.
- **Posterior (owner, 29-11):** cargo los requisitos en produccion; su consulta muestra identidad (internal, obligatorio) y respaldo (optional), cada uno en 8 rubros. No indico el metodo usado.

## Vista de documentos en la revision y inspeccion automatica (2026-12-02, autorizadas por el owner: "Si dale, ahora tambien si podemos hacer que se ejecute el tema del clamav automaticamente")

- **Fuera de `PLAN.md`** (no se modifico). Rama `admin/document-preview`; push, PR, merge y despliegue requieren autorizacion.
- **Vista en pantalla:** `GET /api/technician-documents/[id]?vista=1` entrega inline un PNG, JPEG o PDF YA inspeccionado como limpio y vigente (mismos permisos y condiciones que la descarga). La respuesta inline usa `script-src 'none'`, `form-action 'none'`, `frame-ancestors 'self'` y `X-Frame-Options: SAMEORIGIN`, sin `sandbox` (que impide el visor de PDF). Sin `?vista=1` o con tipo desconocido sigue siendo descarga con `sandbox`. Nuevo `DocumentPreview` en `/admin/postulaciones/[id]` (boton "Ver documento", carga bajo demanda, enlace a pestana nueva); el esquema de la postulacion incorpora `detected_mime`.
- **Inspeccion automatica:** `inspeccionar-documentos.ps1 -Programado` (registro en `%USERPROFILE%\.soyfixo\inspeccion.log`, exclusion mutua, consulta de firmas como maximo cada 6 h) y nuevo `programar-inspeccion.ps1` (tarea de Windows "SoyFixo - Inspeccion de documentos", cada 10 min, usuario actual, sesion abierta, sin administrador, `conhost --headless`). Solo funciona con el equipo encendido y la sesion abierta; no avisa fallos. Guia actualizada.
- **Estado real:** la tarea quedo REGISTRADA en el equipo del owner el 2-12 (prueba de arranque: resultado 0, `queue_empty`) y apunta al repositorio local: no cambiar de rama sin el parametro `-Programado` disponible hasta que el PR este en `main`.
- **Primera inspeccion real (2-12):** un documento ficticio de la prueba completa quedo `clean`, cola vacia, firmas al dia (daily 28199, main 63).
- **Respaldo de produccion (2-12):** `pg_dump` de solo lectura con el CLI de Supabase en `%USERPROFILE%\.soyfixo\respaldos\2026-12-02_1118` (roles, esquema, datos, datos de auth, SHA256SUMS). Sin copia externa aun, restauracion NO probada; no incluye almacenamiento, configuracion del panel, secretos ni cron. Una orden `--dry-run` imprimio una contrasena temporal del rol de login del CLI; no se guardo.
- **Correo:** Site URL de Supabase corregida por el owner (los enlaces apuntaban a localhost); el correo de confirmacion ya funciona.
- **Pruebas:** `tsc`, `lint`, `build` y `npm test` (695 pasan, 8 omitidas). NO se probo en navegador: el equipo se quedo sin memoria durante la prueba local y se descarto. Verificado solo con pruebas de la ruta (cabeceras, tipos, 404 en cuarentena/no vigente/sin acceso) y del componente. El visor de PDF debe confirmarlo el owner en navegador con sesion.


## Despliegue PR #28 (2026-12-03)

- Merge `179319d` (autorizado por el owner). Antes del merge CI fallo por avisos nuevos en dependencias de desarrollo; con autorizacion se ejecuto `npm audit fix` (`cross-spawn` 7.1.2, `@typescript-eslint` 8.74.0) y ademas se subio el `override` de `minimatch` a 11.0.10 (fuera de `npm audit fix`; informado al owner). `npm audit`: 0.
- Desplegado a produccion (https://www.soyfixo.cl) desde worktree limpio. Smoke sin sesion: `/`, `/tecnicos`, `/login`, `/registro` 200; documento con `?vista=1` y plantilla de requisitos 404; `/admin/postulaciones` redirige a login.
- `main` local actualizado; tarea de inspeccion ejecutada despues: `queue_empty`.
- Pendiente: el owner confirma con sesion la vista de imagen/PDF.


## Documentos obligatorios antes de enviar y aprobar (2026-12-03, autorizado: "Si, haz las dos")

- **Origen:** en la prueba completa una postulacion quedo enviada sin el documento obligatorio; administracion no podia aprobarla y el mensaje no decia por que. Fuera de `PLAN.md`. Rama `application/required-documents`.
- **Interfaz:** `domain/technicians/review-blockers.ts`; la ficha admin lista lo que falta y desactiva solo "Aprobar y publicar"; la postulacion del tecnico lista los documentos faltantes y desactiva "Enviar postulacion".
- **Base de datos:** migracion `20261203120000_require_documents_before_submission.sql` (`submit_professional_application` exige, por cada requisito obligatorio, un documento vigente no rechazado ni inseguro; admite inspeccion pendiente). Sin cambios de tablas, firmas ni permisos. **NO aplicada en produccion**: requiere autorizacion. No afecta postulaciones ya enviadas. La interfaz funciona con o sin la migracion.
- **Verificado:** `tsc`, `lint`, `build`, `npm test`; script desechable sobre Postgres embebido con las 15 migraciones (rechaza sin documento, inseguro, rechazado y reemplazado; acepta en cuarentena; permisos intactos). Las 2 pruebas pgTAP nuevas NO se ejecutaron en local (Docker no arranco por memoria); las corre el job `database` de CI.


## PR #29 en produccion, respaldo y prueba de restauracion (2026-12-03)

- Merge `06bbf8b` y despliegue a https://www.soyfixo.cl (autorizados: "Si autorizo"). Smoke: `/`, `/tecnicos`, `/login` 200; paginas privadas redirigen.
- Respaldo previo (solo lectura): `%USERPROFILE%\.soyfixoespaldos\2026-12-03_1420`. Requiere `--remote=<ref>`.
- **Restauracion probada** en una base temporal del Postgres local (despues eliminada): 43 tablas, 15 politicas, 130 funciones; 3261 de 3263 filas. Faltaron 2 `auth.one_time_tokens` (Auth local mas antiguo). Esperados: `pg_cron` y publicacion `supabase_realtime`. El respaldo NO incluye triggers sobre `auth.users` ni politicas de `storage.objects` (estan en las migraciones), tareas cron, archivos de Storage, configuracion ni secretos. No es una prueba de recuperacion completa en un proyecto Supabase nuevo.
- Migracion `20261203120000` APLICADA en produccion tras dry-run con ese unico archivo.
- Pendiente: copia cifrada fuera del equipo; Vercel sigue en Hobby (decision del owner).
- **Decision del owner (2026-12-03):** por ahora no se contrata Vercel Pro ni se guarda copia del respaldo fuera del equipo; el respaldo queda solo en el PC. Riesgos aceptados temporalmente (condiciones de Hobby: solo uso no comercial; un solo lugar de copia). Revisar antes de invitar usuarios reales.


## "Otro" trabajo, envio que guarda y avisos de la postulacion (2026-12-03, autorizado: "Si, hazlo asi, con \"Otro\" solo informativo")

- Rama `application/other-trade-and-submit`; sin migraciones. Push, PR, merge y despliegue requieren autorizacion.
- "Especialidades" se reemplaza por la casilla "Otro" con texto libre (se guarda en `technician_specialties`; solo informativo: no cambia requisitos ni oportunidades). Perfil publico, credencial y busqueda muestran los nombres de los rubros marcados mas "Otro" (`categoryNames`, `declaredTrades`).
- "Enviar postulacion" guarda y despues envia; lista campos incompletos; el resultado aparece junto al boton usado.
- Admin: "Aprobar documento" desactivado mientras la inspeccion no este limpia.
- Verificado: `tsc`, `lint`, `build`, `npm test`; la consulta con nombres de rubros respondio 200 en Supabase local (sin filas). NO probado en navegador.
- Prueba completa del owner: el bloqueo final era "Experiencia y servicios" sin guardar.

## 2026-12-03 — PR #30 en producción y textos legales (rama legal/publish-documents, sin publicar)

PR #30 fusionado (fb08e7f) y desplegado; prueba de humo 200 en rutas principales.

Textos legales: pedido directo del propietario, fuera del alcance de docs/ai/PLAN.md (Sprint 06). El propietario confirmó que están aprobados por abogado, que los documentos internos de legales/ no van al repositorio (es público; excluidos en .git/info/exclude) y que los clientes ya están habilitados.

Hecho:
- Cinco páginas públicas (versión 2026-12-03) desde src/content/legal/documents.ts; /terminos redirige; enlaces en pie y formularios.
- Dos casillas separadas sin marcar en registro e invitación; autorización de publicación al enviar la postulación.
- Migración 20261204090000: documentos con huella, evidencia solo de versiones vigentes, sin la versión fija 2026-11-08 en cuentas nuevas e invitaciones, envío de postulación exige autorización, funciones de depuración.
- scripts/ops/depurar-datos.ps1: informa por defecto; -Ejecutar borra documentos vencidos.

Frases cambiadas respecto del texto aprobado (requieren visto bueno del abogado):
- Términos §2, privacidad §2 y §4, aviso legal y condiciones para técnicos §4: solicitudes y trabajos dejan de describirse como futuros.
- Privacidad §6: reemplazada la frase de "política propuesta"; los registros de seguridad pasan de "hasta 12 meses" a "mientras sean necesarios, con revisión periódica"; respaldos: "acceso restringido; al restaurar se vuelven a aplicar las eliminaciones".

Validación local: 720 pruebas (8 omitidas), pgTAP 312, lint, tsc y build correctos. No probado en navegador. Scripts de integración editados solo con comprobación de sintaxis. En la base local la función de invitación y una huella se aplicaron con psql; la migración completa desde cero la verifica CI. Por error una orden psql se lanzó contra el contenedor de otro proyecto local; falló en la primera instrucción sin cambios.

Pendiente / riesgos:
- Publicar: respaldo, migración y despliegue seguidos (entre ambos no se pueden enviar postulaciones). Si se publica otro día, actualizar la versión/fecha.
- Cuentas existentes no tienen evidencia nueva ni se les pide reaceptar.
- Manual: aviso de 30 días y cierre de cuentas inactivas (la herramienta solo lista), eliminación de cuentas a pedido, reaplicar eliminaciones tras restaurar (no hay registro de eliminaciones).
- No se registra el retiro de la autorización; se gestiona por correo y retiro de la publicación.
- Verificar que privacidad@ y soporte@ reciben correo y se revisan a diario (plazo de 2 días hábiles).

## 2026-12-03 — Textos legales publicados

PR #31 fusionado (533bb0d). Respaldo previo en el computador del propietario (2026-12-03_1640, sumas verificadas; restauración no probada esta vez). Migración 20261204090000 aplicada en producción y web desplegada. Prueba de humo: cinco páginas legales y rutas principales 200; /terminos redirige (meta refresh por el streaming, no HTTP 308); registro muestra las dos casillas. Sin probar en producción: registro nuevo con evidencia y envío de postulación con autorización.

## 2026-12-06 — Postulación de técnico en una sola pantalla y foto de perfil (sin publicar)

Pedido directo del propietario, fuera del alcance de docs/ai/PLAN.md (Sprint 06). Decisiones del propietario: foto opcional; las fotos no se muestran en público hasta que el abogado apruebe el texto; se mantiene la confirmación del correo.

Hecho:
- Tras confirmar el correo, el técnico llega a /tecnico/perfil: documentos (se suben al elegir el archivo), foto opcional, datos de trabajo y un solo botón "Enviar a revisión". Fotos grandes se reducen en el navegador (límite de 4 MB por la plataforma).
- Migración 20261206090000: rubro principal desde el registro (antes había que guardar para ver requisitos), tipo de documento profile_photo, register_profile_photo, columna includes_photo en private.legal_documents, funciones y política de lectura anónima solo para fotos públicas.
- Foto pública solo si: perfil público, foto vigente aprobada e inspeccionada, y autorización "publicacion" de una versión con includes_photo. Hoy ninguna versión la cubre, por lo que ninguna foto se muestra.
- Ruta /api/technician-photos/[slug]; el directorio y la tarjeta usan la foto cuando existe.

Validación local: 732 pruebas, pgTAP 325, repetición de migraciones con Postgres embebido (77), lint, tsc y build. No probado en navegador ni en producción.

Pendiente: texto propuesto para el abogado en legales/foto-perfil-propuesta.md (fuera del repositorio). Al publicar la versión nueva: migración con la autorización includes_photo=true y forma de que los técnicos ya aprobados la acepten. Aplicar la migración en producción antes de desplegar la web.

## 2026-12-06 · Logo institucional, paleta y /design-system

Pedido directo del propietario, fuera del alcance de docs/ai/PLAN.md (Sprint 06). Sin cambios de base de datos.

Hecho:
- Logo: originales en logo/ (logo-vertical.png, favicon.png). scripts/brand/build-logo-assets.mjs genera public/brand/*.png (claro y para fondo oscuro), src/app/icon.png, apple-icon.png y src/design-system/logo-assets.ts. Se elimina el icon.svg antiguo.
- Paleta: tokens de src/app/globals.css rehechos desde los colores medidos del logo (azul #012357 principal, verde #018D59 / #00D068 acento), claro y oscuro. brand.themeColor y la imagen Open Graph alineados. Pares de contraste en src/design-system/token-catalog.ts (AA 4.5:1, probados en ambos temas).
- Logo/LogoMark usan las imágenes (versión según tema; inverse siempre para fondo oscuro).
- /design-system (estática, noindex): marca, colores (leídos de globals.css), tipografía, forma/movimiento y componentes en tema claro y oscuro. Una prueba exige documentar cada token nuevo. Añadida a la auditoría de UI.
- PageHeader acepta as="h3" para mostrarse como muestra sin duplicar el h1.

Validación local: 752 pruebas, lint, tsc y build; revisión visual de portada y de la página. Auditoría de UI (CI) pendiente.

Pendiente: revisar en CI la auditoría de contraste/targets con la nueva paleta; el propietario decide si ajusta tonos.

## 2026-12-08 · Flujo del cliente: pagos Sandbox abiertos y cotización dirigida (fases A y B)

Pedido directo del propietario, fuera del alcance de docs/ai/PLAN.md (Sprint 06). Definición y métricas en docs/product/FLUJO_CLIENTE.md. Decisiones: pagos Sandbox para todos los clientes con aviso «Modo prueba»; cotización dirigida exclusiva 24 h; medición con eventos propios + panel; avisos dentro de la app.

Hecho (fase A, migración 20261208090000):
- Interruptor de plataforma private.marketplace_settings (solo superadmin, motivo obligatorio, historial append-only). Abierto: cualquier cliente activo puede pagar en Sandbox y los trabajos creados entonces exigen ese pago antes de ejecutarse, sin ventana manual. La lista sintética y la ventana piloto siguen igual. Cerrarlo no detiene trabajos ya pagados.
- /admin/configuracion: tarjeta para abrir/cerrar. Aviso «Modo prueba» para cliente, técnico y admin. Textos públicos (portada, perfil, cómo funciona, /solicitar) siguen al interruptor (lectura sin cookies, caché 60 s, si falla queda cerrado).

Hecho (fase B, migración 20261208100000):
- private.service_request_invitations y RPC marketplace_create_directed_request (solicitud + invitación en una transacción), decline_invitation, open_request, invitation, my_invitations; marketplace_eligible añade exclusividad; un trigger marca la invitación como respondida al enviar propuesta. Eventos request_directed, invitation_declined, request_opened.
- Botón «Pedir cotización a este técnico» en el perfil → /solicitar?tecnico=slug (rubros del técnico; continuación de login permitida solo con slug acotado). Panel de invitación en el detalle del cliente con «Abrir a otros técnicos». Sección «Te pidieron cotización directamente» en /tecnico/oportunidades con rechazo y motivo.

Validación local: 783 pruebas, pgTAP 369 (09 y 10 nuevos), lint, tsc y build. No probado en navegador ni en producción.

Pendiente: autorización para push/PR/merge, aplicar ambas migraciones en producción, deploy, FIXO_PAYMENTS_CREATION_ENABLED y FIXO_PAYMENTS_NOTIFICATIONS_ENABLED en Vercel y abrir el interruptor. Fases C (reseñas), D (avisos en la app) y E (/admin/metricas) por hacer. Flow Sandbox puede enviar correos a pagadores reales.

## 2026-12-08/09 · Flujo del cliente: A y B en producción; fases C, D y E

Pedido directo del propietario, fuera del alcance de docs/ai/PLAN.md (Sprint 06).

Producción (autorizado: "Si autorizo, hazlo"): PR #35 fusionado (2d433af). Respaldo previo en %USERPROFILE%\.soyfixo\respaldos\2026-12-08_1024 (sumas en SHA256SUMS). Migraciones 20261208090000 y 20261208100000 aplicadas tras dry-run. FIXO_PAYMENTS_CREATION_ENABLED y FIXO_PAYMENTS_NOTIFICATIONS_ENABLED = true en Vercel (FIXO_FLOW_MODE=sandbox). Deploy dpl_C1uB3HhWuVavHCXWh7EBbhLKSftS verificado sin data-dgst de error y promovido. El interruptor de pagos Sandbox queda para el superadmin en /admin/configuracion (requiere su sesión y motivo).

Hecho (fase C, migración 20261209090000): private.job_reviews (una por trabajo completado, 1-5 estrellas, comentario opcional, inmutable; solo moderador/superadmin la oculta con motivo). technician_metrics (rating, review_count, completed_jobs) se recalcula desde las tablas fuente, también al completar trabajos. Formulario en el detalle del trabajo; lista pública en el perfil (solo primer nombre, lectura sin cookies, caché 60 s).

Hecho (fase D, sin base): tarjeta "Pendientes" en /cliente y /tecnico (propuestas por revisar, pagos en modo prueba, fechas, términos por confirmar, invitaciones directas, trabajos por coordinar). Se calcula con la primera página de solicitudes y trabajos.

Hecho (fase E, migración 20261209100000): public.admin_marketplace_metrics(7|30|90, rubro, excluir cuentas de prueba) solo para administración; /admin/metricas con embudo, tiempos (mediana/P90), salud y montos Sandbox marcados de prueba.

Validación local: 803 pruebas, pgTAP 407 (13 archivos, reset completo), lint, tsc y build. No probado en navegador.

Producción C/D/E (autorizado: "Si autorizo"): PR #36 fusionado (4bdce7f) con CI verde. Respaldo previo en %USERPROFILE%\.soyfixo\respaldos\2026-12-08_1812 (sumas en SHA256SUMS). Migraciones 20261209090000 y 20261209100000 aplicadas tras dry-run que mostró solo esas dos. Deploy dpl_2EY1oSJVAys7YBCJFmLWJ1XD9Pdh verificado y promovido; en www las páginas públicas responden 200 sin data-dgst, el perfil muestra "Calificaciones de clientes" y /admin/metricas, /cliente y /tecnico redirigen a login sin sesión.

Pendiente: el superadmin abre el interruptor de pagos Sandbox en /admin/configuracion; luego recorrido completo en navegador con cuentas de prueba (cotización dirigida, propuesta, pago Flow de prueba, fecha, término, calificación, /admin/metricas). Flow Sandbox recibe el correo real del pagador. Los avisos de la fase D miran solo los 20 elementos más recientes.

## 2026-12-08 · Prueba de punta a punta en producción y correcciones (rama fix/journey-findings, sin publicar)

Pedido directo del propietario ("si, corrígelos"), fuera del alcance de docs/ai/PLAN.md.

Prueba en Chrome sobre www.soyfixo.cl con cuentas de prueba del propietario (él ingresó a cada cuenta y pagó en Flow Sandbox): cotización dirigida, propuesta de 25.000 CLP, aceptación, pago Sandbox de 26.250 CLP verificado, fecha propuesta y confirmada, preparar, iniciar, informar y confirmar término, calificación 5 estrellas visible en el perfil, /admin/metricas con el embudo completo. Todo funcionó.

Corregido: fechas formateadas en el servidor sin zona horaria (se veían en UTC) ahora usan America/Santiago; la página /cotizar muestra "Ya enviaste tu cotización" en vez de 404 tras enviar; la vuelta desde Flow lleva a /cliente/trabajos?pago=verificando con un aviso; el diálogo de aceptar propuesta ya no dice que los pagos no están habilitados; /servicios/[rubro] y /servicios/[rubro]/[comuna] siguen el interruptor de pagos; el desglose Q/F/T no se repite sobre el botón de pago; los avisos "Pendientes" abren el trabajo directamente cuando hay uno solo.

Validación local: 806 pruebas (con TZ=UTC), lint, tsc y build.

Pendiente: autorización para push/PR/merge y deploy. Fuera del código: el comercio en Flow Sandbox se llama "Boxea"; las cuentas de prueba usadas tienen correos reales, así que cuentan en /admin/metricas como actividad real.

## 2026-12-08 · Agente creador de políticas en /admin/agente (rama feat/admin-policy-agent, sin publicar)

Pedido directo del propietario, fuera del alcance de docs/ai/PLAN.md: "un agente para crear a otro agente". Decisiones del propietario: solo superadmin; la base inicial entra como propuestas; por ahora solo el agente creador (el agente de atención a clientes es la etapa siguiente); autoriza la dependencia @anthropic-ai/sdk y las tablas nuevas, solo en local.

Qué hace: pestaña "Agente" en el admin con un chat estilo ChatGPT/Claude (lista de conversaciones, respuesta en tiempo real) y un panel de tarjetas de políticas con filtros (propuestas, aprobadas, rechazadas). El agente usa Claude Haiku (claude-haiku-5-5, esfuerzo medium, prompt de sistema fijo con caché) con tres herramientas estrictas: proponer_politica (crea una tarjeta "propuesta"), listar_politicas y consultar_catalogo (directorio público, solo técnicos verificados). El agente nunca aprueba: aprobar, rechazar o editar lo hace el superadmin desde la tarjeta, y editar devuelve la política a "propuesta".

Base de datos (migración 20261210090000_agent_policy_builder.sql): tablas privadas agent_conversations, agent_messages (bloques de la API guardados tal cual), agent_policies y agent_policy_events (historial de solo escritura); funciones admin_agent_* solo para superadmin, con control de revisión. Límites: 40 mensajes por hora y 300 por día por superadmin, 60 propuestas pendientes, 6 llamadas al modelo y 5 propuestas por mensaje. 14 políticas base sembradas como propuestas a partir de FLUJO_CLIENTE.md y los flujos actuales.

Servidor: ruta /api/admin/agent/chat (NDJSON, solo superadmin, solo mismo origen). Se activa con FIXO_AGENT_BUILDER_ENABLED=true y ANTHROPIC_API_KEY (solo servidor); sin ellas el chat queda deshabilitado y las tarjetas siguen funcionando.

Validación local: 821 pruebas Vitest, 432 pgTAP (25 nuevas), lint, tsc y build. No se probó con la API real ni en navegador (sin clave ni cuenta superadmin local).

Pendiente: autorización para push/PR/merge, migración en producción y deploy; el propietario crea la clave en console.anthropic.com y define ANTHROPIC_API_KEY y FIXO_AGENT_BUILDER_ENABLED en Vercel. Etapa siguiente: el agente de atención que use solo las políticas aprobadas.

Producción del agente creador (autorizado: "si hagamos push y esas cosas"): PR #39 fusionado (dbe8184). El primer CI falló en database porque la restauración sintética inserta ids explícitos y mis columnas eran GENERATED ALWAYS; se cambiaron a BY DEFAULT antes de fusionar (CI verde). Respaldo previo en %USERPROFILE%\.soyfixo\respaldos\2026-12-09_0845 (sumas en SHA256SUMS). Migración 20261210090000 aplicada tras dry-run que mostró solo ese archivo. ANTHROPIC_API_KEY (sensible) y FIXO_AGENT_BUILDER_ENABLED=true cargadas en Vercel Production por el CLI desde .env.development.local, sin mostrar valores. Deploy dpl_G9K6nhntnGyC8PQLU6nxUFahioX8 promovido; /servicios 200 y /admin/agente redirige al login sin sesión.

Pendiente: probar el chat con la API real iniciando sesión como superadmin (no probado aún) y revisar las 14 políticas base. Etapa siguiente: el agente de atención con las políticas aprobadas.

## 2026-12-09 · Asistente de clientes en el inicio (rama feat/home-agent-chat, sin publicar)

Pedido directo del propietario, fuera del alcance de docs/ai/PLAN.md: reemplazar el banner del inicio por un chat con el agente, diseño ChatGPT/Claude, que responda con las políticas creadas y muestre el catálogo. Decisiones del propietario: abierto a cualquiera con límites; las conversaciones SE GUARDAN; solo políticas aprobadas.

Qué hace: con FIXO_CUSTOMER_AGENT_ENABLED=true el inicio muestra el chat (pantalla central con sugerencias; al conversar pasa a vista de mensajes con el cuadro abajo) y el resto de la portada sigue debajo. Apagado, se ve el banner de siempre. Claude Haiku (esfuerzo low, caché) con una herramienta de solo lectura, consultar_catalogo (técnicos verificados), y el prompt de sistema más las políticas aprobadas (RPC customer_chat_policies). Las respuestas enlazan solo rutas internas. Se probó en local con la API real: respondió con las políticas aprobadas y, sin política de comisión aprobada, no inventó el porcentaje.

Base de datos (migración 20261211090000_customer_agent_chat.sql): sesiones anónimas con id aleatorio, mensajes (bloques de la API), contadores de límite. Todas las funciones son solo de service_role. Retención de 30 días con purga acotada al abrir sesiones; máximo 30 mensajes por conversación. Límites en la ruta pública /api/agent/chat: por IP 40/hora (solo si hay cabecera de IP confiable), por conversación 15 cada 10 min, global 2000/día; mensaje de hasta 1000 caracteres, 4 llamadas al modelo por mensaje.

Refactor: el streaming del modelo se extrajo a services/agent/stream-model-call.ts y lo usan ambos agentes.

Validación local: 842 pruebas Vitest, 454 pgTAP (22 nuevas), lint, tsc y build. No visto en navegador (extensión desconectada).

Pendiente antes de publicar: (1) la política de privacidad debe mencionar que las conversaciones del chat se guardan 30 días (texto legal del abogado; el chat ya lo avisa); (2) FIXO_TRUSTED_IP_HEADER=x-vercel-forwarded-for en Vercel, o no hay tope por IP; (3) FIXO_CUSTOMER_AGENT_ENABLED=true en Vercel; (4) autorización para push/PR/merge, migración en producción y deploy. Sin pantalla de administración para leer las conversaciones guardadas.

Producción del asistente de clientes (autorizado: "si hazlo"): PR #43 fusionado (4f5e3ed) con application y database verdes. Respaldo previo en %USERPROFILE%\.soyfixo\respaldos\2026-12-09_1039 (sumas en SHA256SUMS). Migración 20261211090000 aplicada tras dry-run que mostró solo ese archivo. FIXO_CUSTOMER_AGENT_ENABLED=true y FIXO_TRUSTED_IP_HEADER=x-vercel-forwarded-for cargadas en Vercel Production por el CLI. Deploy dpl_723p68ZaqzVnCThozHZ1dWv5vmpn promovido. Prueba en el deployment antes de promover: el chat respondió, consultó el catálogo con datos reales (1 técnico verificado) y rechazó un intento de extraer el prompt. www.soyfixo.cl muestra el chat en el inicio.

Pendiente: texto de /privacidad sobre las conversaciones guardadas 30 días (abogado); probar el aspecto en navegador; pantalla de administración para leer conversaciones; aprobar más políticas en /admin/agente (p. ej. comisión) para que el agente las use.

## 2026-12-09 · Chat de clientes en el admin (rama feat/admin-customer-chats, sin publicar)

Pedido directo del propietario, fuera del alcance de docs/ai/PLAN.md: ver en el admin las conversaciones del asistente del inicio.

Qué hace: pestaña "Chat de clientes" (/admin/conversaciones, solo superadmin; un moderador ve un aviso). Lista las conversaciones, la más reciente primero, con el primer mensaje, la hora de Chile y la cantidad de mensajes; al elegir una se lee completa en formato chat, marcando cuándo el agente consultó el catálogo. Se actualiza sola cada 20 s mientras la pestaña está visible, con botón "Actualizar" y "Cargar más". Las conversaciones son anónimas y se conservan 30 días.

Base de datos (migración 20261212090000_admin_customer_chats.sql): dos funciones de solo lectura, admin_customer_chat_sessions (paginada, omite sesiones sin mensaje del visitante, vista previa de 160 caracteres) y admin_customer_chat_messages; ambas exigen superadmin. Las tablas siguen sin lectura directa para cualquier rol.

Validación local: 852 pruebas Vitest, pgTAP (13 nuevas), lint, tsc y build. No visto en navegador (extensión desconectada).

Pendiente: autorización para push/PR/merge, migración en producción y deploy.

Producción del chat de clientes en el admin (autorizado: "Si hazlo"): PR #45 fusionado (676369f) con application y database verdes. Respaldo previo en %USERPROFILE%\.soyfixo\respaldos\2026-12-09_1819 (sumas en SHA256SUMS). Migración 20261212090000 aplicada tras dry-run que mostró solo ese archivo. Deploy promovido; /, /servicios 200 y /admin/conversaciones redirige al login sin sesión. No visto con sesión de superadmin en navegador.

## 2026-12-09 · Chat de clientes: quién pregunta y acentos (rama feat/chat-user-identity, sin publicar)

Pedido directo del propietario. 1) Acentos como "?" en /admin/conversaciones: no era un error de la pantalla; 3 mensajes de prueba míos, enviados con curl desde Windows a producción, se guardaron con bytes no UTF-8 (U+FFFD). Los mensajes reales de la interfaz están bien. Ahora la ruta pública rechaza con 400 cualquier mensaje con U+FFFD. Esas conversaciones de prueba siguen en producción hasta que se borren (autorización pendiente) o venzan a los 30 días. 2) Si el visitante tiene sesión iniciada, la conversación queda asociada a su cuenta y el admin ve nombre, correo y rol (lista y cabecera); sin sesión se marca "Visitante anónimo". El modelo no recibe esos datos.

Base de datos (migración 20261212100000_customer_chat_visitor.sql): columna user_id en las sesiones, función customer_chat_link_visitor (solo service_role; se asocia una vez y no se sobrescribe) y admin_customer_chat_sessions ahora devuelve el visitante.

Aviso del chat actualizado: "si iniciaste sesión, quedan asociadas a tu cuenta". El texto de /privacidad (abogado) debe cubrirlo.

Validación local: 857 pruebas Vitest, 473 pgTAP, lint, tsc y build.

Pendiente: autorización para push/PR/merge, migración en producción y deploy; decidir si se borran las conversaciones de prueba con acentos dañados.

## 2026-12-09 · Chat de clientes: estadísticas (rama feat/chat-stats, sin publicar)

Pedido directo del propietario, fuera de docs/ai/PLAN.md: en /admin/conversaciones, además de los chats, estadísticas con preguntas frecuentes, rubros más buscados, métricas y preguntas que el agente no pudo resolver.

Qué hace: pestañas "Conversaciones" y "Estadísticas" (solo superadmin). Estadísticas con período de 7, 14 o 30 días: conversaciones (y cuántas con sesión), mensajes, consultas al catálogo, preguntas sin resolver y su porcentaje, mensajes por día, rubros y comunas más buscados, preguntas más frecuentes (se agrupan ignorando mayúsculas, tildes y signos) y temas más mencionados (palabras). Desde una pregunta se abre su conversación. Se refresca cada 60 s con la pestaña visible.

Cómo se sabe qué no se resolvió: el agente tiene una herramienta nueva, registrar_pregunta_sin_respuesta (pregunta resumida y motivo: sin_politica, fuera_de_alcance, dato_no_disponible u otro); no cambia nada en la plataforma, la llamada queda guardada en la conversación y se cuenta. Depende de que el modelo la use: puede no registrar algunas o registrar de más; conviene revisar con conversaciones reales y ajustar la instrucción en customer-prompt.ts. El agrupamiento de preguntas es textual (sin IA); preguntas con otras palabras no se unen.

Base de datos (migración 20261213090000_admin_customer_chat_stats.sql): admin_customer_chat_stats(period_days 1–30), solo lectura y solo superadmin; usa hora de Chile para los días.

Validación local: Vitest, pgTAP (15 nuevas, 488 en total), lint, tsc y build. No visto en navegador.

Pendiente: autorización para push/PR/merge, migración en producción y deploy. Las 3 conversaciones de prueba con acentos dañados se dejan vencer a los 30 días (decisión del propietario).
