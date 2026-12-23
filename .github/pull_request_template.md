## Qué cambia y por qué
<!-- 2–4 líneas. Enlaza la tarea del backlog (docs/dev/BACKLOG.md). -->

## Cómo se probó
- [ ] `npm run typecheck`, `npm run lint` y `npm test` pasan en local
- [ ] Probado manualmente (describe el flujo)

## Seguridad y alcance (obligatorio)
- [ ] No incluye claves, tokens, `.env` ni datos reales
- [ ] No toca textos legales publicados (`src/content/legal/`) sin aprobación escrita
- [ ] No activa pagos reales ni cambia `FIXO_FLOW_MODE`; Sandbox únicamente
- [ ] Migraciones SQL nuevas son aditivas y NO se aplican a ningún entorno remoto desde este PR
