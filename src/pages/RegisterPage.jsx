import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import RegisterForm from '../components/register/RegisterForm';
import LocationStatus from '../components/common/LocationStatus';
import { useGeolocation } from '../hooks/useGeolocation';
import { checkPositionUsable } from '../lib/location';
import { createFootprint } from '../services/footprintService';
import { toErrorCode } from '../lib/appError';
import { useFeatures } from '../components/common/FeatureProvider';
import FeatureUnavailable from '../components/common/FeatureUnavailable';
import { DISCOVERY_EXPERIMENT } from '../lib/experiments';
import { trackExperimentEvent } from '../lib/experimentEvents';

/**
 * 등록 화면: 현재 GPS 위치로만 등록한다 (지도에서 임의 위치 지정 불가).
 * 등록에 성공하면 지도 화면으로 이동하고, 실패하면 원인(중복·반경·네트워크 등)을 안내한다.
 */
export default function RegisterPage() {
  const { flags, visitorId, variant } = useFeatures();
  const navigate = useNavigate();
  const { position, status, errorCode } = useGeolocation();
  const [submitErrorCode, setSubmitErrorCode] = useState(null);
  const usable = checkPositionUsable(position);

  async function handleSubmit({ songId, message }) {
    if (!flags.musicRegistration) return;
    if (!usable.ok) {
      setSubmitErrorCode(usable.code);
      return;
    }
    try {
      await createFootprint({ songId, message, position });
      setSubmitErrorCode(null);
      // 13주차 핵심 지표(등록 전환율): 실험 대상 방문자의 등록 성공만 기록한다.
      if (variant) trackExperimentEvent({
        experiment: DISCOVERY_EXPERIMENT, variant, visitorId, type: 'register_success',
      });
      navigate('/');
    } catch (error) {
      setSubmitErrorCode(toErrorCode(error));
    }
  }

  if (!flags.musicRegistration) {
    return <FeatureUnavailable title="음악 등록 준비 중" description="현재 음악 등록 기능을 사용할 수 없어요." />;
  }
  return (
    <section className="page">
      <h2>현재 위치에 음악 남기기</h2>
      <LocationStatus position={position} status={status} errorCode={errorCode} />
      <RegisterForm onSubmit={handleSubmit} disabled={!usable.ok} errorCode={submitErrorCode} />
    </section>
  );
}
