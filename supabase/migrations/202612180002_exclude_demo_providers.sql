-- Prevent demo-marked shops from receiving automatic repair assignments.
create or replace function public.assign_nearest_repair_provider(
  p_request_id uuid,p_latitude double precision,p_longitude double precision
) returns table(assigned boolean,provider_code text,distance_km numeric,reason text)
language plpgsql security definer set search_path=public as $$
declare
  v_provider text;
  v_distance numeric(8,2);
  v_request public.service_requests%rowtype;
begin
  if p_latitude is null or p_longitude is null
     or p_latitude not between -90 and 90 or p_longitude not between -180 and 180 then
    update public.service_requests
      set request_details=request_details || jsonb_build_object('providerRouting',jsonb_build_object('state','needs_location','checkedAt',now())),
          updated_at=now()
      where id=p_request_id and request_type='repair';
    return query select false,null::text,null::numeric,'needs_location'::text;
    return;
  end if;

  select * into v_request from public.service_requests where id=p_request_id and request_type='repair' for update;
  if not found then raise exception 'Repair request not found'; end if;

  select p.provider_code,
    (6371 * 2 * asin(least(1,sqrt(
      power(sin(radians(p.latitude-p_latitude)/2),2) +
      cos(radians(p_latitude))*cos(radians(p.latitude))*
      power(sin(radians(p.longitude-p_longitude)/2),2)
    ))))::numeric(8,2)
  into v_provider,v_distance
  from public.service_providers p
  where p.status=1 and p.is_demo=false and p.latitude is not null and p.longitude is not null
    and p.coverage_radius_km is not null
    and (p.services_offered is null or p.services_offered ilike '%repair%')
    and (6371 * 2 * asin(least(1,sqrt(
      power(sin(radians(p.latitude-p_latitude)/2),2) +
      cos(radians(p_latitude))*cos(radians(p.latitude))*
      power(sin(radians(p.longitude-p_longitude)/2),2)
    )))) <= p.coverage_radius_km
  order by
    (6371 * 2 * asin(least(1,sqrt(
      power(sin(radians(p.latitude-p_latitude)/2),2) +
      cos(radians(p_latitude))*cos(radians(p.latitude))*
      power(sin(radians(p.longitude-p_longitude)/2),2)
    )))) asc
  limit 1;

  if v_provider is null or v_distance is null then
    update public.service_requests
      set request_details=request_details || jsonb_build_object('providerRouting',jsonb_build_object('state','unmatched','checkedAt',now())),
          updated_at=now()
      where id=p_request_id;
    return query select false,null::text,null::numeric,'no_provider_in_coverage'::text;
    return;
  end if;

  update public.request_assignments set active=false
    where service_request_id=p_request_id and active and provider_code is not null;
  insert into public.request_assignments(service_request_id,provider_code,assigned_by,active,assigned_method,distance_km)
    values(p_request_id,v_provider,null,true,'automatic_nearest',v_distance);
  update public.service_requests
    set status=case when status in ('submitted','under_review') then 'assigned' else status end,
        request_details=request_details || jsonb_build_object('providerRouting',jsonb_build_object(
          'state','assigned','method','automatic_nearest','providerCode',v_provider,'distanceKm',v_distance,'checkedAt',now()
        )),updated_at=now()
    where id=p_request_id;
  update public.repair_bookings rb set provider_code=v_provider
    from public.repair_requests rr
    where rr.id=rb.repair_request_id and rr.submission_id=v_request.questionnaire_submission_id;
  update public.doorstep_bookings set provider_code=v_provider,booking_status='assigned',updated_at=now()
    where service_request_id=p_request_id;
  return query select true,v_provider,v_distance,'assigned'::text;
end;
$$;
revoke all on function public.assign_nearest_repair_provider(uuid,double precision,double precision) from public,anon,authenticated;
grant execute on function public.assign_nearest_repair_provider(uuid,double precision,double precision) to service_role;
