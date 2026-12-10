import { NavLink } from 'react-router-dom';
import { useFeatures } from './FeatureProvider';

export default function BottomNav() {
  const { flags } = useFeatures();
  return (
    <nav className="bottom-nav">
      <NavLink to="/" end>지도</NavLink>
      {flags.musicRegistration && <NavLink to="/register">등록</NavLink>}
      {flags.savedFootprints && <NavLink to="/saved">저장</NavLink>}
    </nav>
  );
}
