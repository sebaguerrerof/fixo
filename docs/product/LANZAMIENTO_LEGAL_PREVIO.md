# SoyFixo: implementación legal previa al lanzamiento

Operador: Lunex SpA, RUT 78.239.674-9. Fecha: 2026-12-21. Estado: **inventario y propuesta para revisión**. No se publicó ningún texto, no se aplicó ninguna migración y los cobros reales siguen desactivados.

**Reglas que gobiernan todo este plan:** no activar pagos reales; no publicar fotografías sin autorización; no asumir consentimiento por silencio; no presentar funcionalidades en prueba como operativas; no reemplazar documentos jurídicos sin revisión (se crean versiones nuevas y las anteriores no se tocan); no prometer garantías, seguros, beneficios de fundadores ni plazos que no estén implementados.

Los textos propuestos son **borradores de trabajo**: el texto definitivo lo define el abogado.

---

## 1. Inventario de inconsistencias

Se compararon los cinco documentos vigentes (`src/content/legal/documents.ts`, versión `2026-12-03`) con lo que el sistema hace hoy.

### 1.1 Texto legal frente a funcionalidad

| # | Inconsistencia | Dónde | Acción |
| --- | --- | --- | --- |
| L1 | Menciona «precios de referencia» y «precio referencial» como dato recibido y publicable. El perfil público ya no lo muestra y el formulario ya no lo pide. | Privacidad §2 y §4 | Retirar en la versión nueva. |
| L2 | La **fotografía de perfil** se recibe, se guarda y se revisa, pero **no figura** entre los datos recibidos (§2) ni entre los campos publicables (§4). | Privacidad §2 y §4 | Incluirla, con autorización independiente (ver 2.1). |
| L3 | La autorización `publicacion` **no tiene texto propio**: registra el hash de la Política de privacidad. No sirve como autorización independiente y voluntaria para la foto. | Base de datos y casilla de la postulación | Documento nuevo `publicacion-foto` con su propio texto y hash. |
| L4 | **Datos bancarios del técnico** (necesarios para liquidar pagos): no están previstos en la privacidad. Todavía no se recogen. | Privacidad §2, §3, §6 | Redactar antes de implementarlos (ver 2.3). |
| L5 | El análisis antivirus de los documentos de identidad se hace **en un equipo local del operador** (los archivos se descargan, se analizan y se borran). La privacidad solo dice «almacenamiento privado» e «inspección según capacidades operativas». | Privacidad §5 y §7 | Consultar al abogado si debe declararse como lugar y encargado de tratamiento. No cambia el sistema. |
| L6 | **Derechos:** se promete «pronunciarnos en un máximo de dos días hábiles», sin distinguir acuse de recibo de resolución; no existe formulario ni registro de solicitudes; todo se atiende por correo a mano. | Privacidad §8 | Redactar procedimiento con acuse y resolución, y registrar las solicitudes (ver 2.4). |
| L7 | **Ley 21.719:** el texto dice «derechos que entren en vigencia posteriormente». Según el propietario, la vigencia es el **15 de octubre de 2027** (modificación de la Ley 21.855). Falta registrarla y verificarla con el abogado. | Privacidad §8 y documentación interna | Registrar la fecha (sección 7) y confirmar con el abogado. |
| L8 | Los pagos corren en Flow Sandbox y están abiertos a clientes reales **con aviso de «modo prueba»**; los documentos legales dicen «no se procesan cobros ni pagos» y no mencionan el modo prueba. | Términos §2, Condiciones para técnicos §6, Aviso legal | Aclarar el modo prueba mientras dure; redactar los textos de pago reales como borrador (ver 2.5). |
| L9 | **Proveedores:** no figura Flow, que ya recibe datos de las órdenes de prueba. Resend sí figura. | Privacidad §5 | Agregar Flow cuando corresponda. |
| L10 | No existe **revocación registrada** de una autorización (retirar la publicación o la foto). El texto dice «revocar por escrito» sin mecanismo. | Privacidad §4 y §8 | Tabla de revocaciones y pantalla para retirar la foto (ver 3). |
| L11 | Un técnico ya aprobado aceptó la autorización `2026-12-03` sin foto. No hay forma de pedirle una autorización nueva. | Base de datos y panel del técnico | Pantalla de nueva autorización (ver 3). |

### 1.2 Promesas del sitio frente a la realidad

