-- The administrator can approve an application that went back to draft after being submitted, as long as the technician's consent
-- stands (consent_at is set and the active publication authorization is accepted). Requirements and documents are still verified.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';

create or replace function public.admin_decide_professional_application(target uuid,decision text,expected_revision integer,reason text,operation_id uuid)
returns integer language plpgsql security definer set search_path=pg_catalog as $$
declare actor_role public.app_role; a private.technician_applications; next_status public.technician_status;
begin
 actor_role:=private.require_administrator();
 if target=auth.uid() then raise exception 'No puedes revisar tu postulación' using errcode='42501'; end if;
 if decision not in ('approved','rejected','needs_information','suspended') or char_length(trim(reason)) not between 3 and 1000 then raise exception 'Decisión inválida' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(71301422);
 if exists(select 1 from private.professional_events e where e.operation_id=admin_decide_professional_application.operation_id and actor_id=auth.uid() and technician_id=target and action='application_decided') then
 return (select revision from private.technician_applications where technician_id=target); end if;
 select * into a from private.technician_applications where technician_id=target for update;
 if a.technician_id is null or a.revision is distinct from expected_revision then raise exception 'Versión desactualizada' using errcode='PT409'; end if;
 if not exists(select 1 from public.profiles where id=target and role='technician' and account_status='active') then raise exception 'Cuenta no habilitada' using errcode='42501'; end if;
 -- An application sent back to draft by a later edit can still be approved while the technician's consent stands:
 -- it was given on submission and the publication authorization he accepted is still the active version.
 if ((decision='approved' and a.state<>'submitted'
 and not (a.state='draft' and a.consent_at is not null and exists(select 1 from private.legal_acceptances x join private.legal_documents d on d.document=x.document and d.version=x.version
  where x.user_id=target and d.document='publicacion' and d.active)))
 or (decision='rejected' and a.state<>'submitted')
 or (decision='needs_information' and a.state not in ('submitted','suspended'))) then raise exception 'Postulación fuera de revisión' using errcode='22023'; end if;
 if decision='approved' and not private.professional_requirements_satisfied(target) then raise exception 'Faltan requisitos o documentos revisados' using errcode='42501'; end if;
 if decision='suspended' and a.state<>'approved' then raise exception 'Solo una postulación aprobada puede suspenderse' using errcode='22023'; end if;
 next_status:=case decision when 'approved' then 'active' when 'needs_information' then 'needs_information' when 'suspended' then 'suspended' else 'rejected' end;
 update private.technician_applications set state=decision,revision=revision+1,review_reason=reason,reviewed_at=now(),
 approved_fingerprint=case when decision='approved' then private.professional_fingerprint(target) end,updated_at=now() where technician_id=target;
 update public.technician_profiles set status=next_status,verified_at=case when decision='approved' then now() else null end where user_id=target;
 insert into private.professional_events(technician_id,actor_id,action,previous_state,next_state,reason,operation_id)
 values(target,auth.uid(),'application_decided',a.state,decision,reason,operation_id);
 return a.revision+1;
end;
$$;
commit;
