import SavedList from '../components/saved/SavedList';
import { useFeatures } from '../components/common/FeatureProvider';
import FeatureUnavailable from '../components/common/FeatureUnavailable';

/**
 * 저장 목록 화면.
 * TODO(12주): fetchMyFavorites 로 목록 로드(useFavorites 훅 분리 권장), 위치 기반 재생 제한
 */
export default function SavedPage() {
  const { flags } = useFeatures();
  if (!flags.savedFootprints) {
    return <FeatureUnavailable title="저장 목록 준비 중" description="현재 저장 목록을 사용할 수 없어요." />;
  }
  return (
    <section className="page">
      <h2>저장한 발자국</h2>
      <SavedList items={[]} />
    </section>
  );
}