| # | Hallazgo | Dónde | Acción |
| --- | --- | --- | --- |
| F1 | La imagen que se ve al compartir el sitio dice «**urgencias resueltas**». La atención de urgencias **no está disponible** (la página `/urgencia` lo dice). Es una promesa no respaldada. | `src/app/opengraph-image.tsx` | Retirar la frase. |
| F2 | «Técnicos verificados» y «perfil verificado»: el alcance real es una revisión limitada, que no es garantía ni certificación (Términos §5, Condiciones §2; «Cómo funciona» lo aclara). Coherente, pero conviene mantener la aclaración visible. | Home, servicios, perfiles | Sin cambio; verificar al revisar el resto. |
| F3 | Los textos de estado dicen «Ya puedes pedir cotizaciones y contratar» mientras los pagos están en prueba. Es correcto porque agrega «modo prueba», pero un cliente podría esperar que un trabajo con pago de prueba esté realmente pagado. | `hiring-status.ts` | Reforzar el aviso (ver 3). |
| F4 | No se encontraron garantías, seguros, «beneficios de fundadores» ni plazos de respuesta prometidos en las páginas públicas revisadas. | Home, Cómo funciona, registro, cliente, servicios | Sin cambio. |

### 1.3 Trazabilidad de aceptaciones

Cumple hoy: cada aceptación guarda **usuario, documento, versión, hash, acción** (`accepted` o `authorized`), **origen** y **fecha**. No se puede repetir la misma versión por usuario y solo se aceptan versiones vigentes. Brechas: no hay revocación (L10), los usuarios ya registrados no tienen un camino para aceptar versiones nuevas (origen solo `signup`, `invitation` o `application`), y la lista cerrada de documentos no incluye los nuevos.

---

## 2. Propuestas de nuevas versiones y casillas (borradores)

Cada una crea una **versión nueva**; la `2026-12-03` queda intacta. Las fechas y versiones definitivas las fija el abogado.

### 2.1 Autorización independiente para publicar la fotografía (documento `publicacion-foto`)

Es **voluntaria**: no se exige para postular, ni para ser aprobado, ni para ser publicado sin foto. Se pide en una casilla **separada**, desmarcada por defecto.

> **BORRADOR.** Autorizo a Lunex SpA (SoyFixo) a publicar la fotografía de perfil que subí, en mi perfil público de soyfixo.cl, visible para cualquier persona que acceda al sitio, mientras mi perfil esté publicado. Esta autorización es voluntaria: puedo postular, ser aprobado y ser publicado sin fotografía. Puedo retirarla o reemplazar mi fotografía en cualquier momento desde mi panel, y la dejaremos de mostrar [plazo]. El retiro no tiene efecto retroactivo sobre lo ya publicado.

Casilla (desmarcada por defecto): «Autorizo que SoyFixo publique mi fotografía de perfil en mi perfil público (autorización voluntaria; puedo retirarla cuando quiera).»

El aviso que ya ve el técnico junto a «Subir foto» se ajusta para no dar por hecho que se publicará: «Tu foto se publica solo si la autorizas aparte.»

### 2.2 Retirar el precio referencial

Quitar las menciones de la Política de privacidad §2 y §4 en la versión nueva. La columna de la base de datos se conserva sin uso.

### 2.3 Datos bancarios del técnico (Política de privacidad, versión nueva)

Cláusulas a agregar:
- **Datos (§2):** banco, tipo y número de cuenta, titular y RUT del titular, solo de técnicos, solo cuando se habilite el pago de trabajos.
- **Finalidad (§3):** pagar al técnico los trabajos realizados. Base: ejecución del servicio.
- **Acceso (§5):** administración autorizada; cada lectura queda registrada; no se muestran a clientes ni se publican.
- **Conservación (§6):** [plazo, a definir con el abogado y el contador].
- **Seguridad (§7):** almacenamiento privado, sin acceso público.

### 2.4 Ejercicio de derechos: acuse y resolución (Política de privacidad §8, versión nueva)

> **BORRADOR.** Escribe a privacidad@soyfixo.cl o usa el formulario de tu cuenta. **Acusaremos recibo** de tu solicitud dentro de [plazo de acuse] días hábiles, con un número de seguimiento. **Resolveremos** tu solicitud dentro de [plazo legal vigente] contado desde que tengamos lo necesario para identificarte. Si no la acogemos total o parcialmente, te explicaremos el motivo y cómo reclamar.

