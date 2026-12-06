import { FSS_ATTRIBUTION } from '../lib/dataSource';
import { Link } from 'react-router-dom';
import styled from '@emotion/styled';
import { TAX_RATES } from '../lib/interest';
import { colors } from '../styles/theme';

const Wrap = styled.article`
  max-width: 760px;
  margin: 0 auto;
  display: grid;
  gap: 1rem;

  h1 {
    font-size: 1.7rem;
  }

  > p {
    color: ${colors.subText};
    font-size: 1.05rem;
  }
`;

const Card = styled.section`
  background: ${colors.white};
  border: 1px solid ${colors.border};
  border-radius: 16px;
  padding: 1.25rem 1.5rem;

  h2 {
    font-size: 1.1rem;
    margin-bottom: 0.6rem;
  }

  p,
  li {
    color: ${colors.text};
    line-height: 1.7;
    font-size: 0.95rem;
  }

  ul,
  ol {
    padding-left: 1.2rem;
    list-style: disc;
  }

  ol {
    list-style: decimal;
  }

  code {
    background: ${colors.background};
    padding: 0.1rem 0.35rem;
    border-radius: 4px;
    font-size: 0.88rem;
  }

  a {
    color: ${colors.primary};
    font-weight: 600;
  }
`;

const Notice = styled(Card)`
  background: ${colors.primaryLight};
  border-color: ${colors.primaryLight};
`;

const pct = (rate: number) => `${Math.round(rate * 1000) / 10}%`;

/** 서비스 소개 (2주차 about 페이지): 무엇을·어떻게 계산하는지, 데이터 출처, 이용 시 유의사항 */
export default function AboutPage() {
  return (
    <Wrap>
      <h1>ALTF 소개</h1>
      <p>
        ALTF(All Time Finance)는 사회초년생이 예·적금을 <strong>세금 뗀 실제 수령액</strong>으로 비교하고,
        가입한 상품의 만기까지 관리하도록 돕는 정보 제공 서비스입니다.
      </p>

      <Card aria-labelledby="how">
        <h2 id="how">이렇게 계산해요</h2>
        <ol>
          <li>
            금액·기간을 넣으면 상품별 <strong>세전 이자 → 세금 → 세후 수령액</strong>을 계산해 많은 순으로
            정렬합니다.
          </li>
          <li>
            공시 금리는 기본금리이고, 내가 채울 수 있는 우대조건만 체크하면 그만큼 더한 금리(최고금리 이하)로
            다시 계산합니다.
          </li>
          <li>
            적금은 매월 초 같은 금액을 넣는다고 보고, 단리는 <code>월 납입액 × 연이율 × n(n+1)/2 ÷ 12</code>로
            계산합니다.
          </li>
          <li>
            세금은 일반과세 {pct(TAX_RATES.normal)}, 세금우대 {pct(TAX_RATES.preferential)}, 비과세 0%를
            적용하고 원 미만은 버립니다. 은행의 절사 방식에 따라 실제 지급액과 몇십 원 차이가 날 수 있습니다.
          </li>
        </ol>
      </Card>

      <Card aria-labelledby="data">
        <h2 id="data">데이터 출처</h2>
        <ul>
          <li>
            은행·저축은행 예·적금: {FSS_ATTRIBUTION}. 서버가 금융감독원 오픈 API에서 실시간으로 받아 보여
            주며(1시간마다 새로 받음), 오픈 API 이용약관에 따라 공시 내용을 따로 저장하지 않습니다.
          </li>
          <li>정책 상품: 관리자가 공식 안내를 보고 직접 등록 (예시 데이터 포함)</li>
          <li>우대조건: 공시 원문을 관리자가 읽고 체크할 수 있는 항목으로 정리</li>
          <li>
            금리가 실제와 다르면 <Link to="/requests">제보·정정 요청</Link>으로 알려 주세요.
          </li>
        </ul>
      </Card>

      <Card aria-labelledby="privacy">
        <h2 id="privacy">내 정보는 이렇게 다뤄요</h2>
        <ul>
          <li>비교와 상품 상세는 로그인 없이 쓸 수 있습니다.</li>
          <li>체크한 우대조건과 관심 상품은 서버로 보내지 않고 이 브라우저에만 저장합니다.</li>
          <li>로그인하면 내가 등록한 상품만 볼 수 있으며, 다른 사용자의 기록에는 접근할 수 없습니다.</li>
          <li>"많이 담은 상품"은 등록한 사람 수만 집계하며 누가 담았는지는 공개하지 않습니다.</li>
          <li>
            서비스 개선 지표(비교 실행률·상품 등록률·재방문율)를 위해 브라우저마다 만든 익명 번호와
            방문·비교·등록 여부만 기록합니다. 계정·이름·금액은 기록하지 않습니다.
          </li>
        </ul>
      </Card>

      <Notice aria-labelledby="notice">
        <h2 id="notice">이용 시 유의사항 (금융소비자보호법)</h2>
        <p>
          ALTF는 금융상품을 <strong>추천하거나 가입을 중개·권유하지 않는</strong> 정보·계산 도구입니다. 정렬
          순서는 입력한 조건에서의 계산 결과일 뿐이며 특정 상품을 권하는 것이 아닙니다. 금리·우대조건·가입
          한도는 수시로 바뀔 수 있으니 가입 전 반드시 해당 금융회사에서 확인하세요. 예금자보호 한도와 중도해지
          이율도 함께 확인하시기 바랍니다.
        </p>
      </Notice>
    </Wrap>
  );
}
