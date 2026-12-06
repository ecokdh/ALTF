import { useQuery } from '@tanstack/react-query';
import productAPI from '../services/productApi';
import { FSS_ATTRIBUTION, sourceNote } from '../lib/dataSource';

/** 화면 하단 출처 표시: 출처 문구 + 공시월·조회 시각 (금감원 정보는 서버가 실시간으로 받아 옵니다) */
export default function DataSourceNote() {
  const { data } = useQuery({
    queryKey: ['fss-source'],
    queryFn: productAPI.getSource,
    staleTime: 5 * 60 * 1000,
  });
  const note = sourceNote(data?.data);
  return (
    <p className="footer-source">
      출처: {FSS_ATTRIBUTION}
      {note.text && (
        <span className={note.warning ? 'footer-source-warning' : undefined}> · {note.text}</span>
      )}
    </p>
  );
}
