-- A technician could send an application without its mandatory documents, which administration could never approve.
create or replace function public.submit_professional_application(expected_revision integer,consent boolean,operation_id uuid)
returns integer language plpgsql security definer set search_path=pg_catalog as $$
declare a private.technician_applications; rules uuid[];
begin
 if not private.is_active_account() then raise exception 'Cuenta no habilitada' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(71301422);
 if exists(select 1 from private.professional_events e where e.operation_id=submit_professional_application.operation_id and actor_id=auth.uid() and action='application_submitted') then
 return (select revision from private.technician_applications where technician_id=auth.uid()); end if;
 select * into a from private.technician_applications where technician_id=auth.uid() for update;
 if a.technician_id is null or a.revision is distinct from expected_revision then raise exception 'Versión desactualizada' using errcode='PT409'; end if;
 if a.state not in ('draft','needs_information','rejected') or consent is distinct from true or a.primary_category is null
 or not exists(select 1 from public.technician_profiles where user_id=auth.uid() and char_length(trim(headline))>=5 and char_length(trim(bio))>=20 and cardinality(coverage_areas)>0)
 or char_length(trim(a.availability))<3 then raise exception 'Postulación incompleta' using errcode='22023'; end if;
 rules:=array(select id from private.category_requirements where category_id=a.primary_category and active order by id);
 if cardinality(rules)=0 then raise exception 'El rubro aún no tiene criterios de revisión configurados' using errcode='22023'; end if;
 -- Every mandatory criterion needs a current document that was neither rejected nor found unsafe. Inspection may still be pending.
 if exists(select 1 from private.category_requirements r where r.id=any(rules) and r.required
  and not exists(select 1 from public.technician_documents d where d.technician_id=auth.uid() and d.requirement_id=r.id
   and d.current_document and d.status<>'rejected' and d.inspection_status<>'unsafe')) then
 raise exception 'Faltan documentos obligatorios' using errcode='22023'; end if;
 update private.technician_applications set state='submitted',revision=revision+1,requirement_snapshot=rules,consent_at=now(),submitted_at=now(),approved_fingerprint=null,updated_at=now() where technician_id=auth.uid();
 update public.technician_profiles set status='pending_verification',submitted_at=now() where user_id=auth.uid();
 insert into private.professional_events(technician_id,actor_id,action,previous_state,next_state,reason,operation_id)
 values(auth.uid(),auth.uid(),'application_submitted',a.state,'submitted','Consentimiento y envío a revisión',operation_id);
 return a.revision+1;
end;
$$;
