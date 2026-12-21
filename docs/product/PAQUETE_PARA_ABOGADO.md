# SoyFixo: paquete de revisión para el abogado

Preparado el 2026-12-21 para Lunex SpA (RUT 78.239.674-9). Este documento reúne lo que SoyFixo necesita que revise o redacte su abogado antes de promocionar la plataforma a clientes con cobro real. No es asesoría legal; el equipo técnico no define el texto legal.

## 1. Resumen: qué se pide y en qué orden

| Prioridad | Qué | Por qué ahora |
| --- | --- | --- |
| 1 | Autorización para mostrar la **foto de perfil** del técnico en el perfil público | Los técnicos ya suben la foto y hoy **no se puede mostrar** sin esa autorización |
| 2 | Retirar el **precio referencial** de los textos | Ya no se publica; los textos aún lo mencionan |
| 3 | **Términos de pago**, cancelaciones y reembolsos (clientes y técnicos); actualizar el Aviso legal | Sin esto no se pueden cobrar pagos reales |
| 4 | **Datos bancarios del técnico** en la política de privacidad | Necesarios para pagarles su parte |
| 5 | Confirmar el estado de la **Ley 21.719** y el procedimiento de derechos | La política de privacidad debe cumplirla |
| 6 | Confirmar los **textos vigentes** (sección 3) | Están publicados |

## 2. Cómo funciona el sistema (para que el texto calce con la plataforma)

- Cada documento legal publicado tiene una **versión** (hoy `2026-12-03`) y una huella digital (hash) de su texto exacto. Quedan registradas la versión y la fecha en que cada persona aceptó.
- **Cualquier cambio de texto crea una versión nueva.** Por eso conviene entregar el texto **final**, no versiones intermedias.
- Al registrarse, el usuario marca dos casillas (términos y privacidad). Al enviar su postulación, el técnico marca otras dos (veracidad y revisión de documentos; autorización de publicación).
- El sistema solo publica un campo o foto si el técnico aceptó una versión de la autorización que lo incluye expresamente.
- Hoy los pagos corren en **modo prueba**: no se mueve dinero real y el cliente ve un aviso de "modo prueba".
- La web **no tiene** eliminación ni exportación de cuenta automática: las solicitudes de derechos se atienden por correo a privacidad@soyfixo.cl.

## 3. Textos vigentes publicados (versión 2026-12-03)

Revisión de conformidad. Se publican en el sitio, en la dirección indicada:

| Documento | Dirección |
| --- | --- |
| Términos y condiciones de SoyFixo | `/terminos-y-condiciones` |
| Política de privacidad | `/privacidad` |
| Condiciones para técnicos | `/condiciones-tecnicos` |
| Política de cookies | `/cookies` |
| Aviso legal | `/aviso-legal` |

Pregunta: ¿siguen conformes tal como están, o hay ajustes que no dependan de los puntos de abajo?

## 4. Cambios que hay que redactar

### 4.1 Foto de perfil en el perfil público (prioridad 1)

**Situación.** El técnico puede subir una foto de perfil (opcional). El equipo la revisa y pasa por un antivirus. Pero la autorización de publicación vigente no la incluye, y el sistema, por diseño, la mantiene oculta.

**Texto vigente (Política de privacidad, sección 4):**
> Con autorización específica y previa aprobación, el perfil profesional podrá mostrar nombre, presentación, comuna, cobertura, rubros, especialidades, experiencia y precio referencial. No publicamos correo, teléfono ni documentos de verificación. Puedes solicitar retirar la publicación. [...]

**Casilla vigente al enviar la postulación:**
> Autorizo que SoyFixo publique, si mi postulación es aprobada, los campos profesionales indicados en la Política de privacidad.

**Propuesta de trabajo (para que la ajuste o reemplace):**
> Con autorización específica y previa aprobación, el perfil profesional podrá mostrar nombre, **fotografía de perfil**, presentación, comuna, cobertura, rubros, especialidades y experiencia. **La fotografía es opcional y será visible para cualquier persona que acceda al sitio mientras tu perfil esté publicado.** No publicamos correo, teléfono ni documentos de verificación. Puedes solicitar retirar la publicación, **incluida tu fotografía, o reemplazarla, en cualquier momento.** [...]
>
> Casilla: «Autorizo que SoyFixo publique, si mi postulación es aprobada, los campos profesionales indicados en la Política de privacidad, **incluida mi fotografía de perfil si la subí**.»

**Aviso informativo que ya ve el técnico junto al botón "Subir foto"** (conviene que lo revise):
> Esta foto se verá en la página pública. Si tu perfil es aprobado, tu foto aparecerá en tu perfil público de SoyFixo, visible para cualquier persona que entre al sitio. La foto es opcional: si no quieres que se publique, no la subas.

**Preguntas:**
1. ¿Basta con ampliar la autorización existente o necesita una casilla separada solo para la foto?
2. Los técnicos **ya aprobados** ¿deben aceptar de nuevo la versión nueva para que su foto se muestre? (Es lo que proponemos; se les mostraría un aviso en su panel.)
3. Por tratarse de una imagen del rostro ¿hay información adicional que entregar o un plazo para retirarla cuando el técnico lo pida?

### 4.2 Retirar el precio referencial (prioridad 2)

**Situación.** El perfil público ya no muestra el valor referencial; el precio se define en cada cotización. El formulario del técnico ya no lo pide.

**Dónde sigue mencionado:**
- Política de privacidad, sección 2 («precios de referencia» entre los datos que recibimos).
- Política de privacidad, sección 4 («precio referencial» entre los campos publicables).
- Autorización de publicación, por referencia a la sección 4.

