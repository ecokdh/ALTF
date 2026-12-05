import { Link, NavLink as RouterNavLink, useNavigate } from 'react-router-dom';
import styled from '@emotion/styled';
import { toast } from 'react-toastify';
import {
  FaHome,
  FaBalanceScale,
  FaWallet,
  FaTools,
  FaSignInAlt,
  FaSignOutAlt,
  FaUserCircle,
} from 'react-icons/fa';
import { useAuth } from '../contexts/AuthContext';
import { messageOf } from '../utils/errorMessage';
import { colors } from '../styles/theme';

const HeaderContainer = styled.header`
  background: ${colors.white};
  border-bottom: 1px solid ${colors.border};
  padding: 0.75rem 1rem;
`;

const Inner = styled.div`
  max-width: 1200px;
  margin: 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
`;

const Logo = styled(Link)`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 1.4rem;
  font-weight: 800;
  color: ${colors.primary};

  img {
    width: 32px;
    height: 32px;
  }
`;

const Nav = styled.nav`
  display: flex;
  gap: 0.25rem;
  flex-wrap: wrap;
`;

// NavLink는 현재 경로면 .active 클래스를 자동으로 붙여 줍니다.
const NavLink = styled(RouterNavLink)`
  display: flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.5rem 0.9rem;
  border-radius: 20px;
  color: ${colors.subText};
  font-weight: 600;
  transition:
    background 0.2s,
    color 0.2s;

  &:hover {
    background: ${colors.background};
  }

  &.active {
    background: ${colors.primaryLight};
    color: ${colors.primary};
  }
`;

const AccountButton = styled.button`
  display: flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.5rem 0.9rem;
  border: none;
  border-radius: 20px;
  background: none;
  color: ${colors.subText};
  font-weight: 600;
  font-size: 1rem;

  &:hover {
    background: ${colors.background};
  }
`;

function Header() {
  const { isAuthenticated, isAdmin, user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    try {
      await logout();
      toast.success('로그아웃되었습니다.');
      navigate('/');
    } catch (error) {
      toast.error(messageOf(error));
    }
  };

  return (
    <HeaderContainer>
      <Inner>
        <Logo to="/">
          <img src="/favicon.svg" alt="" />
          ALTF
        </Logo>
        <Nav>
          <NavLink to="/" end>
            <FaHome /> 홈
          </NavLink>
          <NavLink to="/compare">
            <FaBalanceScale /> 상품 비교
          </NavLink>
          <NavLink to="/my">
            <FaWallet /> 내 상품
          </NavLink>
          {/* 메뉴 표시는 편의일 뿐이고, 실제 관리자 권한은 서버 API가 다시 확인합니다. */}
          {isAdmin() && (
            <NavLink to="/admin">
              <FaTools /> 관리자
            </NavLink>
          )}
          {isAuthenticated ? (
            <>
              <NavLink to="/account" title={`${user?.name}님의 정보`}>
                {user?.avatar ? (
                  <img
                    src={user.avatar}
                    alt=""
                    width={20}
                    height={20}
                    style={{ borderRadius: '50%' }}
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <FaUserCircle />
                )}{' '}
                내 정보
              </NavLink>
              <AccountButton type="button" onClick={() => void handleLogout()}>
                <FaSignOutAlt /> 로그아웃
              </AccountButton>
            </>
          ) : (
            <NavLink to="/login">
              <FaSignInAlt /> 로그인
            </NavLink>
          )}
        </Nav>
      </Inner>
    </HeaderContainer>
  );
}

export default Header;
