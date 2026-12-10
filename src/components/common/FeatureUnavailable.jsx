/** Feature Flag 로 꺼진 화면에 직접 접근했을 때의 안내 */
export default function FeatureUnavailable({ title, description }) {
  return (
    <section className="page">
      <h2>{title}</h2>
      <p>{description}</p>
    </section>
  );
}
