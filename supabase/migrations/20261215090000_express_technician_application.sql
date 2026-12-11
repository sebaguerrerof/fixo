-- Express technician onboarding: the only mandatory item is the identity document (plus the publication authorization).
-- The presentation, experience, availability, price and portfolio become optional, and once the application is approved they
-- can be edited without losing the publication. What stays under review is what makes a technician trustworthy:
-- identity (name), documents, and the trades they offer.

-- The approval fingerprint now covers only the reviewed facts. Editing the optional profile text does not invalidate an approval.
create or replace function private.professional_fingerprint(target uuid)
returns text language sql stable security definer set search_path=pg_catalog as $$
 select md5(jsonb_build_object('name',p.full_name,
 'categories',(select jsonb_agg(category_id order by category_id) from public.technician_categories where technician_id=target),
 'primary',a.primary_category)::text)
 from public.technician_profiles t join public.profiles p on p.id=t.user_id
 join private.technician_applications a on a.technician_id=t.user_id where t.user_id=target;
$$;

-- Existing approvals were stamped with the previous (wider) fingerprint; restamp them so they stay published.
update private.technician_applications set approved_fingerprint=private.professional_fingerprint(technician_id) where state='approved';

-- Submission: identity document, trade, coverage and the publication authorization. The text fields are optional.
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
 or not exists(select 1 from public.technician_profiles where user_id=auth.uid() and cardinality(coverage_areas)>0) then raise exception 'Postulación incompleta' using errcode='22023'; end if;
 rules:=array(select id from private.category_requirements where category_id=a.primary_category and active order by id);
 if cardinality(rules)=0 then raise exception 'El rubro aún no tiene criterios de revisión configurados' using errcode='22023'; end if;
 -- Every mandatory criterion needs a current document that was neither rejected nor found unsafe. Inspection may still be pending.
 if exists(select 1 from private.category_requirements r where r.id=any(rules) and r.required
  and not exists(select 1 from public.technician_documents d where d.technician_id=auth.uid() and d.requirement_id=r.id
   and d.current_document and d.status<>'rejected' and d.inspection_status<>'unsafe')) then
 raise exception 'Faltan documentos obligatorios' using errcode='22023'; end if;
 if not exists(select 1 from private.legal_acceptances x join private.legal_documents d on d.document=x.document and d.version=x.version
  where x.user_id=auth.uid() and d.document='publicacion' and d.active) then
 raise exception 'Falta la autorización de publicación' using errcode='22023'; end if;
 update private.technician_applications set state='submitted',revision=revision+1,requirement_snapshot=rules,consent_at=now(),submitted_at=now(),approved_fingerprint=null,updated_at=now() where technician_id=auth.uid();
 update public.technician_profiles set status='pending_verification',submitted_at=now() where user_id=auth.uid();
 insert into private.professional_events(technician_id,actor_id,action,previous_state,next_state,reason,operation_id)
 values(auth.uid(),auth.uid(),'application_submitted',a.state,'submitted','Consentimiento y envío a revisión',operation_id);
 return a.revision+1;
end;
$$;

