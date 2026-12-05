import { useSearchParams } from 'react-router-dom';
import styled from '@emotion/styled';
import AdminProductsPanel from '../components/AdminProductsPanel';
import AdminRequestsPanel from '../components/AdminRequestsPanel';
import AdminUsersPanel from '../components/AdminUsersPanel';
import AdminKpiPanel from '../components/AdminKpiPanel';
import { colors } from '../styles/theme';

const Tabs = styled.div`
  display: flex;
  gap: 0.4rem;
  margin-bottom: 1rem;
  flex-wrap: wrap;
`;

const Tab = styled.button<{ $active: boolean }>`
  border-radius: 20px;
  padding: 0.5rem 1rem;
  font-weight: 700;
  border: 1px solid ${(p) => (p.$active ? colors.primary : colors.border)};
  background: ${(p) => (p.$active ? colors.primaryLight : colors.white)};
  color: ${(p) => (p.$active ? colors.primary : colors.subText)};
`;

const TABS = [
  { key: 'products', label: '상품' },
  { key: 'requests', label: '제보' },
  { key: 'users', label: '회원' },
  { key: 'kpi', label: '지표' },
] as const;
type TabKey = (typeof TABS)[number]['key'];

/** 관리자 화면: 탭은 URL(?tab=)에 두어 새로고침해도 유지됩니다. */
export default function AdminPage() {
  const [params, setParams] = useSearchParams();
  const tab: TabKey = TABS.some((t) => t.key === params.get('tab'))
    ? (params.get('tab') as TabKey)
    : 'products';

  return (
    <>
      <h1 style={{ fontSize: '1.6rem', marginBottom: '1rem' }}>관리자</h1>
      <Tabs role="tablist">
        {TABS.map((t) => (
          <Tab
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            $active={tab === t.key}
            onClick={() => setParams({ tab: t.key }, { replace: true })}
          >
            {t.label}
          </Tab>
        ))}
      </Tabs>
      {tab === 'products' && <AdminProductsPanel />}
      {tab === 'requests' && <AdminRequestsPanel />}
      {tab === 'users' && <AdminUsersPanel />}
      {tab === 'kpi' && <AdminKpiPanel />}
    </>
  );
}
