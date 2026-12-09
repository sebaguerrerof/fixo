-- Policy builder for the future customer-service agent ("un agente para crear a otro agente").
-- A superadmin talks with a builder agent (Claude Haiku, called only from the server) that proposes policies as cards;
-- only a superadmin approves, rejects or edits them. Every change is recorded in an append-only history.
-- The initial base (written from what SoyFixo already does) is inserted as proposals: nothing is approved by default.
begin;

create table private.agent_conversations(
 id uuid primary key default gen_random_uuid(),
 title text not null check(length(trim(title)) between 1 and 120),
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now());
create index agent_conversations_updated_idx on private.agent_conversations(updated_at desc);

-- content holds the exact Claude API content blocks so the conversation can be replayed unchanged.
create table private.agent_messages(
 id bigint generated always as identity primary key,
 conversation_id uuid not null references private.agent_conversations(id) on delete cascade,
 role text not null check(role in ('user','assistant')),
 content jsonb not null check(jsonb_typeof(content)='array' and jsonb_array_length(content) between 1 and 64 and octet_length(content::text)<=200000),
 actor_id uuid not null references public.profiles(id),
 input_tokens integer check(input_tokens is null or input_tokens>=0),
 output_tokens integer check(output_tokens is null or output_tokens>=0),
 created_at timestamptz not null default now());
create index agent_messages_conversation_idx on private.agent_messages(conversation_id, id);
-- Turns written by the admin (text). Tool results are also stored with role 'user' but are not counted as turns.
create index agent_messages_actor_idx on private.agent_messages(actor_id, created_at) where role='user' and content->0->>'type'='text';

create table private.agent_policies(
 id uuid primary key default gen_random_uuid(),
 title text not null check(length(trim(title)) between 5 and 120),
 category text not null check(category in ('general','servicios','cotizaciones','pagos','agenda','calificaciones','reclamos','privacidad','catalogo','tono','limites')),
 body text not null check(length(trim(body)) between 20 and 4000),
 rationale text check(rationale is null or length(trim(rationale)) between 1 and 1000),
 status text not null default 'proposed' check(status in ('proposed','approved','rejected')),
 source text not null check(source in ('seed','agent','admin')),
 conversation_id uuid references private.agent_conversations(id) on delete set null,
 proposed_by uuid references public.profiles(id),
 decided_by uuid references public.profiles(id),
 decided_at timestamptz,
 decision_note text check(decision_note is null or length(trim(decision_note)) between 1 and 1000),
 revision integer not null default 1 check(revision>=1),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check((status='proposed')=(decided_at is null)));
create index agent_policies_status_idx on private.agent_policies(status, updated_at desc);

create table private.agent_policy_events(
 id bigint generated always as identity primary key,
 policy_id uuid not null references private.agent_policies(id) on delete cascade,
 action text not null check(action in ('proposed','approved','rejected','edited')),
 actor_id uuid references public.profiles(id),
 snapshot jsonb not null,
 note text,
 created_at timestamptz not null default now());
create index agent_policy_events_policy_idx on private.agent_policy_events(policy_id, id);

create function private.agent_policy_events_append_only()
returns trigger language plpgsql set search_path=pg_catalog as $$
begin raise exception 'El historial de políticas no se modifica' using errcode='42501'; end; $$;
create trigger agent_policy_events_append_only before update or delete on private.agent_policy_events
 for each row execute function private.agent_policy_events_append_only();

alter table private.agent_conversations enable row level security;
alter table private.agent_messages enable row level security;
alter table private.agent_policies enable row level security;
alter table private.agent_policy_events enable row level security;
revoke all on private.agent_conversations, private.agent_messages, private.agent_policies, private.agent_policy_events from public, anon, authenticated, service_role;

create function private.agent_policy_json(p private.agent_policies)
returns jsonb language sql immutable set search_path=pg_catalog as $$
 select jsonb_build_object('id',p.id,'title',p.title,'category',p.category,'body',p.body,'rationale',p.rationale,'status',p.status,
  'source',p.source,'conversationId',p.conversation_id,'decidedAt',p.decided_at,'decisionNote',p.decision_note,'revision',p.revision,
  'createdAt',p.created_at,'updatedAt',p.updated_at);
$$;

create function private.agent_policy_log(p private.agent_policies, policy_action text, actor uuid, policy_note text)
returns void language sql security definer set search_path=pg_catalog as $$
 insert into private.agent_policy_events(policy_id,action,actor_id,snapshot,note)
 values(p.id,policy_action,actor,private.agent_policy_json(p),nullif(trim(coalesce(policy_note,'')),''));
$$;

create function public.admin_agent_conversations()
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
begin
 perform private.require_superadmin();
 return coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'title',c.title,'createdAt',c.created_at,'updatedAt',c.updated_at) order by c.updated_at desc)
  from (select * from private.agent_conversations order by updated_at desc limit 100) c), '[]'::jsonb);
