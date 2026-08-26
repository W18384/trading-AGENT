import http from './http';

export function sendChatMessage(message, sessionId) {
  return http.post('/chat/message', {
    message,
    session_id: sessionId
  });
}

export function startDeepAnalysisSSE(payload, onEvent, onError, onComplete) {
  const url = '/api/chat/start_deep_analysis';
  
  fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  }).then(response => {
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    function read() {
      reader.read().then(({ done, value }) => {
        if (done) {
          if (onComplete) onComplete();
          return;
        }
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.substring(6));
              if (onEvent) onEvent(data);
            } catch (e) {
              console.error('SSE JSON parse error:', e, line);
            }
          }
        }
        read();
      }).catch(err => {
        if (onError) onError(err);
      });
    }

    read();
  }).catch(err => {
    if (onError) onError(err);
  });
}
