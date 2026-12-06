import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import styled from '@emotion/styled';
import { toast } from 'react-toastify';
import { FaUserCircle } from 'react-icons/fa';
import { useAuth } from '../contexts/AuthContext';
import { userAPI } from '../services/userApi';
import { messageOf } from '../utils/errorMessage';
import { colors } from '../styles/theme';

const Wrap = styled.div`
  max-width: 640px;
  margin: 0 auto;
  display: grid;
  gap: 1rem;

  h1 {
    font-size: 1.6rem;
  }
`;

const Card = styled.section`
  background: ${colors.white};
  border: 1px solid ${colors.border};
  border-radius: 16px;
  padding: 1.25rem;

  h2 {
    font-size: 1.05rem;
    margin-bottom: 0.75rem;
  }

  p.help {
    color: ${colors.subText};
    font-size: 0.9rem;
    margin-bottom: 0.75rem;
  }

  form {
    display: grid;
    gap: 0.25rem;
  }

  [role='alert'] {
    color: ${colors.danger};
    font-size: 0.85rem;
    margin-bottom: 0.5rem;
  }

  .primary {
    justify-self: end;
    background: ${colors.primary};
    color: white;
    border: none;
    border-radius: 8px;
    padding: 0.55rem 1.1rem;
    font-weight: 700;
  }

  .danger {
    color: ${colors.danger};
    border-color: ${colors.danger};
    border-radius: 8px;
  }
`;

const Profile = styled.div`
  display: flex;
  gap: 1rem;
  align-items: center;

  img,
  svg {
    width: 64px;
    height: 64px;
    border-radius: 50%;
    color: ${colors.border};
    object-fit: cover;
  }

  dl {
    display: grid;
    grid-template-columns: 5.5rem 1fr;
    gap: 0.25rem 0.75rem;
    font-size: 0.92rem;
  }

  dt {
    color: ${colors.subText};
  }
`;

const PROVIDER_LABELS: Record<string, string> = {
  email: '이메일',
  google: 'Google',
  'custom:naver': '네이버',
};

interface ProfileInput {
  name: string;
  avatar: string;
}
interface PasswordInput {
  currentPassword: string;
  password: string;
  confirmation: string;
}