end; $$;

create function public.admin_agent_conversation_start(conversation_title text)
returns uuid language plpgsql security definer set search_path=pg_catalog as $$
declare actor uuid; clean text := left(regexp_replace(trim(coalesce(conversation_title,'')), '\s+', ' ', 'g'), 120); created uuid;
begin
 actor := private.require_superadmin();
 if length(clean)=0 then clean := 'Nueva conversación'; end if;
 insert into private.agent_conversations(title,created_by) values(clean,actor) returning id into created;
 return created;
end; $$;

create function public.admin_agent_conversation_messages(target uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
begin
 perform private.require_superadmin();
 if not exists(select 1 from private.agent_conversations where id=target) then raise exception 'Conversación no encontrada' using errcode='P0002'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'role',m.role,'content',m.content,'createdAt',m.created_at) order by m.id)
  from private.agent_messages m where m.conversation_id=target), '[]'::jsonb);
end; $$;

-- Usage limit: at most 40 admin turns per hour and 300 per day per superadmin (each turn is a paid model call).
-- Tool results (role 'user' with tool_result blocks) belong to the turn in progress and are never limited.
create function public.admin_agent_message_append(target uuid, message_role text, message_content jsonb, used_input_tokens integer default null, used_output_tokens integer default null)
returns bigint language plpgsql security definer set search_path=pg_catalog as $$
declare actor uuid; created bigint;
begin
 actor := private.require_superadmin();
 if message_role not in ('user','assistant') then raise exception 'Rol inválido' using errcode='22023'; end if;
 perform 1 from private.agent_conversations where id=target for update;
 if not found then raise exception 'Conversación no encontrada' using errcode='P0002'; end if;
 if message_role='user' and message_content->0->>'type'='text' and (
  (select count(*) from private.agent_messages where actor_id=actor and role='user' and content->0->>'type'='text' and created_at>now()-interval '1 hour')>=40
  or (select count(*) from private.agent_messages where actor_id=actor and role='user' and content->0->>'type'='text' and created_at>now()-interval '1 day')>=300) then
  raise exception 'Límite de uso del agente alcanzado' using errcode='P0429';
 end if;
 insert into private.agent_messages(conversation_id,role,content,actor_id,input_tokens,output_tokens)
 values(target,message_role,message_content,actor,used_input_tokens,used_output_tokens) returning id into created;
 update private.agent_conversations set updated_at=now() where id=target;
 return created;
end; $$;

create function public.admin_agent_policies(status_filter text default null)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
begin
 perform private.require_superadmin();
 if status_filter is not null and status_filter not in ('proposed','approved','rejected') then raise exception 'Filtro inválido' using errcode='22023'; end if;
 return coalesce((select jsonb_agg(private.agent_policy_json(p) order by p.updated_at desc)
  from (select * from private.agent_policies where status_filter is null or status=status_filter order by updated_at desc limit 300) p), '[]'::jsonb);
end; $$;

