import { useState } from 'react';
import styled from '@emotion/styled';
import { ClipLoader } from 'react-spinners';
import { DEMO_INSTITUTIONS, demoAccounts, demoKey } from '../lib/myDataDemo';
import { TAX_LABELS } from '../lib/compare';
import { formatWon } from '../lib/interest';
import { colors } from '../styles/theme';
import type { MyProduct, MyProductInput } from '../types';

const Box = styled.section`
  background: ${colors.white};
  border: 1px solid ${colors.border};
  border-radius: 16px;
  padding: 1.25rem;
  margin-bottom: 1.25rem;
  display: grid;
  gap: 0.8rem;

  h2 {
    font-size: 1.1rem;
  }

  .demo {
    background: #fff8e1;
    color: #8a5a00;
    border-radius: 8px;
    padding: 0.6rem 0.8rem;
    font-size: 0.85rem;
  }

  label {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    font-weight: 400;
    margin: 0;
  }

  input[type='checkbox'] {
    width: auto;
    min-width: 0;
    margin: 0;
  }

  .actions {
    display: flex;
    gap: 0.5rem;
    justify-content: flex-end;
  }

  .primary {
    background: ${colors.primary};
    color: white;
    border: none;
    border-radius: 8px;
    font-weight: 700;
  }

  small {
    color: ${colors.subText};
  }
`;

type Step = 'select' | 'loading' | 'result';

interface Props {
  today: string;
  existing: MyProduct[];
  saving: boolean;
  onImport: (items: MyProductInput[]) => void;
  onClose: () => void;
}

/** 마이데이터 연동 시연: 기관 선택 → 전송 요구 동의 → 가상 계좌 불러오기 → 골라서 내 상품에 등록 */
function MyDataDemo({ today, existing, saving, onImport, onClose }: Props) {
  const [step, setStep] = useState<Step>('select');
  const [institutions, setInstitutions] = useState<string[]>(DEMO_INSTITUTIONS.map((i) => i.key));
  const [agreed, setAgreed] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);

  const registered = new Set(existing.map(demoKey));
  const accounts = demoAccounts(institutions, today);
  const fresh = accounts.filter((a) => !registered.has(demoKey(a)));

  const load = () => {
    setStep('loading');
    // 실제 연동처럼 잠깐 기다리는 모습만 보여 줍니다. (외부 요청 없음)
    window.setTimeout(() => {
      setPicked(fresh.map(demoKey));
      setStep('result');
    }, 1200);
  };

  return (
    <Box aria-labelledby="mydata-title">
      <h2 id="mydata-title">마이데이터로 불러오기 (시연)</h2>
      <p className="demo" role="note">
        시연용 기능이에요. 실제 금융기관에 연결하지 않고 <strong>가상 데이터</strong>를 보여 줍니다. 실제
        마이데이터 연동은 금융위원회 본허가가 필요해 ALTF는 직접 등록 방식을 씁니다.
      </p>

      {step === 'select' && (
        <>
          <fieldset style={{ border: 'none', display: 'grid', gap: '0.4rem' }}>
            <legend>
              <strong>1. 불러올 기관 선택</strong>
            </legend>
            {DEMO_INSTITUTIONS.map((inst) => (
              <label key={inst.key}>
                <input
                  type="checkbox"
                  checked={institutions.includes(inst.key)}
                  onChange={(e) =>
                    setInstitutions((cur) =>
                      e.target.checked ? [...cur, inst.key] : cur.filter((k) => k !== inst.key),
                    )
                  }
                />
                {inst.name}
              </label>
            ))}
          </fieldset>
          <div>
            <strong>2. 개인신용정보 전송 요구 (시연)</strong>
            <p>
              <small>
                실제 서비스라면 기관별로 보유 예·적금의 상품명·가입금액·금리·가입일을 ALTF로 보내도록 요청하는
                단계예요. 지금은 시연이라 아무 정보도 전송되지 않습니다.
              </small>
            </p>
            <label>
              <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
              (시연) 위 내용을 확인했어요
            </label>
          </div>
          <div className="actions">
            <button type="button" onClick={onClose}>
              취소
            </button>
            <button
              type="button"
              className="primary"
              disabled={!agreed || institutions.length === 0}
              onClick={load}
            >
              가상 계좌 불러오기
            </button>
          </div>
        </>
      )}

      {step === 'loading' && (
        <div className="loading" role="status">
          <ClipLoader color={colors.primary} size={28} /> 기관에서 정보를 받는 중이에요... (시연)
        </div>
      )}

      {step === 'result' && (
        <>
          <strong>3. 불러온 예·적금 {accounts.length}개 (가상)</strong>
          {accounts.map((a) => {
            const key = demoKey(a);
            const done = registered.has(key);
            return (
              <label key={key}>
                <input
                  type="checkbox"
                  disabled={done}
                  checked={done || picked.includes(key)}
                  onChange={(e) =>
                    setPicked((cur) => (e.target.checked ? [...cur, key] : cur.filter((k) => k !== key)))
                  }
                />
                <span>
                  {a.bankName} · {a.productName}
                  <br />
                  <small>
                    {a.productType === 'savings' ? `월 ${formatWon(a.amount)}` : formatWon(a.amount)} · 연{' '}
                    {a.appliedRate}% · {a.months}개월 · {TAX_LABELS[a.taxType]} · 가입일 {a.startDate}
                    {done && ' · 이미 등록됨'}
                  </small>
                </span>
              </label>
            );
          })}
          <div className="actions">
            <button type="button" onClick={onClose}>
              닫기
            </button>
            <button
              type="button"
              className="primary"
              disabled={saving || picked.length === 0}
              onClick={() => onImport(fresh.filter((a) => picked.includes(demoKey(a))))}
            >
              {saving ? '등록 중...' : `선택한 ${picked.length}개 내 상품에 등록`}
            </button>
          </div>
        </>
      )}
    </Box>
  );
}

export default MyDataDemo;
