import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useFeatures } from './FeatureProvider';
import { DISCOVERY_EXPERIMENT } from '../../lib/experiments.js';
import { trackExperimentEvent } from '../../lib/experimentEvents.js';

export default function DiscoveryGuide() {
  const { flags, visitorId, variant } = useFeatures();
  const visible = flags.discoveryGuide && flags.musicRegistration;
  useEffect(() => {
    if (visible && variant) trackExperimentEvent({
      experiment: DISCOVERY_EXPERIMENT, variant, visitorId, type: 'exposure',
    });
  }, [visible, variant, visitorId]);
  if (!visible) return null;
  return (
    <div className="discovery-guide">
      <p>지금 있는 장소의 추억을 음악으로 남겨보세요.</p>
      <Link to="/register" onClick={() => {
        if (variant) trackExperimentEvent({
          experiment: DISCOVERY_EXPERIMENT, variant, visitorId, type: 'cta_click',
        });
      }}>{variant === 'B' ? '이 장소에 첫 음악 남기기' : '음악 남기기'}</Link>
    </div>
  );
}
