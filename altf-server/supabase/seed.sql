-- 개발·시연용 샘플 상품입니다. (은행명은 원페이저처럼 가상의 A·B·C·D로 표기)
-- 상품 테이블이 비어 있을 때만 한 번 입력하며, 다시 실행해도 기존 데이터를 지우거나 덮어쓰지 않습니다.
-- 가상의 상품이 실제 공시 상품과 섞여 보이지 않도록 "숨김" 상태로 넣습니다. (관리자 화면에서 노출로 바꿀 수 있음)
-- 실제 은행 상품은 서버가 금감원 오픈 API에서 실시간으로 받아 보여 줍니다.
do $$
declare pid bigint;
begin
  if exists (select 1 from public.products) then
    return;
  end if;

  -- 적금 4종 (원페이저 비교 화면 예시: 월 30만 원 × 12개월)
  insert into public.products (product_type, fin_co_no, fin_prdt_cd, bank_name, product_name, join_way, join_member, special_condition, etc_note, max_limit)
  values ('savings', 'SAMPLE-A', 'A-SAV-01', 'A은행', 'A 스마트 적금', '인터넷,스마트폰', '실명의 개인',
          '1. 급여이체 실적 0.3%p 2. 카드 결제 실적 0.2%p', '샘플 데이터', 1000000)
  returning id into pid;
  insert into public.product_options (product_id, save_term, interest_type, reserve_type, base_rate, max_rate) values
    (pid, 6, 'S', 'S', 2.80, 3.30), (pid, 12, 'S', 'S', 3.00, 3.50), (pid, 24, 'S', 'S', 3.10, 3.60);
  insert into public.preferential_conditions (product_id, label, rate, sort_order) values
    (pid, '급여이체 실적', 0.30, 1), (pid, '카드 결제 실적', 0.20, 2);

  insert into public.products (product_type, fin_co_no, fin_prdt_cd, bank_name, product_name, join_way, join_member, special_condition, etc_note, max_limit)
  values ('savings', 'SAMPLE-B', 'B-SAV-01', 'B저축은행', 'B 정기적금', '영업점,스마트폰', '실명의 개인',
          '1. 첫 거래 고객 0.4%p', '샘플 데이터', 3000000)
  returning id into pid;
  insert into public.product_options (product_id, save_term, interest_type, reserve_type, base_rate, max_rate) values
    (pid, 12, 'S', 'S', 3.00, 3.40), (pid, 24, 'S', 'S', 3.20, 3.60);
  insert into public.preferential_conditions (product_id, label, rate, sort_order) values
    (pid, '첫 거래 고객', 0.40, 1);

  insert into public.products (product_type, fin_co_no, fin_prdt_cd, bank_name, product_name, join_way, join_member, special_condition, etc_note, max_limit)
  values ('savings', 'SAMPLE-C', 'C-SAV-01', 'C은행', 'C 자유적금', '인터넷,스마트폰', '실명의 개인',
          '1. 자동이체 등록 0.1%p 2. 마케팅 동의 0.1%p', '샘플 데이터', null)
  returning id into pid;
  insert into public.product_options (product_id, save_term, interest_type, reserve_type, base_rate, max_rate) values
    (pid, 12, 'S', 'F', 2.80, 3.00), (pid, 12, 'M', 'F', 2.80, 3.00);
  insert into public.preferential_conditions (product_id, label, rate, sort_order) values
    (pid, '자동이체 등록', 0.10, 1), (pid, '마케팅 동의', 0.10, 2);

  insert into public.products (product_type, fin_co_no, fin_prdt_cd, bank_name, product_name, join_way, join_member, special_condition, etc_note, max_limit)
  values ('savings', 'SAMPLE-D', 'D-SAV-01', 'D은행', 'D 기본 적금', '영업점', '제한없음', '없음', '샘플 데이터', null)
  returning id into pid;
  insert into public.product_options (product_id, save_term, interest_type, reserve_type, base_rate, max_rate) values
    (pid, 12, 'S', 'S', 2.90, 2.90);

  -- 예금 2종
  insert into public.products (product_type, fin_co_no, fin_prdt_cd, bank_name, product_name, join_way, join_member, special_condition, etc_note)
  values ('deposit', 'SAMPLE-A', 'A-DEP-01', 'A은행', 'A 정기예금', '인터넷,스마트폰', '실명의 개인',
          '1. 비대면 가입 0.2%p', '샘플 데이터')
  returning id into pid;
  insert into public.product_options (product_id, save_term, interest_type, base_rate, max_rate) values
    (pid, 6, 'S', 3.00, 3.20), (pid, 12, 'S', 3.30, 3.50);
  insert into public.preferential_conditions (product_id, label, rate, sort_order) values
    (pid, '비대면 가입', 0.20, 1);

  insert into public.products (product_type, fin_co_no, fin_prdt_cd, bank_name, product_name, join_way, join_member, special_condition, etc_note)
  values ('deposit', 'SAMPLE-B', 'B-DEP-01', 'B저축은행', 'B 회전예금', '영업점', '실명의 개인', '없음', '샘플 데이터')
  returning id into pid;
  insert into public.product_options (product_id, save_term, interest_type, base_rate, max_rate) values
    (pid, 12, 'M', 3.40, 3.40), (pid, 24, 'M', 3.50, 3.50);

  -- 정책 상품 예시 (관리자가 직접 등록하는 상품, 비과세 대상은 화면에서 안내)
  insert into public.products (product_type, fin_co_no, fin_prdt_cd, bank_name, product_name, join_way, join_member, special_condition, etc_note, max_limit)
  values ('savings', 'POLICY', 'YOUTH-01', '정책상품', '청년 우대적금 (예시)', '은행 앱', '만 19~34세 청년 (소득 요건 있음)',
          '1. 소득 요건 충족 시 정부 기여금 별도', '정책 상품 예시 · 실제 조건은 공식 안내를 확인하세요', 700000)
  returning id into pid;
  insert into public.product_options (product_id, save_term, interest_type, reserve_type, base_rate, max_rate) values
    (pid, 60, 'S', 'F', 4.50, 6.00);
  insert into public.preferential_conditions (product_id, label, rate, sort_order) values
    (pid, '소득 요건 우대', 0.50, 1), (pid, '급여이체 실적', 0.60, 2), (pid, '마케팅 동의', 0.40, 3);

  update public.products set is_published = false where source = 'manual';
end;
$$;