/** 내 정보: 프로필 수정 · 비밀번호 변경(이메일 가입자) · 계정 비활성화 (8주차 대시보드 방식) */
export default function AccountPage() {
  const { user, isAdmin, checkAuthStatus, logout } = useAuth();
  const [alertSaving, setAlertSaving] = useState(false);
  const [testSending, setTestSending] = useState(false);
  const navigate = useNavigate();
  const [deactivating, setDeactivating] = useState(false);
  const profile = useForm<ProfileInput>({
    defaultValues: { name: user?.name ?? '', avatar: user?.avatar ?? '' },
  });
  const password = useForm<PasswordInput>();

  if (!user) return null;
  const isEmailAccount = user.provider === 'email';

  return (
    <Wrap>
      <h1>내 정보</h1>

      <Card aria-label="계정 요약">
        <Profile>
          {user.avatar ? (
            <img src={user.avatar} alt="" referrerPolicy="no-referrer" />
          ) : (
            <FaUserCircle aria-hidden />
          )}
          <dl>
            <dt>이름</dt>
            <dd>{user.name}</dd>
            <dt>이메일</dt>
            <dd>{user.email || '제공되지 않음'}</dd>
            <dt>가입 방식</dt>
            <dd>{PROVIDER_LABELS[user.provider] ?? user.provider}</dd>
            <dt>역할</dt>
            <dd>{isAdmin() ? '관리자' : '일반 사용자'}</dd>
            <dt>가입일</dt>
            <dd>{new Date(user.createdAt).toLocaleDateString('ko-KR')}</dd>
          </dl>
        </Profile>
        <p className="help" style={{ marginTop: '0.75rem' }}>
          <Link to="/my">내 상품</Link> · <Link to="/requests">내 제보</Link>
        </p>
      </Card>

      <Card aria-labelledby="profile-title">
        <h2 id="profile-title">프로필 수정</h2>
        <form
          noValidate
          onSubmit={profile.handleSubmit(async (input) => {
            try {
              await userAPI.updateProfile({ name: input.name.trim(), avatar: input.avatar.trim() });
              const updated = await checkAuthStatus();
              profile.reset({ name: updated.name, avatar: updated.avatar ?? '' });
              toast.success('프로필을 저장했습니다.');
            } catch (error) {
              toast.error(messageOf(error));
            }
          })}
        >
          <label htmlFor="p-name">이름</label>
          <input
            id="p-name"
            maxLength={80}
            {...profile.register('name', {
              validate: (v) => v.trim().length >= 2 || '이름은 최소 2자입니다.',
            })}
          />
          {profile.formState.errors.name && <p role="alert">{profile.formState.errors.name.message}</p>}
          <label htmlFor="p-avatar">프로필 사진 주소 (선택)</label>
          <input
            id="p-avatar"
            type="url"
            placeholder="https://..."
            {...profile.register('avatar', {
              validate: (v) =>
                !v.trim() || /^https?:\/\/\S+$/i.test(v.trim()) || 'http(s)로 시작하는 주소를 입력하세요.',
            })}
          />
          {profile.formState.errors.avatar && <p role="alert">{profile.formState.errors.avatar.message}</p>}
          <button className="primary" disabled={profile.formState.isSubmitting}>
            저장
          </button>
        </form>
      </Card>

      <Card aria-labelledby="alerts-title">
        <h2 id="alerts-title">만기 알림 메일</h2>
        <p className="help">
          내 상품의 만기 30일 전, 7일 전, 당일에 한 번씩 메일로 알려 드려요. 메일 주소 외의 정보는 쓰지 않으며
          언제든 끌 수 있어요.
        </p>
        {user.email ? (
          <>
            <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', fontWeight: 400 }}>
              <input
                type="checkbox"
                style={{ width: 'auto', minWidth: 0 }}
                checked={user.emailAlerts === true}
                disabled={alertSaving}
                onChange={async (e) => {
                  setAlertSaving(true);
                  try {
                    await userAPI.updateProfile({ emailAlerts: e.target.checked });
                    const updated = await checkAuthStatus();
                    toast.success(
                      updated.emailAlerts
                        ? `${updated.email}로 만기 알림을 보내 드릴게요.`
                        : '만기 알림 메일을 껐습니다.',
                    );
                  } catch (error) {
                    toast.error(messageOf(error));
                  } finally {
                    setAlertSaving(false);
                  }
                }}
              />
              {user.email}로 만기 알림 받기
            </label>
            <button
              type="button"
              disabled={testSending}
              onClick={async () => {
                setTestSending(true);
                try {
                  const result = await userAPI.sendTestAlert();
                  toast.success(
                    `${result.to}로 테스트 메일을 보냈어요. (만기 30일 안 상품 ${result.items}개)`,
                  );
                } catch (error) {
                  toast.error(messageOf(error));
                } finally {
                  setTestSending(false);
                }
              }}
            >
              {testSending ? '보내는 중...' : '테스트 메일 받기'}
            </button>
          </>
        ) : (
          <p className="help">이 계정에는 이메일 주소가 없어 알림 메일을 받을 수 없어요. (네이버 로그인)</p>
        )}
      </Card>

      {isEmailAccount && (
        <Card aria-labelledby="password-title">
          <h2 id="password-title">비밀번호 변경</h2>
          <form
            noValidate
            onSubmit={password.handleSubmit(async (input) => {
              try {
                await userAPI.changePassword(input.currentPassword, input.password);
                password.reset();
                toast.success('비밀번호를 변경했습니다. 다음 로그인부터 새 비밀번호를 사용하세요.');
              } catch (error) {
                toast.error(messageOf(error));
              }
            })}
          >
            <label htmlFor="pw-current">현재 비밀번호</label>
            <input
              id="pw-current"
              type="password"
              autoComplete="current-password"
              {...password.register('currentPassword', {
                required: '현재 비밀번호를 입력하세요.',
              })}
            />
            <label htmlFor="pw-new">새 비밀번호</label>
            <input
              id="pw-new"
              type="password"
              autoComplete="new-password"
              {...password.register('password', {
                required: '새 비밀번호를 입력하세요.',
                minLength: { value: 8, message: '새 비밀번호는 최소 8자입니다.' },
              })}
            />
            <label htmlFor="pw-confirm">새 비밀번호 확인</label>
            <input
              id="pw-confirm"
              type="password"
              autoComplete="new-password"
              {...password.register('confirmation', {
                validate: (v) =>
                  v === password.getValues('password') || '새 비밀번호 확인이 일치하지 않습니다.',
              })}
            />
            {Object.values(password.formState.errors)[0] && (
              <p role="alert">{Object.values(password.formState.errors)[0]?.message}</p>
            )}
            <button className="primary" disabled={password.formState.isSubmitting}>
              비밀번호 변경
            </button>
          </form>
        </Card>
      )}

      <Card aria-labelledby="deactivate-title">
        <h2 id="deactivate-title">계정 비활성화</h2>
        <p className="help">
          서비스 접근이 막히고 로그아웃됩니다. 내 상품 기록은 지워지지 않습니다. 마지막 관리자는 비활성화할 수
          없습니다.
        </p>
        <button
          type="button"
          className="danger"
          disabled={deactivating}
          onClick={async () => {
            if (!window.confirm('계정을 비활성화할까요? 다시 사용하려면 관리자에게 문의해야 합니다.')) return;
            setDeactivating(true);
            try {
              await userAPI.deactivate();
              await logout();
              toast.success('계정을 비활성화했습니다.');
              navigate('/', { replace: true });
            } catch (error) {
              toast.error(messageOf(error));
              setDeactivating(false);
            }
          }}
        >
          계정 비활성화
        </button>
      </Card>
    </Wrap>
  );
}