-- Saving: same validation as before. When the application is approved and the trades (the reviewed facts) did not change,
-- the optional profile text is updated in place and the technician stays published. Any change to the trades goes back to review.
create or replace function public.save_professional_application(payload jsonb,expected_revision integer,operation_id uuid)
returns integer language plpgsql security definer set search_path=pg_catalog as $$
declare a private.technician_applications; item text; result integer; before_state text; keep boolean;
begin
 if not private.is_active_account() or not exists(select 1 from public.profiles where id=auth.uid() and role='technician') then raise exception 'Operación no autorizada' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(71301422);
 if exists(select 1 from private.professional_events where professional_events.operation_id=save_professional_application.operation_id and actor_id=auth.uid() and action='draft_saved') then
 return (select revision from private.technician_applications where technician_id=auth.uid()); end if;
 select * into a from private.technician_applications where technician_id=auth.uid() for update;
 if a.technician_id is null or a.revision is distinct from expected_revision then raise exception 'Versión desactualizada' using errcode='PT409'; end if;
 if exists(select 1 from public.technician_profiles where user_id=auth.uid() and status in ('suspended','temporarily_suspended','banned')) then raise exception 'Perfil suspendido' using errcode='42501'; end if;
 if payload is null or jsonb_typeof(payload)<>'object'
 or char_length(trim(coalesce(payload->>'city',''))) not between 2 and 80
 or char_length(coalesce(payload->>'headline',''))>180 or char_length(coalesce(payload->>'bio',''))>2000
 or char_length(coalesce(payload->>'availability',''))>500
 or coalesce(payload->>'years','') !~ '^\d{1,2}$' or (payload->>'years')::integer>80
 or coalesce(payload->>'price','') !~ '^\d{1,8}$' or (payload->>'price')::integer>10000000
 or jsonb_typeof(payload->'categories') is distinct from 'array' or jsonb_array_length(payload->'categories') not between 1 and 8
 or jsonb_typeof(payload->'coverage') is distinct from 'array' or jsonb_array_length(payload->'coverage')>20
 or jsonb_typeof(payload->'specialties') is distinct from 'array' or jsonb_array_length(payload->'specialties')>20
 or jsonb_typeof(payload->'portfolio') is distinct from 'array' or jsonb_array_length(payload->'portfolio')>10
 then raise exception 'Datos inválidos' using errcode='22023'; end if;
 if not exists(select 1 from jsonb_array_elements_text(payload->'categories') v where v=payload->>'primaryCategory') then raise exception 'Rubro principal inválido' using errcode='22023'; end if;
 for item in select jsonb_array_elements_text(payload->'portfolio') loop
 if item !~ '^https://[^[:space:]@]+$' or char_length(item)>500 then raise exception 'Enlace inválido' using errcode='22023'; end if; end loop;
 before_state:=a.state;
 keep:=a.state='approved' and a.approved_fingerprint is not distinct from private.professional_fingerprint(auth.uid())
  and a.primary_category is not distinct from payload->>'primaryCategory'
  and array(select category_id from public.technician_categories where technician_id=auth.uid() order by 1)
   =array(select distinct v from jsonb_array_elements_text(payload->'categories') v order by 1);
 update public.technician_profiles set city=trim(payload->>'city'),headline=coalesce(payload->>'headline',''),bio=coalesce(payload->>'bio',''),
 coverage_areas=private.metadata_array(payload,'coverage'),years_of_experience=(payload->>'years')::integer,starting_price_clp=(payload->>'price')::integer,
 status=case when keep then status else 'draft' end,verified_at=case when keep then verified_at else null end where user_id=auth.uid();
 if not keep then
 delete from public.technician_categories where technician_id=auth.uid();
 for item in select jsonb_array_elements_text(payload->'categories') loop
 insert into public.technician_categories values(auth.uid(),item) on conflict do nothing; end loop;
 end if;
 delete from public.technician_specialties where technician_id=auth.uid();
 for item in select jsonb_array_elements_text(payload->'specialties') loop
 insert into public.technician_specialties(technician_id,name) values(auth.uid(),trim(item)) on conflict do nothing; end loop;
 update private.technician_applications set revision=revision+1,state=case when keep then state else 'draft' end,primary_category=payload->>'primaryCategory',availability=coalesce(payload->>'availability',''),
 portfolio=array(select jsonb_array_elements_text(payload->'portfolio')),approved_fingerprint=case when keep then approved_fingerprint else null end,updated_at=now(),
 review_reason=case when keep then review_reason else null end where technician_id=auth.uid() returning revision into result;
 insert into private.professional_events(technician_id,actor_id,action,previous_state,next_state,reason,operation_id)
 values(auth.uid(),auth.uid(),'draft_saved',before_state,case when keep then before_state else 'draft' end,
 case when keep then 'Perfil actualizado; no cambió lo verificado' else 'Antecedentes profesionales actualizados' end,operation_id);
 return result;
end;
$$;

-- The presentation, experience, price, coverage and specialties are no longer reviewed facts, so editing them must not
-- send an approved technician back to review. Identity (name) and the trades (technician_categories) still do.
drop trigger if exists invalidate_professional_details on public.technician_profiles;
drop trigger if exists invalidate_professional_specialties on public.technician_specialties;