La frase vigente «nos pronunciaremos en un máximo de dos días hábiles» se reemplaza, porque mezcla acuse y resolución y compromete un plazo que hoy se cumple a mano.

### 2.5 Recaudación, liquidación, cancelaciones, reclamos y reembolsos (borrador, **no se publica**)

Documentos a preparar como borrador para el abogado, sin activarlos:
- **Términos de pago para clientes:** quién cobra, qué incluye el total, comisión visible, cancelación antes y después de iniciar, reclamos, reembolsos y comprobante.
- **Condiciones de recaudación y liquidación para técnicos:** comisión, plazo de liberación tras la confirmación del cliente, retención ante reclamo, reembolso si ya se pagó.
- **Aviso legal:** reemplazar «no se realizan cobros ni pagos» solo cuando esos textos estén aprobados y publicados.

Mientras no estén aprobados, los textos publicados dicen que los pagos no se procesan, y el aviso de «modo prueba» sigue visible.

---

## 3. Lista de cambios técnicos

Cada punto sería una rama y un pull request propios. Las migraciones y los deploys requieren tu autorización en cada caso.

| # | Cambio | Base de datos | Depende de |
| --- | --- | --- | --- |
| T1 | Retirar «urgencias resueltas» de la imagen de compartir | No | Nada |
| T2 | Reforzar el aviso de modo prueba en el pago y en el detalle del trabajo (el pago de prueba no es un pago real) | No | Nada |
| T3 | Documento `publicacion-foto` independiente: nueva entrada en la lista de documentos, en el sistema de versiones y en la regla que hoy publica la foto (debe exigir **esta** autorización, no la de publicación general) | Sí | Texto del abogado |
| T4 | Casilla separada, desmarcada y voluntaria al subir la foto; el técnico puede postular sin ella | No | T3 |
| T5 | Pantalla para técnicos ya aprobados: aviso en su panel para autorizar la foto, sin suposición por silencio; hasta que acepte, la foto sigue oculta | No | T3 |
| T6 | Retiro de la autorización de foto desde el panel del técnico, con registro (fecha, usuario) y efecto inmediato | Sí | T3 |
| T7 | Registro de revocaciones y de nuevas aceptaciones de usuarios ya registrados (nuevo origen `reaceptacion`) | Sí | T3 |
| T8 | Versiones nuevas de Privacidad, Términos, Condiciones y Aviso legal (retiro del precio referencial, foto, datos bancarios, derechos con acuse y resolución, modo prueba) con hash y entrada en la base | Sí | Texto del abogado |
| T9 | Solicitudes de derechos: formulario en la cuenta con número de seguimiento, fecha de acuse y fecha de resolución, y una cola para el administrador | Sí | 2.4 |
| T10 | Datos bancarios del técnico: tabla privada, pantalla del técnico, lectura solo de administración con registro | Sí | 2.3 y decisiones de pagos |
| T11 | Mantener Flow en Sandbox: verificación automática (prueba) de que el modo `production` no existe y de que ningún cliente real puede pagar en producción | No | Nada |
| T12 | Mantener los borradores de pagos (2.5) fuera del sitio y sin enlaces | No | Nada |

**Orden sugerido:** T1 y T2 de inmediato; T3 a T7 en conjunto cuando llegue el texto de la foto; T8 y T9 con el texto del abogado; T10 y T11 con las decisiones de pagos.

---

## 4. Pruebas de aceptación y trazabilidad

1. Un técnico no publicado, uno aprobado sin autorización de foto y uno con foto retirada **no muestran foto** en ninguna página pública ni en la API de fotos.
2. Sin la casilla de foto marcada, la postulación se envía, se aprueba y se publica **sin foto**.
3. La casilla de la foto aparece **desmarcada** y no se puede marcar por defecto ni por error de navegación.
4. Aceptar la autorización de foto registra usuario, documento, versión, hash, fecha y origen; la misma versión no se registra dos veces.
5. Retirar la autorización oculta la foto de inmediato y deja registro.
6. Un técnico ya aprobado ve el aviso, no se le acepta nada por silencio, y su foto sigue oculta hasta que acepte.
7. Ninguna versión anterior de un documento cambia su texto ni su hash.
8. La solicitud de derechos registra fecha de acuse y de resolución por separado.
9. El modo `production` de Flow no existe; con los interruptores de pago apagados, no se puede crear una orden.
10. Flujos completos con cuentas de prueba, ya cubiertos en parte por las pruebas actuales: registro de cliente y técnico, postulación, aprobación, solicitudes, cotizaciones, adjudicación, comunicaciones.