**Pregunta.** ¿Se retira de todos esos lugares, o se mantiene la mención del dato por si se vuelve a usar?

### 4.3 Pagos reales: términos para clientes y técnicos (prioridad 3)

**Situación.** Se prepara el cobro real con Flow. Hoy el cliente paga el valor de la cotización más la comisión de SoyFixo; el técnico recibe el monto completo de su cotización. La plata de la comisión queda en SoyFixo. El cobro entra a la cuenta de SoyFixo y se liquida al técnico por transferencia bancaria **después de que el cliente confirma el término del trabajo**, con un plazo corto para reclamos. Los detalles están en `docs/product/PLAN_PAGOS_PRODUCCION.md`.

**Textos vigentes que dicen "no hay pagos":**
- Términos y condiciones: «Actualmente no se procesan cobros ni pagos en la plataforma. El registro es gratuito y cualquier tarifa futura se informará antes de contratar y requerirá aceptación cuando corresponda.»
- Condiciones para técnicos: «El MVP no cobra por registro ni procesa pagos. Las tarifas, comisiones y condiciones de contratación futuras se informarán antes de su aplicación [...]»
- Aviso legal: «No se realizan cobros ni pagos a través del MVP.»

**Casilla de pago vigente del cliente** (en modo prueba):
> Acepto pagar el total de $[monto], que incluye la comisión de SoyFixo.

**Lo que hay que redactar:**
- **Clientes:** quién cobra y a nombre de quién, qué incluye el total, la comisión, cancelación antes y después de que empiece el trabajo, reembolsos, reclamos y garantías, comprobante de pago, y los derechos del consumidor (Ley 19.496).
- **Técnicos:** comisión, cuándo y cómo se les liquida, retención ante un reclamo o disputa, qué pasa si hay un reembolso, y la relación entre el técnico y SoyFixo (intermediación, responsabilidad por el servicio prestado).
- **Aviso legal:** reemplazar la frase de "no se realizan cobros".

**Preguntas:**
1. ¿SoyFixo actúa como intermediario que cobra y luego paga a un tercero? ¿Qué exige eso legalmente (mandato, información al técnico y al cliente, otro)?
2. ¿Qué política de cancelación y reembolso recomienda? Hoy no hay una definida.
3. ¿El plazo de liberación al técnico (propuesta: 48 horas tras la confirmación del cliente) y la confirmación automática si el cliente no responde son compatibles con los textos?

*El documento tributario por la comisión y el IVA los ve el contador.*

### 4.4 Datos bancarios del técnico (prioridad 4)

**Situación.** Para pagarle al técnico se le pedirá: banco, tipo y número de cuenta, nombre del titular y RUT. Son datos sensibles. Hoy la política de privacidad no menciona esta categoría.

**Lo que hay que definir:** finalidad (pago de trabajos realizados), quién accede (solo administración autorizada, con registro de cada lectura), cuánto se conservan, y cómo se corrigen o eliminan.

**Pregunta.** ¿Qué plazo de conservación corresponde, considerando obligaciones tributarias?

### 4.5 Ley 21.719 y derechos de las personas (prioridad 5)

**Situación.** Nuestros borradores internos anotan que la entrada en vigencia de la Ley 21.719 estaba fijada para el 1 de diciembre de 2026 y que fuentes secundarias informaban una postergación al 15 de octubre de 2027. **No lo pudimos confirmar.**

**Texto vigente (Política de privacidad, sección 8):** prevé acceso, rectificación, eliminación, bloqueo, oposición y portabilidad, con respuesta en un máximo de dos días hábiles, escribiendo a privacidad@soyfixo.cl.

**Preguntas:**
1. ¿Cuál es hoy el estado de vigencia y qué debe publicar el sitio?
2. El plazo de respuesta que prometemos (dos días hábiles) ¿es el correcto y es realista?
3. Hoy la eliminación y exportación de datos se atienden por correo, no desde la cuenta. ¿Es aceptable así?
4. Conservación: cuentas inactivas 24 meses con aviso de 30 días, y documentos de postulaciones rechazadas o abandonadas 90 días. ¿Se mantienen?

## 5. Qué necesitamos de vuelta

Para poder publicar:
1. **Texto final, listo para publicar**, de cada documento que cambie, en Word o texto plano. Cualquier edición posterior obliga a una versión nueva.
2. **Versión y fecha** de cada documento.
3. **Redacción exacta de cada casilla de aceptación** (foto, publicación, pago, términos de pago del técnico).
4. **A quién se le pide una nueva aceptación** y cómo: técnicos ya aprobados (foto), técnicos y clientes ya registrados (términos nuevos).
5. **Plazos definitivos:** respuesta a derechos, cuentas inactivas, documentos rechazados, datos bancarios.
6. **Política de cancelaciones y reembolsos**, si prefiere definirla él.

## 6. Qué hará el equipo técnico con eso

Publicar la versión nueva de cada documento, registrar su huella y vigencia en la base de datos, mostrar a los técnicos ya aprobados un aviso para aceptar lo nuevo, y activar la foto en el perfil público en cuanto cada técnico acepte. Los cambios de pagos se activan solo cuando los textos estén publicados.

## Anexo: documentos de referencia en el repositorio

- `docs/product/BORRADOR_AUTORIZACION_FOTO_PERFIL.md`: borrador de la foto (resumido arriba).
- `docs/product/PLAN_PAGOS_PRODUCCION.md`: plan de pagos reales y liquidación al técnico.
- `docs/production/LEGAL_DRAFTS.md`: borradores anteriores de privacidad y términos, con su marco legal.
- `src/content/legal/documents.ts`: texto exacto de los cinco documentos publicados.
