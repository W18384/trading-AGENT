import http from './http';

export function getSentinelStatus() {
  return http.get('/sentinel/status');
}

export function startSentinel(payload) {
  return http.post('/sentinel/start', payload);
}

export function stopSentinel() {
  return http.post('/sentinel/stop');
}

export function updateSentinelConfig(payload) {
  return http.post('/sentinel/config', payload);
}

export function quickEvaluateSentinel(symbol, name) {
  return http.post('/sentinel/quick_evaluate', { symbol, name });
}

export function subscribeSentinelStream(onEvent, onError) {
  const eventSource = new EventSource('/api/sentinel/stream');
  eventSource.onmessage = (e) => {
    try {
      const data = JSON.parse(e.data);
      if (onEvent) onEvent(data);
    } catch (err) {
      console.error('Sentinel SSE Parse Error:', err);
    }
  };
  eventSource.onerror = (e) => {
    if (onError) onError(e);
  };
  return eventSource;
}