**Estado de las pruebas hoy:** las suites del repositorio (unidad, base de datos y auditoría de interfaz en la integración continua) pasan en cada cambio. Un recorrido completo con navegador sobre datos reales **no se ha hecho** para este lanzamiento; se propone hacerlo con cuentas sintéticas antes de promocionar.

---

## 5. Qué está listo para usuarios reales y qué sigue en prueba (hoy)

| Funcionalidad | Estado |
| --- | --- |
| Registro de clientes y técnicos | Real |
| Postulación, revisión y aprobación del técnico | Real (revisión manual; el antivirus depende de un equipo local del operador, con reintento automático) |
| Perfil público del técnico (sin foto) | Real |
| Foto de perfil pública | **No disponible** hasta la autorización independiente |
| Solicitudes de servicio y cotizaciones | Real |
| Adjudicación del trabajo | Real |
| Pago | **Prueba** (Flow Sandbox, sin dinero real) |
| Agenda y ejecución del trabajo | Dependen del pago verificado, hoy de prueba |
| Liquidación al técnico | **No existe** |
| Reembolsos y cancelaciones con dinero | **No existen** |
| Atención de urgencias | **No disponible** |
| Evaluaciones de clientes | **No publicadas** |

---

## 6. Checklist final de lanzamiento (promoción sin cobro real)

- [ ] Textos nuevos revisados y aprobados por el abogado (2.1 a 2.4).
- [ ] T1 y T2 publicados.
- [ ] Versiones nuevas publicadas con su hash y registradas (T8).
- [ ] Autorización independiente de foto operativa y probada (T3 a T7).
- [ ] Técnicos ya aprobados notificados para autorizar la foto.
- [ ] Procedimiento de derechos con acuse y resolución en marcha (T9).
- [ ] Fecha de la Ley 21.719 registrada y confirmada con el abogado (sección 7).
- [ ] Flow en Sandbox y aviso de modo prueba visible; borradores de pago sin publicar (T11, T12).
- [ ] Recorrido completo con cuentas sintéticas, sin hallazgos críticos.
- [ ] Ninguna promesa sin respaldo (urgencias, garantías, seguros, beneficios, plazos).

**Para cobrar dinero real (otra etapa):** textos de pago aprobados, datos bancarios y libro de liquidaciones (ver `PLAN_PAGOS_PRODUCCION.md`), cuenta Flow de producción, tratamiento tributario definido por el contador y autorización expresa del propietario.

---

## 7. Fecha de entrada en vigencia de la Ley 21.719

Registro: **15 de octubre de 2027**, según modificación introducida por la Ley 21.855. Dato entregado por el propietario; no se verificó de forma independiente. El abogado debe confirmarlo y definir qué debe publicarse antes y después de esa fecha.

---

## 8. Decisiones pendientes

**Abogado**
- Texto final de la autorización de foto (2.1), incluido el plazo para dejar de mostrarla.
- Si la casilla de foto va separada (propuesto) y cómo se informa a los técnicos ya aprobados.
- Cláusulas de datos bancarios (2.3) y su plazo de conservación.
- Procedimiento y plazos de acuse y resolución de derechos (2.4).
- Si el análisis antivirus en un equipo local debe declararse y cómo (L5).
- Textos de pago para clientes y técnicos (2.5), política de cancelaciones y reembolsos.
- Qué usuarios deben aceptar de nuevo cada documento nuevo.

**Contador**
- Documento tributario por la comisión, IVA y tratamiento del monto que se paga al técnico.
- Plazo de conservación de datos bancarios por obligaciones tributarias.

**Flow**
- Si permite el modelo de cobrar y luego pagar a terceros, plazos de depósito, comisiones y reembolsos por API.
- Condiciones para pasar de Sandbox a producción.

**Propietario**
- Autorizar cada rama (T1 a T12) y cada migración y deploy por separado.
- Decisiones de la sección 2 de `PLAN_PAGOS_PRODUCCION.md`.
