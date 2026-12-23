# Guía del propietario: integrar a un desarrollador en SoyFixo

Sólo para ti (no viaja a la copia del desarrollador). Orden recomendado; marca cada paso.

## 0. Lo primero que debes saber (importante)
- El repositorio `sebaguerrerof/fixo` es **PÚBLICO** en GitHub. Hoy cualquiera puede ver el código y todo el historial (247 commits). No se detectaron claves en el historial (sólo `.env.example`), pero sí hay documentos internos (runbooks, planes, evidencias, identificadores del proyecto de producción).
- **No se puede darle acceso al código sin que vea el historial** si le das acceso a este mismo repositorio. La solución es entregarle un **repositorio nuevo y privado con un único commit** (sin historial), y tú conservas este como "el original". Eso es lo que prepara el script de esta guía.
- Recomendado además: **volver privado `sebaguerrerof/fixo`** (paso 2). Ojo: lo que ya fue público pudo haber sido clonado por terceros; no se puede deshacer, sólo limitar desde ahora. Hoy hay 0 forks.

## 1. Antes de compartir nada
- [ ] Define con un abogado el contrato: **confidencialidad (NDA)** y **cesión de propiedad intelectual a Lunex SpA** (código, diseños, documentos). Sin esto no le des acceso.
- [ ] Decide su rol: ¿contratista, freelance o socio? Define qué puede y no puede hacer (ver "Reglas" en `CONTRIBUTING.md`).
- [ ] Confirma el backlog inicial en `docs/dev/BACKLOG.md` (metas y tareas); ajústalo antes de la reunión de arranque.
- [ ] Revisa `ops/dev-export.exclude`: es la lista de lo que NO viaja (estrategia comercial/legal, runbooks de producción, scripts de tu equipo, agentes de IA). Si quieres compartir algo más o menos, edita esa lista. La copia queda como SÓLO CÓDIGO: toda la carpeta `docs/` queda fuera.

## 2. Hacer privado el repositorio actual (recomendado, 1 minuto)
GitHub → `sebaguerrerof/fixo` → Settings → General → Danger Zone → "Change repository visibility" → Private. Verifica después que Vercel y GitHub Actions siguen funcionando (usan tu cuenta; no deberían afectarse).

## 3. Crear la copia sin historial para el desarrollador
Desde `C:\Git\fixo` con todo lo tuyo ya en `main` y commiteado:
```powershell
git checkout main; git pull
powershell -File scripts/ops/export-dev-snapshot.ps1 -OutDir C:\Git\soyfixo-dev
```
El script genera `C:\Git\soyfixo-dev` con **un solo commit**, sin `.env`, sin documentos internos y revisa que no queden claves ni rutas tuyas. Si imprime "REVISAR…", no continúes: avísame.
Luego, en GitHub crea un repositorio **privado y vacío** (por ejemplo `sebaguerrerof/soyfixo-dev`, sin README) y sube la copia:
```powershell
cd C:\Git\soyfixo-dev
git remote add origin https://github.com/sebaguerrerof/soyfixo-dev.git
git push -u origin main
```

## 4. Configurar el repositorio del desarrollador
En `soyfixo-dev` → Settings:
- **Collaborators**: invítalo con rol **Write** (no Admin).
- **Branches → Add rule para `main`**: exigir Pull Request, exigir revisión de Code Owners, exigir que pasen los checks `application` y `database`, impedir push directo y force-push.
- **Actions**: deja habilitadas; **no** agregues secretos de producción. El flujo `document-inspection` no viaja a esta copia.
- Activa 2FA en tu cuenta y pide que él también la use.

## 5. Qué compartir y cómo (por canal seguro, nunca por chat o correo)
Usa un gestor de contraseñas (Bitwarden/1Password) con una bóveda compartida sólo con él.
1. **Código**: acceso al repo `soyfixo-dev` (paso 4).
2. **Base de datos de desarrollo**: lo ideal es que use **Supabase local** (Docker) con los datos de prueba del repositorio: no necesita nada tuyo. Si quieres un proyecto en la nube para él, crea un **proyecto Supabase nuevo de desarrollo** (nunca el de producción) y comparte sólo su URL y la clave pública (`anon/publishable`) por la bóveda.
3. **Variables de entorno**: entrégale un `.env.local` **de desarrollo** por la bóveda. Contiene sólo valores de prueba. **Jamás** compartas: `SUPABASE_SERVICE_ROLE_KEY` de producción, claves de Resend, `FLOW_*` reales, credenciales de Vercel, del dominio o del correo.
4. **Flow Sandbox / Mercado Pago pruebas**: sólo credenciales de **pruebas**. Créalas tú en cada plataforma y pásalas por la bóveda cuando la tarea las requiera (T10 del backlog).
5. **Vercel**: no lo agregues al equipo de producción. Los previews salen de los PR; si necesita ver uno, compártele el enlace. Si hiciera falta acceso, rol de solo lectura y sin variables de producción.
6. **Documentación**: la copia del desarrollador es SÓLO CÓDIGO (sin carpeta `docs/`, sin documentos legales ni comerciales, sin `.md` de agentes). Incluye `README.md` y `CONTRIBUTING.md`. Las guías `docs/dev/ONBOARDING.md` y `docs/dev/BACKLOG.md` las compartes tú por la bóveda o en la reunión de arranque. Lo legal/comercial se comenta sólo de palabra y sólo lo necesario.
7. **Reunión de arranque** (60–90 min): producto y usuarios, flujo cliente/técnico/admin, reglas de `CONTRIBUTING.md`, backlog y primer entregable.

## 6. Cómo recibir su trabajo en tu repositorio original
Él trabaja en `soyfixo-dev` y abre PR ahí; tú los revisas y haces el merge en `soyfixo-dev`. Para traer lo aprobado a tu repo con historial:
```powershell
cd C:\Git\fixo
git remote add dev https://github.com/sebaguerrerof/soyfixo-dev.git   # una sola vez
git fetch dev
git checkout -b integra/<tema> main
git merge --squash dev/main        # o cherry-pick de commits concretos
git commit -m "feat: <resumen> (desarrollador externo)"
```
Resuelve conflictos si tus cambios divergieron, corre las pruebas y abre tu PR normal. Para otra entrega, repite el export en una carpeta nueva y compara; si el trabajo en paralelo crece, conviene fijar un día semanal de sincronización.

## 7. Seguridad continua
- Revisa semanalmente la actividad (PR, commits) y las invitaciones activas.
- Si termina la relación: quita el acceso en `soyfixo-dev` (Settings → Collaborators), cambia/rota cualquier credencial de prueba que haya conocido y revisa la bóveda.
- Nunca des acceso a producción (Supabase prod, Vercel prod, dominio, correo, Flow/Mercado Pago reales) a nadie sin una decisión explícita y registrada.

## 8. Lo que NO compartir (resumen)
Claves de producción · acceso a la base de datos de producción · datos de clientes y técnicos · documentos de identidad subidos · paquete del abogado y estrategia legal · planes de pagos y rentabilidad · tarifas reales de los proveedores · tu equipo (tareas programadas, respaldos) · cuentas de correo y dominio.
