import json
import sys
from typing import Dict, Any, Optional

try:
    from mcp.server.fastmcp import FastMCP
    HAS_FASTMCP = True
except ImportError:
    HAS_FASTMCP = False

from src.tools.stock_card_data import get_stock_detail_card_data
from src.tools.akshare_tools import fetch_stock_data
from src.graph import stock_graph_app

if HAS_FASTMCP:
    # 采用标准 FastMCP 协议构建服务
    mcp = FastMCP("trading-AGENT-MCP")

    @mcp.tool()
    def get_stock_quote(symbol: str, market_type: str = "A股") -> str:
        """
        获取股票实时五档行情、估值指标（PE/PB/市值/换手率）及基础信息。
        :param symbol: 股票代码或名称，如 '600519', '002582', 'NVDA'
        :param market_type: 市场类型，可选 'A股' 或 '美股'
        """
        data = get_stock_detail_card_data(symbol, market_type)
        return json.dumps(data, ensure_ascii=False, indent=2)

    @mcp.tool()
    def get_alpha_factors(symbol: str, market_type: str = "A股") -> str:
        """
        计算股票的 Vibe Alpha 因子多维打分矩阵（动量、估值、质量、情绪、综合评级）。
        :param symbol: 股票代码或名称
        :param market_type: 市场类型 ('A股' / '美股')
        """
        data = get_stock_detail_card_data(symbol, market_type)
        alpha = data.get("alpha_factors", {})
        return json.dumps({
            "symbol": data.get("symbol"),
            "name": data.get("name"),
            "alpha_factors": alpha
        }, ensure_ascii=False, indent=2)

    @mcp.tool()
    def get_backtest_metrics(symbol: str, market_type: str = "A股") -> str:
        """
        获取该股票的历史量化策略回测绩效（60日胜率、夏普比率、最大回撤及 PnL 收益走势）。
        :param symbol: 股票代码或名称
        :param market_type: 市场类型
        """
        data = get_stock_detail_card_data(symbol, market_type)
        return json.dumps({
            "symbol": data.get("symbol"),
            "name": data.get("name"),
            "backtest_metrics": data.get("backtest_metrics", {})
        }, ensure_ascii=False, indent=2)

    @mcp.tool()
    def run_multi_agent_analysis(symbol: str, market_type: str = "A股") -> str:
        """
        运行 LangGraph 多智能体协同选股投研分析（包含数据采集、技术面、基本面、舆情面、风控审查与投资总监研报）。
        :param symbol: 股票代码或名称
        :param market_type: 市场类型
        """
        initial_state = {
            "symbol": symbol,
            "market_type": market_type,
            "raw_market_data": {},
            "technical_analysis": None,
            "fundamental_analysis": None,
            "sentiment_analysis": None,
            "risk_assessment": None,
            "final_recommendation": None,
            "messages": []
        }
        
        result = stock_graph_app.invoke(initial_state)
        return json.dumps({
            "symbol": symbol,
            "market_type": market_type,
            "technical_analysis": result.get("technical_analysis"),
            "fundamental_analysis": result.get("fundamental_analysis"),
            "sentiment_analysis": result.get("sentiment_analysis"),
            "risk_assessment": result.get("risk_assessment"),
            "final_recommendation": result.get("final_recommendation")
        }, ensure_ascii=False, indent=2)


def run_stdio_jsonrpc_fallback():
    """
    轻量级 JSON-RPC 2.0 stdio 协议备用循环（无需额外依赖即可被任意 MCP 宿主调用）
    """
    tools = [
        {
            "name": "get_stock_quote",
            "description": "获取股票实时行情与基本面估值指标",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "symbol": {"type": "string", "description": "股票代码或名称"},
                    "market_type": {"type": "string", "default": "A股"}
                },
                "required": ["symbol"]
            }
        },
        {
            "name": "get_alpha_factors",
            "description": "计算股票 Alpha 因子多维打分矩阵",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "symbol": {"type": "string", "description": "股票代码或名称"},
                    "market_type": {"type": "string", "default": "A股"}
                },
                "required": ["symbol"]
            }
        },
        {
            "name": "get_backtest_metrics",
            "description": "获取股票 60 日历史量化策略回测指标与 PnL 走势",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "symbol": {"type": "string", "description": "股票代码或名称"},
                    "market_type": {"type": "string", "default": "A股"}
                },
                "required": ["symbol"]
            }
        },
        {
            "name": "run_multi_agent_analysis",
            "description": "启动 LangGraph 多智能体全景选股投研分析",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "symbol": {"type": "string", "description": "股票代码或名称"},
                    "market_type": {"type": "string", "default": "A股"}
                },
                "required": ["symbol"]
            }
        }
    ]

    for line in sys.stdin:
        if not line.strip():
            continue
        try:
            req = json.loads(line)
            method = req.get("method")
            req_id = req.get("id")

            if method == "tools/list":
                resp = {"jsonrpc": "2.0", "id": req_id, "result": {"tools": tools}}
            elif method == "tools/call":
                params = req.get("params", {})
                name = params.get("name")
                args = params.get("arguments", {})
                symbol = args.get("symbol", "600519")
                market = args.get("market_type", "A股")

                if name == "get_stock_quote":
                    data = get_stock_detail_card_data(symbol, market)
                    resp = {"jsonrpc": "2.0", "id": req_id, "result": {"content": [{"type": "text", "text": json.dumps(data, ensure_ascii=False)}]}}
                elif name == "get_alpha_factors":
                    data = get_stock_detail_card_data(symbol, market)
                    resp = {"jsonrpc": "2.0", "id": req_id, "result": {"content": [{"type": "text", "text": json.dumps(data.get("alpha_factors", {}), ensure_ascii=False)}]}}
                elif name == "get_backtest_metrics":
                    data = get_stock_detail_card_data(symbol, market)
                    resp = {"jsonrpc": "2.0", "id": req_id, "result": {"content": [{"type": "text", "text": json.dumps(data.get("backtest_metrics", {}), ensure_ascii=False)}]}}
                elif name == "run_multi_agent_analysis":
                    initial_state = {
                        "symbol": symbol,
                        "market_type": market,
                        "raw_market_data": {},
                        "technical_analysis": None,
                        "fundamental_analysis": None,
                        "sentiment_analysis": None,
                        "risk_assessment": None,
                        "final_recommendation": None,
                        "messages": []
                    }
                    result = stock_graph_app.invoke(initial_state)
                    resp = {"jsonrpc": "2.0", "id": req_id, "result": {"content": [{"type": "text", "text": json.dumps(result, ensure_ascii=False)}]}}
                else:
                    resp = {"jsonrpc": "2.0", "id": req_id, "error": {"code": -32601, "message": f"Tool '{name}' not found"}}
            else:
                resp = {"jsonrpc": "2.0", "id": req_id, "result": {"status": "ok"}}

            sys.stdout.write(json.dumps(resp, ensure_ascii=False) + "\n")
            sys.stdout.flush()
        except Exception as e:
            err_resp = {"jsonrpc": "2.0", "id": None, "error": {"code": -32603, "message": str(e)}}
            sys.stdout.write(json.dumps(err_resp, ensure_ascii=False) + "\n")
            sys.stdout.flush()

if __name__ == "__main__":
    if HAS_FASTMCP:
        mcp.run(transport="stdio")
    else:
        run_stdio_jsonrpc_fallback()
