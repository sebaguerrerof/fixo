-- Self-healing inspection queue: a document left uninspected because the worker failed 5 times is retried later instead of staying dead.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';

create or replace function public.claim_professional_inspection()
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare job private.inspection_jobs; path text;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Worker requerido' using errcode='42501'; end if;
 update private.inspection_jobs set state='dead',lease_token=null,lease_until=null,updated_at=now(),failure_code='attempts_exhausted'
 where state='leased' and lease_until<now() and attempts>=5;
 -- Watchdog: a document that is still uninspected after its retries ran out (the worker or ClamAV was down) is queued again
 -- after 30 minutes, so no document stays uninspected for good. Clean and unsafe documents are never touched.
 update private.inspection_jobs j set state='pending',attempts=0,available_at=now(),lease_token=null,lease_until=null,failure_code=null,updated_at=now()
 from public.technician_documents d where d.id=j.document_id and j.state='dead' and j.updated_at<now()-interval '30 minutes'
 and d.current_document and d.inspection_status in ('quarantined','error');
 select j.* into job from private.inspection_jobs j join public.technician_documents d on d.id=j.document_id
 where d.current_document and d.inspection_status in ('quarantined','error') and j.attempts<5
 and ((j.state='pending' and j.available_at<=now()) or (j.state='leased' and j.lease_until<now()))
 order by j.available_at,j.document_id for update of j skip locked limit 1;
 if not found then return null; end if;
 update private.inspection_jobs set state='leased',attempts=attempts+1,lease_token=gen_random_uuid(),lease_until=now()+interval '5 minutes',updated_at=now()
 where document_id=job.document_id returning * into job;
 select storage_path into path from public.technician_documents where id=job.document_id;
 return jsonb_build_object('document_id',job.document_id,'storage_path',path,'lease_token',job.lease_token,'lease_until',job.lease_until,'attempt',job.attempts);
end; $$;
commit;
