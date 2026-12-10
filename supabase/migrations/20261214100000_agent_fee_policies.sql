-- Agent policies for the service fee. The customer pays it; the technician never does.
-- The seeded "Comisión de SoyFixo" proposal still said a flat 5 %: it is rewritten only while it is still a proposal (an approved text is never touched).
-- The new policies are proposals: nothing reaches the chat until the owner approves them in /admin/agente.
begin;
set local lock_timeout='5s'; set local statement_timeout='60s';

with changed as (
 update private.agent_policies set
  body='La tarifa de servicio de SoyFixo la paga el cliente, no el técnico: el técnico recibe el 100 % del importe que acordó y el cliente paga ese importe más la tarifa. Ambos montos se muestran desglosados antes de pagar. El agente no debe ofrecer descuentos, rebajas de tarifa ni montos distintos a los que muestra la plataforma, y nunca debe decir que el técnico paga comisión.',
  rationale='Desglose Q + F = T que muestra el recuadro de pagos. La tarifa la paga el cliente.',
  revision=revision+1, updated_at=now()
 where source='seed' and title='Comisión de SoyFixo' and status='proposed' and body like '%del 5 %%'
 returning *)
insert into private.agent_policy_events(policy_id,action,actor_id,snapshot,note)
select id,'edited',null,private.agent_policy_json(c),'La tarifa la paga el cliente; se retira la cifra fija del 5 %' from changed c;

with seed(title,category,body,rationale) as (values
 ('Cómo se calcula la tarifa de servicio','pagos',
  'La tarifa de servicio depende del rubro del trabajo: cada rubro tiene su propio porcentaje sobre el importe del técnico. Tiene un mínimo y un máximo por trabajo, y en un trabajo pequeño nunca supera una parte acotada de su importe. Durante el lanzamiento puede haber un descuento temporal. El valor exacto de cada trabajo siempre lo muestra el desglose antes de pagar: el agente no calcula ni promete montos y remite a ese desglose.',
  'Evita que el agente cite cifras que cambian con cada versión de tarifas; el desglose es la fuente.'),
 ('Lo que ve el técnico sobre la tarifa','pagos',
  'Al técnico se le muestra solo el importe que acordó y recibe completo: no ve porcentajes ni el total que paga el cliente, y no paga comisión. Si un técnico pregunta por la comisión, el agente le explica que la tarifa de servicio la paga el cliente y que él recibe el 100 % del importe acordado.',
  'Mensaje único para el técnico, el mismo del panel del trabajo y de la postulación.'),
 ('Tarifas por rubro (propuesta de cifras)','pagos',
  'Propuesta de la hoja de comisiones, que no debe usarse hasta que se publique la tarifa en administración: gasfitería 12 %, electricidad 12 %, cerrajería 15 %, electrodomésticos 10 %, climatización 8 %, jardinería 8 % y otros rubros 10 %, con tarifa mínima de $2.990 y máxima de $25.000 por trabajo. Si se aprueba, el agente puede mencionar el porcentaje del rubro como referencia, aclarando que el monto exacto lo muestra el desglose antes de pagar.',
  'Cifras de la hoja «Comisiones»; aprobar solo cuando coincidan con lo publicado en /admin/comisiones.')
), ins as (
 insert into private.agent_policies(title,category,body,rationale,source)
 select title,category,body,rationale,'seed' from seed s
 where not exists(select 1 from private.agent_policies p where p.title=s.title)
 returning *)
insert into private.agent_policy_events(policy_id,action,actor_id,snapshot,note)
select id,'proposed',null,private.agent_policy_json(i),'Base inicial de tarifas' from ins i;

commit;
