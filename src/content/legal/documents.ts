// Textos legales publicados. Cambiar un texto exige una versión nueva y una migración que registre su huella (sha256 de "título\ncuerpo").
export const LEGAL_VERSION = "2026-12-03";

export const LEGAL_DOCUMENTS = {
  "terminos": {
    path: "/terminos-y-condiciones",
    title: "Términos y condiciones de SoyFixo",
    version: LEGAL_VERSION,
    sha256: "8912ed61ccccb5faf1a5fcd2d3219049ae1a26ceb005041bef03ea2d250ffce8",
    body: `## 1. Identificación
SoyFixo es una plataforma operada por Lunex SpA, RUT 78.239.674-9, domiciliada en Los Militares 5620, oficina 905, Las Condes, Región Metropolitana, Chile. Contacto: soporte@soyfixo.cl.

## 2. Alcance del servicio
En su etapa inicial, SoyFixo permite crear cuentas, presentar postulaciones de técnicos y, para clientes, publicar solicitudes de servicio y recibir cotizaciones. Actualmente no se procesan cobros ni pagos en la plataforma. El registro es gratuito y cualquier tarifa futura se informará antes de contratar y requerirá aceptación cuando corresponda.

## 3. Naturaleza de la plataforma
SoyFixo facilita el contacto entre clientes y prestadores independientes. Los técnicos son responsables de la ejecución de sus servicios y de cumplir las exigencias de su oficio. La plataforma no garantiza contratación ni ingresos. Lo anterior no excluye las obligaciones ni responsabilidades que la legislación atribuya a Lunex SpA, incluyendo las que correspondan como intermediaria. La denominación de independiente no altera la naturaleza jurídica que resulte de la relación efectiva.

## 4. Cuenta
Debes tener al menos 18 años, proporcionar información veraz y mantenerla actualizada. Protege tus credenciales y avisa a soporte si sospechas un acceso indebido. No puedes suplantar a otras personas ni compartir cuentas de forma que comprometa la seguridad.

## 5. Postulaciones y perfiles
El registro no implica aprobación. La revisión se rige por las Condiciones para técnicos. Los perfiles se publican únicamente tras aprobación y autorización de publicación. La revisión de antecedentes tiene alcance limitado y no constituye garantía de calidad ni certificación oficial.

## 6. Uso permitido
No se permite fraude, acoso, discriminación ilícita, archivos maliciosos, acceso no autorizado, uso de datos ajenos para fines incompatibles ni publicación de contenido que infrinja derechos de terceros. Los usuarios deben respetar la legislación y los derechos de las demás personas.

## 7. Contenido y propiedad intelectual
Cada usuario conserva sus derechos sobre el contenido que aporta y autoriza su uso no exclusivo, limitado a la operación, revisión y presentación del servicio según sus autorizaciones. Debe contar con los permisos correspondientes. Las marcas, software y materiales propios de SoyFixo pertenecen a Lunex SpA o sus licenciantes. No se restringen usos permitidos por ley.

## 8. Restricciones y cierre
Podemos restringir cuentas por incumplimientos objetivos o riesgos de seguridad, de manera proporcional. Comunicaremos las razones y la vía de revisión, salvo impedimento legal o riesgo de seguridad justificado. Puedes solicitar el cierre en soporte@soyfixo.cl; la conservación y eliminación de datos se rigen por la Política de privacidad. El cierre no extingue obligaciones legales pendientes.

## 9. Disponibilidad y responsabilidades
Podemos realizar mantenimiento y corregir errores. No garantizamos disponibilidad ininterrumpida. Los derechos y remedios legales de los usuarios permanecen intactos; ninguna cláusula excluye responsabilidad que no pueda limitarse conforme a la ley chilena.

## 10. Cambios
Publicaremos la versión y fecha correspondientes. Informaremos cambios relevantes y solicitaremos nueva aceptación cuando afecten las condiciones pactadas o la ley lo requiera. No aplicaremos cambios retroactivos en perjuicio del usuario.

## 11. Contacto y legislación
Rige la legislación chilena. Puedes consultar o reclamar en soporte@soyfixo.cl y acudir a SERNAC o a los tribunales competentes cuando corresponda. No se limita tu derecho a ejercer acciones legales ni se impone arbitraje obligatorio.`,
  },
  "privacidad": {
    path: "/privacidad",
    title: "Política de privacidad de SoyFixo",
    version: LEGAL_VERSION,
    sha256: "0772c972d55401d3e0dda8c35907ddc7ea390c83ddcecf0aa32b495135687342",
    body: `## 1. Responsable
Lunex SpA, RUT 78.239.674-9, Los Militares 5620, oficina 905, Las Condes, Región Metropolitana, Chile. Contacto: privacidad@soyfixo.cl.

## 2. Datos y origen
Recibimos directamente los datos que ingresas: nombre, apellido, correo, teléfono; para técnicos, comuna y cobertura, presentación, experiencia, especialidades, disponibilidad, precios de referencia, enlaces y documentos de identidad o acreditación que sean necesarios para verificar el oficio. Cuando publicas una solicitud de servicio, recibimos información del trabajo, comuna, dirección, referencias y fotografías aportadas. También se generan datos de sesión, seguridad y decisiones administrativas. El proveedor de autenticación administra las credenciales; no solicitamos contraseñas por correo. Evita aportar datos de terceros o información sensible innecesaria.

## 3. Finalidades y autorización
Tratamos los datos para registrar y administrar cuentas, revisar postulaciones, verificar antecedentes, responder solicitudes, enviar comunicaciones operativas y proteger la plataforma. Solicitamos autorización expresa e informada cuando corresponda conforme a la Ley 19.628 y aplicamos las habilitaciones legales pertinentes. El tratamiento necesario para nuevas funcionalidades se informará antes de habilitarlas. La negativa a aportar datos imprescindibles puede impedir la prestación de esa funcionalidad; los datos opcionales no son requisito. No vendemos datos personales ni los usamos para publicidad de terceros.

## 4. Publicación y comunicación
Con autorización específica y previa aprobación, el perfil profesional podrá mostrar nombre, presentación, comuna, cobertura, rubros, especialidades, experiencia y precio referencial. No publicamos correo, teléfono ni documentos de verificación. Puedes solicitar retirar la publicación. En los trabajos, los datos estrictamente necesarios podrán compartirse con los participantes autorizados; la dirección exacta no será pública. Los perfiles públicos pueden ser consultados y eventualmente indexados por buscadores.

## 5. Proveedores y transferencias
Podemos utilizar proveedores de infraestructura, autenticación, almacenamiento, correo y DNS: Supabase, Vercel, Resend, Zoho y Cloudflare, según los servicios efectivamente habilitados. Sus operaciones pueden implicar tratamiento fuera de Chile, incluyendo Canadá y Estados Unidos. Limitamos el acceso a lo necesario y exigimos las garantías contractuales y legales aplicables. El personal autorizado accede según sus funciones. Comunicaremos datos a autoridades cuando exista obligación o habilitación legal. No se procesan pagos en el MVP.

## 6. Conservación
Conservamos los datos mientras sean necesarios para su finalidad. Revisamos periódicamente las cuentas sin actividad por 24 meses y avisamos con 30 días de anticipación antes de cerrarlas. Eliminamos los documentos de postulaciones rechazadas o abandonadas una vez cumplidos 90 días desde el rechazo o la última actividad, respectivamente. Los documentos aprobados se revisan y conservan mientras sean necesarios. Los registros de seguridad y auditoría se conservan mientras sean necesarios para proteger la plataforma y cumplir obligaciones legales, con revisión periódica. Podremos conservar información mínima adicional por obligaciones legales o controversias concretas, con acceso restringido y revisión periódica. Las copias de respaldo se mantienen con acceso restringido; si restauramos una, volvemos a aplicar las eliminaciones realizadas.

## 7. Seguridad
Aplicamos medidas de protección acordes al riesgo, incluyendo cifrado en tránsito, controles de acceso y almacenamiento privado de documentos. La inspección de archivos y demás medidas se aplican según las capacidades operativas verificadas. Ante incidentes adoptaremos medidas de contención y comunicaremos a los afectados y autoridades cuando proceda legalmente.

## 8. Derechos
Puedes solicitar información y acceso, rectificación, eliminación o bloqueo en los casos legales y revocar por escrito tu autorización sin efecto retroactivo. También atenderemos solicitudes de oposición y portabilidad en la medida procedente o técnicamente viable, sin perjuicio de los derechos que entren en vigencia posteriormente. Escribe a privacidad@soyfixo.cl; podremos verificar tu identidad proporcionalmente y aceptar solicitudes de representantes acreditados. Nos pronunciaremos en un máximo de dos días hábiles conforme al régimen vigente. Explicaremos cualquier negativa y las vías de reclamación. Actualmente puedes acudir a los tribunales competentes conforme a la Ley 19.628. El cierre de cuenta se solicita por correo.

## 9. Cookies y comunicaciones
Utilizamos tecnologías necesarias para las funcionalidades y seguridad, descritas en la Política de cookies. Las comunicaciones operativas se distinguen de las promocionales, para las cuales se solicitará autorización separada cuando corresponda y se facilitará la baja.

## 10. Menores y modificaciones
El servicio está destinado a mayores de 18 años. Publicaremos la fecha y versión de esta política, notificaremos cambios relevantes y recabaremos nuevas autorizaciones cuando corresponda.`,
  },
  "condiciones-tecnicos": {
    path: "/condiciones-tecnicos",
    title: "Condiciones para técnicos",
    version: LEGAL_VERSION,
    sha256: "ac358be6f6ad2f155c25a1bfffaabcf5e12dffa92a47d3c8c9e306543114cd40",
    body: `Estas condiciones complementan los Términos y condiciones de SoyFixo, operado por Lunex SpA, RUT 78.239.674-9.

## 1. Postulación
El registro es gratuito y no garantiza aprobación, publicación, solicitudes ni ingresos. Debes ser mayor de edad y entregar antecedentes propios, auténticos, suficientes y actualizados. Solo se solicitarán documentos pertinentes al rubro y a la verificación.

## 2. Revisión
SoyFixo podrá pedir aclaraciones y verificar antecedentes mediante procedimientos lícitos. La aprobación acredita únicamente el alcance de la revisión efectuada; no sustituye licencias oficiales ni garantiza desempeño. Podremos rechazar o suspender por criterios objetivos, como información falsa, documentación insuficiente, pérdida de habilitación o riesgo de seguridad. Se informarán las razones y la posibilidad de revisión en soporte@soyfixo.cl, salvo impedimento justificado.

## 3. Perfil profesional
La publicación requiere aprobación y autorización específica. Mantén al día la información profesional; cambios relevantes pueden requerir nueva revisión. Puedes solicitar despublicación. No subas información de terceros sin autorización ni utilices fotografías sobre las que no tengas derechos.

## 4. Obligaciones profesionales
Debes cumplir la normativa tributaria, de seguridad y las certificaciones o autorizaciones exigibles según tu actividad. En cada trabajo, informa de forma clara el alcance, precio y condiciones, respeta lo acordado y protege los datos de clientes. No puedes usar la plataforma para fraude, acoso o discriminación ilícita.

## 5. Independencia y responsabilidad
Los técnicos organizan su actividad profesional de manera independiente, sin perjuicio de la calificación jurídica que corresponda según la relación real. SoyFixo no garantiza demanda ni ingresos. Estas condiciones no excluyen las responsabilidades legales de ninguna parte ni derechos irrenunciables.

## 6. Costos y término
El MVP no cobra por registro ni procesa pagos. Las tarifas, comisiones y condiciones de contratación futuras se informarán antes de su aplicación. Puedes cerrar tu cuenta o solicitar revisión de decisiones escribiendo a soporte@soyfixo.cl. Los datos se gestionan según la Política de privacidad.`,
  },
  "cookies": {
    path: "/cookies",
    title: "Política de cookies",
    version: LEGAL_VERSION,
    sha256: "2f05c411b0d1e136e05c557068069ae1252e985765d492878963604bb96391ca",
    body: `SoyFixo, operado por Lunex SpA, utiliza cookies y tecnologías equivalentes necesarias para la autenticación, continuidad de sesión, protección contra abusos y funcionamiento del servicio. Algunas son gestionadas por proveedores de infraestructura y autenticación.

Las cookies pueden durar una sesión o persistir durante el período necesario para su finalidad. Puedes gestionar o eliminar las cookies desde tu navegador; bloquear las necesarias puede impedir el acceso a la cuenta o ciertas funciones.

En el MVP no se contempla el uso de cookies publicitarias ni de analítica de terceros. Si incorporamos tecnologías opcionales, actualizaremos esta información, habilitaremos controles y solicitaremos consentimiento cuando corresponda antes de activarlas.

Consulta la Política de privacidad o escribe a privacidad@soyfixo.cl.`,
  },
  "aviso-legal": {
    path: "/aviso-legal",
    title: "Aviso legal",
    version: LEGAL_VERSION,
    sha256: "448adccab6d99f43c183bbd0c1e3a27b3330cdcbb4fea4d8ad077a3d1709f1a6",
    body: `SoyFixo es una marca comercial utilizada por Lunex SpA, RUT 78.239.674-9, domiciliada en Los Militares 5620, oficina 905, Las Condes, Región Metropolitana, Chile. Sitio: https://soyfixo.cl. Soporte y reclamos: soporte@soyfixo.cl. Privacidad: privacidad@soyfixo.cl.

El sitio se encuentra en etapa inicial de registro, postulación de técnicos y solicitudes de servicio. No se realizan cobros ni pagos a través del MVP. El uso del servicio se rige por los Términos y condiciones y, cuando corresponda, las Condiciones para técnicos. Los derechos legales de consumidores y titulares de datos no se restringen por este aviso.`,
  },
} as const;

export type LegalDocumentId = keyof typeof LEGAL_DOCUMENTS;
