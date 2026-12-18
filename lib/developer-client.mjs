const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const workspace = value => object(value.user) && typeof value.user.role === 'string'
  && Array.isArray(value.builds) && value.builds.every(object)
  && Array.isArray(value.team) && value.team.every(object)
  && typeof value.storageReady === 'boolean';

export async function callDeveloper(body, { request = fetch, signal = AbortSignal.timeout(20000) } = {}) {
  let response, data;
  try {
    response = await request('/api/developer', {
      cache: 'no-store', signal,
      ...(body ? {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)} : {})
    });
    try { data = await response.json(); } catch (error) { if (signal.aborted || error?.name === 'AbortError') throw error; }
  } catch (error) {
    if (signal.aborted || ['AbortError','TimeoutError'].includes(error?.name))
      throw new Error(body ? 'The developer request timed out. Refresh to check whether it completed before trying again.' : 'The developer workspace took too long to load. Try again.');
    throw new Error('Could not reach the developer workspace. Check your connection.');
  }
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new Error(typeof data?.error === 'string' && data.error.trim()
        ? data.error : 'Sign in with an account that has developer access.');
    }
    if (response.status === 429) throw new Error('Too many requests. Wait a moment and try again.');
    if (response.status < 500 && typeof data?.error === 'string' && data.error.trim()) throw new Error(data.error);
    throw new Error(body
      ? 'The developer request failed. Refresh to check whether it completed before trying again.'
      : 'The developer workspace is temporarily unavailable. Try again.');
  }
  if (!object(data) || (!body && !workspace(data))) {
    throw new Error(body
      ? 'The server returned an unexpected reply. Refresh to check whether the request completed.'
      : 'The server returned an unexpected developer workspace response.');
  }
  return data;
}
