import http from './http';

export function getPaperAccount() {
  return http.get('/paper/account');
}

export function executePaperOrder(payload) {
  return http.post('/paper/order', payload);
}

export function resetPaperAccount(initialCash = 1000000) {
  return http.post('/paper/reset', { initial_cash: initialCash });
}

export function getPaperTransactions(symbol = '') {
  const query = symbol ? `?symbol=${encodeURIComponent(symbol)}` : '';
  return http.get(`/paper/transactions${query}`);
}
