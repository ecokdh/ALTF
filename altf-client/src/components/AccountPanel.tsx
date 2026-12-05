import styled from '@emotion/styled';
import { colors } from '../styles/theme';

/** 로그인·회원가입처럼 가운데 정렬되는 좁은 카드 */
const AccountPanel = styled.section`
  max-width: 440px;
  margin: 2rem auto;
  padding: 2rem;
  background: ${colors.white};
  border: 1px solid ${colors.border};
  border-radius: 16px;

  h2 {
    margin-bottom: 1rem;
  }

  p {
    margin: 0.75rem 0;
    color: ${colors.subText};
  }

  form {
    display: grid;
    gap: 0.25rem;
    margin: 1rem 0;
  }

  input {
    padding: 0.75rem;
    border: 1px solid ${colors.border};
    border-radius: 10px;
    margin-bottom: 0.25rem;
  }

  .ghost {
    background: none;
    border: none;
    color: ${colors.subText};
    font-size: 0.85rem;
    padding: 0.25rem 0;
    width: fit-content;
  }

  .primary {
    margin-top: 0.75rem;
    padding: 0.8rem;
    border: none;
    border-radius: 10px;
    background: ${colors.primary};
    color: white;
    font-weight: 700;
  }

  .primary:hover {
    background: ${colors.primaryDark};
  }

  [role='alert'] {
    color: ${colors.danger};
    font-size: 0.9rem;
    margin: 0 0 0.5rem;
  }

  a {
    color: ${colors.primary};
    font-weight: 600;
  }
`;
export default AccountPanel;
