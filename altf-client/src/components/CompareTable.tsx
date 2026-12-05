import styled from '@emotion/styled';
import { FaTimes } from 'react-icons/fa';
import { formatWon } from '../lib/interest';
import { INTEREST_LABELS, type CompareRow } from '../lib/compare';
import { colors } from '../styles/theme';

const Panel = styled.section`
  background: ${colors.white};
  border: 1px solid ${colors.primary};
  border-radius: 16px;
  padding: 1.25rem;
  margin-bottom: 1.5rem;
  overflow-x: auto;

  h2 {
    font-size: 1.1rem;
    margin-bottom: 0.75rem;
  }
`;

const Table = styled.table`
  width: 100%;
  border-collapse: collapse;
  min-width: 480px;

  th,
  td {
    padding: 0.6rem 0.5rem;
    border-bottom: 1px solid ${colors.border};
    text-align: right;
    font-size: 0.92rem;
  }

  th:first-of-type {
    text-align: left;
    color: ${colors.subText};
    font-weight: 400;
    width: 7rem;
  }

  thead th {
    vertical-align: top;
  }

  .best {
    color: ${colors.primary};
    font-weight: 800;
  }
`;

const Remove = styled.button`
  border: none;
  background: none;
  color: ${colors.subText};
  padding: 0.1rem 0.3rem;
  margin-left: 0.25rem;
`;

interface Props {
  rows: CompareRow[];
  onRemove: (productId: number) => void;
}

/** 비교함에 담은 2~3개 상품을 나란히 보여 줍니다. 항목별 가장 유리한 값을 강조합니다. */
function CompareTable({ rows, onRemove }: Props) {
  if (rows.length === 0) return null;
  const bestTotal = Math.max(...rows.map((r) => r.result.total));
  const bestRate = Math.max(...rows.map((r) => r.appliedRate));

  const line = (
    label: string,
    render: (row: CompareRow) => React.ReactNode,
    isBest?: (row: CompareRow) => boolean,
  ) => (
    <tr>
      <th scope="row">{label}</th>
      {rows.map((row) => (
        <td key={row.product.id} className={rows.length > 1 && isBest?.(row) ? 'best' : undefined}>
          {render(row)}
        </td>
      ))}
    </tr>
  );

  return (
    <Panel aria-labelledby="compare-title">
      <h2 id="compare-title">나란히 비교 ({rows.length}/3)</h2>
      {rows.length === 1 && (
        <p style={{ color: colors.subText, marginBottom: '0.5rem' }}>
          상품을 하나 더 담으면 차이를 볼 수 있어요.
        </p>
      )}
      <Table>
        <thead>
          <tr>
            <th scope="col">상품</th>
            {rows.map((row) => (
              <th key={row.product.id} scope="col">
                {row.product.bankName}
                <br />
                {row.product.productName}
                <Remove
                  type="button"
                  aria-label={`${row.product.productName} 비교에서 빼기`}
                  onClick={() => onRemove(row.product.id)}
                >
                  <FaTimes />
                </Remove>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {line(
            '적용 금리',
            (r) => `${r.appliedRate.toFixed(2)}%`,
            (r) => r.appliedRate === bestRate,
          )}
          {line('이자 방식', (r) => INTEREST_LABELS[r.option.interestType])}
          {line('원금', (r) => formatWon(r.result.principal))}
          {line('세전 이자', (r) => formatWon(r.result.interest))}
          {line('세금', (r) => formatWon(r.result.tax))}
          {line(
            '세후 수령액',
            (r) => formatWon(r.result.total),
            (r) => r.result.total === bestTotal,
          )}
          {line('최고와 차이', (r) =>
            r.result.total === bestTotal ? '-' : `−${formatWon(bestTotal - r.result.total)}`,
          )}
        </tbody>
      </Table>
    </Panel>
  );
}

export default CompareTable;
