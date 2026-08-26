import http from './http';

export function getBatchQuotes(symbols) {
  const symStr = Array.isArray(symbols) ? symbols.join(',') : symbols;
  return http.get(`/stock/batch_quotes?symbols=${encodeURIComponent(symStr)}&_t=${Date.now()}`);
}

export function getStockDetail(symbol, marketType = 'A股') {
  return http.get(`/stock/detail?symbol=${encodeURIComponent(symbol)}&market_type=${encodeURIComponent(marketType)}`);
}

export function getChartData(symbol, period = 'minute', prevClose = 0) {
  return http.get(`/stock/chart_data?symbol=${encodeURIComponent(symbol)}&period=${encodeURIComponent(period)}&prev_close=${prevClose}`);
}
