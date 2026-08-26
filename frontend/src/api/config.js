import http from './http';

export function getSystemConfig() {
  return http.get('/config');
}

export function updateSystemConfig(config) {
  return http.post('/config', config);
}
