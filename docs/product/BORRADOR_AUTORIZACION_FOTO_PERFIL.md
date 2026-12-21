# Borrador para revisión del abogado: foto de perfil en el perfil público

> Estado: **borrador de trabajo, no publicado**. El texto definitivo lo define el abogado. Nada de esto está en el sitio ni en la base de datos.

## Por qué se necesita

Hoy los técnicos pueden subir una foto de perfil, el equipo la revisa y pasa por el antivirus. Aun así **no se muestra en la página pública**, porque la autorización de publicación vigente (`publicacion`, versión 2026-12-03) no menciona la foto y el sistema, por diseño, solo publica una foto si el técnico aceptó una versión que la incluya expresamente.

La sección 4 de la Política de privacidad dice hoy:

> Con autorización específica y previa aprobación, el perfil profesional podrá mostrar nombre, presentación, comuna, cobertura, rubros, especialidades, experiencia y precio referencial. No publicamos correo, teléfono ni documentos de verificación. Puedes solicitar retirar la publicación. [...]

Además, el precio referencial ya no se muestra (la cotización define el valor); conviene retirarlo de esa lista al mismo tiempo.

## Propuesta de cambio para la sección 4 (a ajustar por el abogado)

> Con autorización específica y previa aprobación, el perfil profesional podrá mostrar nombre, **fotografía de perfil**, presentación, comuna, cobertura, rubros, especialidades y experiencia. **La fotografía es opcional y será visible para cualquier persona que acceda al sitio mientras tu perfil esté publicado.** No publicamos correo, teléfono ni documentos de verificación. Puedes solicitar retirar la publicación, **incluida tu fotografía, o reemplazarla, en cualquier momento.** [...]

## Propuesta para la casilla de autorización al enviar la postulación

Hoy: «Autorizo que SoyFixo publique, si mi postulación es aprobada, los campos profesionales indicados en la Política de privacidad.»

Propuesta: «Autorizo que SoyFixo publique, si mi postulación es aprobada, los campos profesionales indicados en la Política de privacidad, **incluida mi fotografía de perfil si la subí**.»

## Preguntas para el abogado

1. ¿La redacción propuesta basta como autorización específica para publicar la foto, o prefiere una casilla separada solo para la foto?
2. ¿Los técnicos ya aprobados deben **aceptar de nuevo** la versión nueva para que su foto se publique (es lo que propongo), o basta un aviso?
3. ¿Hay que informar algo adicional por tratarse de una imagen del rostro (Ley 19.628 y, según corresponda, la Ley 21.719)? ¿Plazo para retirarla cuando el técnico lo pida?
4. ¿Se mantiene la mención al precio referencial o se retira, dado que ya no se publica?

## Qué haría el equipo técnico una vez aprobado el texto

1. Publicar la versión nueva de la autorización con la marca «incluye foto» (migración de base de datos y texto del sitio).
2. Agregar en el panel de los técnicos ya aprobados un aviso con un botón para aceptar la versión nueva.
3. En cuanto cada técnico acepte, su foto aparece sola en el perfil público y en las tarjetas.

## Ya implementado (no es texto legal)

En el formulario de postulación, junto a «Subir foto», el técnico ve un aviso informativo: la foto, si su perfil es aprobado, aparecerá en su perfil público visible para cualquiera, y es opcional. Conviene que el abogado también revise esa frase.
