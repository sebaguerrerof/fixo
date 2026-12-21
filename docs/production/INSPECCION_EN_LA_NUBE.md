# Inspección de documentos en la nube (GitHub Actions)

Reemplaza la tarea programada del equipo del propietario. El antivirus (ClamAV) corre en un servidor de GitHub cada 10 minutos, con la misma cola de la base de datos y el mismo script (`scripts/inspection-worker.mjs --drain`). Así la revisión no depende de que un equipo personal esté encendido.

Flujo: `.github/workflows/document-inspection.yml`.

## Cómo funciona

1. Cada 10 minutos (o a mano desde la pestaña Actions) se instala ClamAV, se actualizan las firmas y se procesa la cola hasta vaciarla.
2. Si faltan los secretos `INSPECTION_*`, el flujo termina sin hacer nada y avisa en el resumen.
3. Una sola inspección a la vez. Si un documento falla, la base lo reintenta; si agota los intentos, el validador de la base lo vuelve a encolar a los 30 minutos.
4. Los registros del flujo son públicos (el repositorio es público) y solo contienen eventos como `inspection_finished` o `queue_empty`. El worker no imprime nombres, rutas ni claves.

## Costo

Con repositorio público, GitHub no cobra los minutos de ejecución de sus servidores estándar. Si el repositorio pasa a privado, se consumen minutos del plan (cada ejecución dura unos minutos y corre cada 10), por lo que habría que revisar el plan o pasar a un servidor propio (ver `INSPECTION_WORKER_RUNBOOK.md`).

## Puesta en marcha (la hace el propietario; yo no manejo credenciales)

Se necesitan tres secretos del repositorio. Los valores ya están en tu archivo local `%USERPROFILE%\.soyfixo\inspeccion.env`. Créalos tú, desde tu equipo, sin pegarlos en el chat:

| Secreto del repositorio | Valor (de `inspeccion.env`) |
| --- | --- |
| `INSPECTION_SUPABASE_URL` | `NEXT_PUBLIC_SUPABASE_URL` |
| `INSPECTION_SERVICE_ROLE_KEY` | `SUPABASE_SERVICE_ROLE_KEY` |
| `INSPECTION_PROJECT_REF` | `FIXO_INSPECTION_PROJECT` |

Se crean en GitHub: Settings → Secrets and variables → Actions → New repository secret (una por cada fila).

Después:
1. Pestaña Actions → «Inspección de documentos (nube)» → Run workflow. Debe terminar en verde y mostrar `queue_empty` o `inspection_finished`.
2. Subir un documento de prueba y comprobar que sale `clean` sin que tu equipo esté encendido.
3. Solo entonces, desactivar la tarea programada local «SoyFixo - Inspeccion de documentos».

## Seguridad

- La clave `SUPABASE_SERVICE_ROLE_KEY` tiene acceso total a la base. Queda como secreto cifrado de GitHub. No la reciben los PR de otras personas (los secretos no se entregan a bifurcaciones) y el flujo solo corre desde la rama principal.
- Si sospechas que la clave se filtró, rótala en Supabase y actualiza el secreto.
- El flujo solo corre en `sebaguerrerof/fixo`.

## Consecuencia de privacidad (para el abogado)

Los documentos de identidad pasan a analizarse en servidores de GitHub (Microsoft), en lugar de un equipo local. Se descargan al servidor, se analizan y se descartan al terminar la ejecución. Ver L5 en `docs/product/LANZAMIENTO_LEGAL_PREVIO.md`: GitHub debe figurar como proveedor.

## Reversa

Desactivar el flujo en la pestaña Actions y reactivar la tarea programada local. La cola de la base no cambia.
