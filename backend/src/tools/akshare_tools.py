import akshare as ak
import yfinance as yf
import pandas as pd
from typing import Dict, Any
from src.tools.stock_card_data import fetch_tencent_stock_quote

def fetch_stock_data(symbol: str, market_type: str = "A股") -> Dict[str, Any]:
    """
    根据股票代码与市场类型获取基础行情数据与指标（整合极速腾讯接口与 AkShare/yfinance 备用）
    """
    data = {"symbol": symbol, "market_type": market_type}
    
    # 1. 极速从腾讯接口拉取实时数据
    t_quote = fetch_tencent_stock_quote(symbol)
    if t_quote and t_quote.get("found"):
        data["stock_name"] = t_quote["name"]
        data["latest_price"] = t_quote["latest_price"]
        data["change_pct"] = t_quote["change_pct"]
        data["company_info"] = {
            "股票名称": t_quote["name"],
            "股票代码": t_quote["symbol"],
            "最新价": t_quote["latest_price"],
            "涨跌幅": f"{t_quote['change_pct']}%",
            "今开": t_quote["open"],
            "昨收": t_quote["prev_close"],
            "最高": t_quote["high"],
            "最低": t_quote["low"],
            "市盈率(PE)": t_quote["pe_ttm"],
            "市净率(PB)": t_quote["pb"],
            "总市值": t_quote["total_mv"],
            "换手率": t_quote["turnover_rate"]
        }

    # 2. 尝试拉取 K 线
    try:
        if market_type == "A股":
            df_kline = ak.stock_zh_a_hist(symbol=symbol, period="daily", adjust="qfq")
            if not df_kline.empty:
                data["klines"] = df_kline.tail(30).to_dict(orient="records")
                if "latest_price" not in data:
                    data["latest_price"] = float(df_kline.iloc[-1]["收盘"])
                    data["change_pct"] = float(df_kline.iloc[-1]["涨跌幅"])
        else:
            ticker = yf.Ticker(symbol)
            hist = ticker.history(period="1mo")
            if not hist.empty:
                data["klines"] = hist.tail(30).reset_index().to_dict(orient="records")
                if "latest_price" not in data:
                    data["latest_price"] = float(hist.iloc[-1]["Close"])
            if "company_info" not in data:
                data["company_info"] = ticker.info

    except Exception as e:
        data["kline_error"] = str(e)

    return data
