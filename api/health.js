// Liveness only; does not verify database connectivity or user authentication.
export default function handler(request, response) {
  response.setHeader('Cache-Control', 'no-store');
  if (!['GET', 'HEAD'].includes(request.method)) {
    response.setHeader('Allow', 'GET, HEAD');
    return response.status(405).json({ error: 'Method not allowed' });
  }
  if (request.method === 'HEAD') return response.status(200).end();
  return response.status(200).json({
    status: 'ok', service: 'herehear', timestamp: new Date().toISOString(),
  });
}
