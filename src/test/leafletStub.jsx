// jsdom 에는 지도 렌더링 엔진이 없으므로 react-leaflet 을 접근 가능한 버튼으로 대체한다.
export function MapContainer({ center, zoom, children }) {
  return <div data-testid="map" data-center={center.join(',')} data-zoom={zoom}>{children}</div>;
}
export function TileLayer({ attribution }) {
  return <small>{attribution}</small>;
}
export function CircleMarker({ center, radius, pathOptions, eventHandlers }) {
  return (
    <button
      type="button"
      data-testid="circle"
      data-center={center.join(',')}
      data-radius={radius}
      data-color={pathOptions.color}
      onClick={eventHandlers?.click}
    >
      marker {center.join(',')}
    </button>
  );
}
