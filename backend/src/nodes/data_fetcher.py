from typing import Dict, Any
from src.state import AgentState
from src.tools.akshare_tools import fetch_stock_data
from src.tools.paper_trading import get_instrument_trading_rules

def data_fetcher_node(state: AgentState) -> Dict[str, Any]:
    """
    数据采集节点：负责从网络拉取最新的行情、基本面与个股对应的 T+0/T+1 交易制度规则
    """
    symbol = state["symbol"]
    market_type = state.get("market_type", "A股")
    
    print(f"[Data Fetcher] 正在拉取股票 [{symbol}] ({market_type}) 行情数据与动态交易交收规则...")
    raw_data = fetch_stock_data(symbol, market_type)
    trading_rules = get_instrument_trading_rules(symbol)
    raw_data["trading_rules"] = trading_rules
    
    return {
        "raw_market_data": raw_data,
        "trading_rules": trading_rules
    }