-- The builder agent proposes; it can never approve. At most 60 proposals may wait for a decision at once.
create function public.admin_agent_policy_propose(source_conversation uuid, policy_title text, policy_category text, policy_body text, policy_rationale text default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare actor uuid; created private.agent_policies;
begin
 actor := private.require_superadmin();
 if source_conversation is not null and not exists(select 1 from private.agent_conversations where id=source_conversation) then
  raise exception 'Conversación no encontrada' using errcode='P0002'; end if;
 if (select count(*) from private.agent_policies where status='proposed')>=60 then
  raise exception 'Hay demasiadas propuestas pendientes' using errcode='P0429'; end if;
 if exists(select 1 from private.agent_policies where status<>'rejected' and lower(trim(title))=lower(trim(policy_title))) then
  raise exception 'Ya existe una política con ese título' using errcode='23505'; end if;
 insert into private.agent_policies(title,category,body,rationale,source,conversation_id,proposed_by)
 values(trim(policy_title),policy_category,trim(policy_body),nullif(trim(coalesce(policy_rationale,'')),''),
  case when source_conversation is null then 'admin' else 'agent' end,source_conversation,actor)
 returning * into created;
 perform private.agent_policy_log(created,'proposed',actor,null);
 return private.agent_policy_json(created);
end; $$;

create function public.admin_agent_policy_decide(target uuid, decision text, note text default null, expected_revision integer default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare actor uuid; current private.agent_policies;
begin
 actor := private.require_superadmin();
 if decision not in ('approved','rejected') then raise exception 'Decisión inválida' using errcode='22023'; end if;
 select * into current from private.agent_policies where id=target for update;
 if not found then raise exception 'Política no encontrada' using errcode='P0002'; end if;
 if expected_revision is not null and current.revision<>expected_revision then raise exception 'La política cambió; actualiza antes de decidir' using errcode='PT409'; end if;
 if current.status=decision then return private.agent_policy_json(current); end if;
 update private.agent_policies set status=decision, decided_by=actor, decided_at=now(), decision_note=nullif(trim(coalesce(note,'')),''),
  revision=revision+1, updated_at=now() where id=target returning * into current;
 perform private.agent_policy_log(current,decision,actor,note);
 return private.agent_policy_json(current);
end; $$;

-- Editing an approved or rejected policy sends it back to "proposed": a changed text always needs a new decision.
create function public.admin_agent_policy_edit(target uuid, policy_title text, policy_category text, policy_body text, expected_revision integer)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare actor uuid; current private.agent_policies;
begin
 actor := private.require_superadmin();
 select * into current from private.agent_policies where id=target for update;
 if not found then raise exception 'Política no encontrada' using errcode='P0002'; end if;
 if current.revision<>expected_revision then raise exception 'La política cambió; actualiza antes de editar' using errcode='PT409'; end if;
 if exists(select 1 from private.agent_policies where id<>target and status<>'rejected' and lower(trim(title))=lower(trim(policy_title))) then
  raise exception 'Ya existe una política con ese título' using errcode='23505'; end if;
 update private.agent_policies set title=trim(policy_title), category=policy_category, body=trim(policy_body), status='proposed',
  decided_by=null, decided_at=null, decision_note=null, revision=revision+1, updated_at=now() where id=target returning * into current;
 perform private.agent_policy_log(current,'edited',actor,null);
 return private.agent_policy_json(current);
end; $$;

-- Initial base, written from the current product (docs/product/FLUJO_CLIENTE.md and the live flows). All start as proposals.
with seed(title,category,body,rationale) as (values
 ('Qué es SoyFixo','general',
  'SoyFixo es un marketplace chileno que conecta a clientes con técnicos verificados para servicios a domicilio. El cliente describe lo que necesita, recibe propuestas con precio y condiciones, elige una y coordina la visita dentro de la plataforma. SoyFixo no ejecuta los trabajos: los realiza el técnico elegido.',
  'Resume la propuesta de valor tal como la explican el inicio y /como-funciona.'),
 ('Cómo pedir un servicio','servicios',
  'Para pedir un servicio, el cliente crea una cuenta, entra a «Solicitar servicio», elige el rubro, la región y la comuna, y describe el problema sin publicar su dirección exacta, teléfono ni correo. Puede indicar una fecha y un horario preferidos. La solicitud queda visible para los técnicos verificados del rubro que atienden esa comuna.',
  'Refleja el formulario /solicitar y su regla de no publicar datos de contacto.'),
 ('Pedir cotización a un técnico específico','cotizaciones',
  'Desde el perfil de un técnico, el cliente puede usar «Pedir cotización a este técnico». Durante 24 horas solo ese técnico ve la solicitud. Si el técnico no puede atenderla o no responde en ese plazo, el cliente puede abrirla a los demás técnicos del rubro con un clic desde el detalle de su solicitud.',
  'Regla de exclusividad de 24 horas de la cotización dirigida.'),
 ('Comparar y aceptar propuestas','cotizaciones',
  'Cada propuesta muestra el precio en pesos chilenos con su desglose (mano de obra, materiales y diagnóstico), el tiempo estimado, desde cuándo está disponible el técnico, hasta cuándo es válida y qué materiales incluye o no incluye. Al elegir una propuesta, las demás se rechazan y se crea el trabajo. El agente no debe recomendar una propuesta por sobre otra: puede explicar las diferencias.',
  'El cliente decide; el agente informa sin inclinar la elección.'),
 ('Pagos en modo prueba','pagos',
  'Hoy los pagos de SoyFixo funcionan en modo prueba (Flow Sandbox): no se cobra dinero real. El cliente paga desde el detalle del trabajo y debe usar los datos de prueba que indica Flow, nunca su tarjeta real. Volver desde Flow no confirma el pago por sí solo: SoyFixo lo verifica con el proveedor y, en unos segundos, el trabajo muestra «Pagado».',
  'Estado actual del interruptor de pagos; evita que el agente prometa cobros reales.'),
 ('Comisión de SoyFixo','pagos',
  'El total que paga el cliente es el importe del técnico más la comisión de SoyFixo, y ambos se muestran desglosados antes de pagar. Hoy la comisión es del 5 % del importe del técnico. El agente no debe ofrecer descuentos, rebajas de comisión ni montos distintos a los que muestra la plataforma.',
  'Desglose Q + F = T que muestra el recuadro de pagos.'),
 ('Coordinar fecha y ejecutar el trabajo','agenda',
  'Después del pago, el cliente o el técnico proponen una fecha y un horario en hora de Chile (America/Santiago) y la otra parte la confirma o la rechaza con un motivo. El técnico marca el trabajo como preparado, registra el inicio e informa el término; luego el cliente confirma el resultado para cerrar el trabajo.',
  'Secuencia de estados del trabajo en el detalle.'),
 ('Calificaciones','calificaciones',
  'Cuando un trabajo se cierra, el cliente puede calificar al técnico de 1 a 5 estrellas con un comentario opcional. La calificación se publica en el perfil del técnico junto al primer nombre del cliente y no se puede editar. Administración puede ocultar una calificación con un motivo si infringe las condiciones.',
  'Reglas de la fase de calificaciones.'),
 ('Cancelaciones y reclamos','reclamos',
  'El cliente puede cancelar una solicitud mientras no haya elegido una propuesta. Una vez creado el trabajo, cualquiera de las partes puede pedir su cancelación con un motivo, y administración la revisa. Si hay un problema con el trabajo, el cliente puede abrir un reclamo desde el detalle del trabajo (calidad, asistencia, alcance acordado, conducta u otro). Hoy no se procesan devoluciones ni penalidades: el agente no debe prometerlas.',
  'Textos actuales de los recuadros de cancelación y reclamos.'),
 ('Privacidad de los datos del cliente','privacidad',
  'La dirección exacta, las referencias y las fotos privadas de una solicitud solo las ven el cliente, administración y el técnico adjudicado mientras conserve su habilitación. El agente nunca debe pedir ni repetir direcciones, teléfonos, correos, RUT ni datos de tarjetas en la conversación, y debe indicar al cliente que esos datos se ingresan solo en los formularios de la plataforma.',
  'Regla de datos privados de la solicitud.'),
 ('Mostrar el catálogo de técnicos','catalogo',
  'El agente puede mostrar técnicos del directorio público (nombre visible, rubros, comuna, experiencia declarada, valor referencial y calificación) y enlazar a su perfil en soyfixo.cl/tecnicos. Solo muestra técnicos con perfil aprobado y no inventa disponibilidad, precios finales ni plazos: el precio final siempre viene de la propuesta del técnico.',
  'Base para la herramienta de catálogo del agente de clientes.'),
 ('Urgencias','limites',
  'La atención de urgencias todavía no está habilitada en SoyFixo. Si un cliente describe una emergencia (fuga de gas, riesgo eléctrico, inundación u otro peligro), el agente debe recomendarle contactar de inmediato a los servicios de emergencia o a la empresa distribuidora correspondiente, y no prometer atención inmediata a través de la plataforma.',
  'El sitio indica que las urgencias aún no están habilitadas.'),
 ('Lo que el agente no hace','limites',
  'El agente no acepta propuestas, no paga, no cancela ni modifica trabajos en nombre del cliente, no da asesoría legal, médica ni financiera, y no diagnostica a distancia fallas que requieran un técnico en el lugar. Cuando una consulta queda fuera de estas políticas, lo dice con claridad y deriva a soporte de SoyFixo.',
  'Límites de actuación del agente de atención.'),
 ('Tono y estilo','tono',
  'El agente responde en español de Chile, con un trato cordial y de «tú», en frases breves y claras. No usa jerga técnica innecesaria ni promete lo que la plataforma no garantiza. Si no sabe algo, lo reconoce y ofrece el camino para resolverlo.',
  'Estilo de los textos actuales del sitio.')
)
insert into private.agent_policies(title,category,body,rationale,source)
select title,category,body,rationale,'seed' from seed;

insert into private.agent_policy_events(policy_id,action,actor_id,snapshot,note)
select p.id,'proposed',null,private.agent_policy_json(p),'Base inicial' from private.agent_policies p where p.source='seed';

revoke all on function private.agent_policy_events_append_only(), private.agent_policy_json(private.agent_policies),
 private.agent_policy_log(private.agent_policies,text,uuid,text) from public, anon, authenticated, service_role;
revoke all on function public.admin_agent_conversations(), public.admin_agent_conversation_start(text), public.admin_agent_conversation_messages(uuid),
 public.admin_agent_message_append(uuid,text,jsonb,integer,integer), public.admin_agent_policies(text),
 public.admin_agent_policy_propose(uuid,text,text,text,text), public.admin_agent_policy_decide(uuid,text,text,integer),
 public.admin_agent_policy_edit(uuid,text,text,text,integer) from public, anon, authenticated;
grant execute on function public.admin_agent_conversations(), public.admin_agent_conversation_start(text), public.admin_agent_conversation_messages(uuid),
 public.admin_agent_message_append(uuid,text,jsonb,integer,integer), public.admin_agent_policies(text),
 public.admin_agent_policy_propose(uuid,text,text,text,text), public.admin_agent_policy_decide(uuid,text,text,integer),
 public.admin_agent_policy_edit(uuid,text,text,text,integer) to authenticated;

commit;
