import asyncio
import json
import uuid
import os
import sys
from typing import Dict, Any, Optional, List
from datetime import datetime

from fastapi import FastAPI, HTTPException, Body
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from src.graph import stock_graph_app, memory_checkpointer
from src.utils.intent_parser import parse_user_intent
from src.tools.stock_card_data import get_stock_detail_card_data, fetch_minute_chart_data, fetch_kline_chart_data, fetch_tencent_batch_quotes
import config

app = FastAPI(title="trading-AGENT Interactive Chat Center", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 挂载前端打包资源或静态资源
dist_dir = os.path.join(os.path.dirname(os.path.dirname(__file__)), "frontend", "dist")
static_dir = os.path.join(os.path.dirname(__file__), "static")

if os.path.exists(dist_dir) and os.path.exists(os.path.join(dist_dir, "assets")):
    app.mount("/assets", StaticFiles(directory=os.path.join(dist_dir, "assets")), name="assets")

if not os.path.exists(static_dir):
    os.makedirs(static_dir)
app.mount("/static", StaticFiles(directory=static_dir), name="static")

class ChatMessageRequest(BaseModel):
    message: str
    session_id: Optional[str] = None

class ConfirmAnalyzeRequest(BaseModel):
    symbol: str
    market_type: str = "A股"
    session_id: Optional[str] = None
    custom_instructions: Optional[str] = None

class ReplayRequest(BaseModel):
    thread_id: str
    from_node: str
    modified_state: Optional[Dict[str, Any]] = None

@app.get("/")
def read_root():
    if os.path.exists(dist_dir):
        dist_index = os.path.join(dist_dir, "index.html")
        if os.path.exists(dist_index):
            return FileResponse(dist_index)
    index_path = os.path.join(static_dir, "index.html")
    if os.path.exists(index_path):
        return FileResponse(index_path)
    return {"message": "trading-AGENT Chat Center API Running. Frontend is running on http://localhost:5173"}

from src.utils.llm_factory import (
    LLM_PRESETS,
    get_llm_config,
    save_llm_config,
    has_active_llm_config,
    test_llm_connection
)

@app.get("/api/config")
@app.get("/api/config/llm")
def get_config():
    """获取当前大模型配置、预设厂商列表及激活状态"""
    cfg = get_llm_config()
    return {
        "provider": cfg.get("provider", "qwen"),
        "model": cfg.get("model", "qwen-max"),
        "base_url": cfg.get("base_url", ""),
        "api_key": cfg.get("api_key", ""),
        "has_api_key": bool(cfg.get("api_key")),
        "is_active_llm": has_active_llm_config(),
        "is_quant_fallback": not has_active_llm_config(),
        "presets": LLM_PRESETS,
        # 向后兼容字段
        "LLM_MODEL": cfg.get("model", "qwen-max"),
        "OPENAI_API_BASE": cfg.get("base_url", ""),
        "HAS_DASHSCOPE_KEY": bool(cfg.get("api_key")) if cfg.get("provider") == "qwen" else False,
        "HAS_OPENAI_KEY": bool(cfg.get("api_key")) if cfg.get("provider") == "openai" else False
    }

@app.post("/api/config")
@app.post("/api/config/llm")
def update_config(data: Dict[str, Any] = Body(...)):
    """保存并热加载大模型配置"""
    saved = save_llm_config(data)
    return {
        "status": "success",
        "message": "大模型配置已成功保存并热生效！",
        "config": get_config()
    }

@app.post("/api/config/llm_test")
def test_config(data: Dict[str, Any] = Body(...)):
    """一键测试大模型连接连通性与响应延时"""
    return test_llm_connection(data)

@app.post("/api/chat/message")
def chat_message_handler(req: ChatMessageRequest):
    """
    智能对话处理入口：解析意图 ➔ 若提及股票，提取行情呈现专业行情卡片 ➔ 提示人机确认
    """
    user_input = req.message.strip()
    if not user_input:
        raise HTTPException(status_code=400, detail="消息内容不能为空")

    intent_result = parse_user_intent(user_input)

    if intent_result.get("is_stock_query"):
        card = intent_result.get("stock_card", {})
        return {
            "type": "stock_confirmation",
            "symbol": intent_result.get("symbol"),
            "stock_name": intent_result.get("stock_name"),
            "market_type": intent_result.get("market_type"),
            "stock_card": card,
            "prompt_text": f"已为您获取到 **【{card.get('name', '个股')} ({card.get('symbol', '')})】** 的最新行情与基本面数据。请问是否启动多智能体深度投研分析流程（技术面、基本面、舆情面、风控审查与选股评级）？"
        }
    else:
        return {
            "type": "chat_reply",
            "reply_text": intent_result.get("reply_text", "您好！我是 AI 智能选股分析助手。您可以输入股票名称或代码（如“贵州茅台”或“600519”），我将为您展示专业行情数据并开展深度投研！")
        }

@app.get("/api/stock/chart_data")
def get_chart_data(symbol: str, period: str = "minute", prev_close: Optional[float] = None):
    """
    根据股票代码与周期（分时 minute / 五日 fiveday / 日K daily / 周K weekly / 月K monthly）获取走势数据
    """
    if period == "minute":
        return fetch_minute_chart_data(symbol, prev_close=prev_close or 0.0)
    else:
        return fetch_kline_chart_data(symbol, period=period)

@app.get("/api/stock/batch_quotes")
def get_batch_quotes(symbols: str):
    """
    批量获取多只自选股最新实时行情 (极速并发，专用于自选股看板与顶部跑马灯)
    """
    sym_list = [s.strip() for s in symbols.split(",") if s.strip()]
    return fetch_tencent_batch_quotes(sym_list)

@app.get("/api/stock/detail")
def get_stock_detail(symbol: str, market_type: str = "A股"):
    """
    获取单只股票的全量基本面、五档买卖盘与逐笔明细卡片数据
    """
    return get_stock_detail_card_data(symbol, market_type=market_type)

@app.post("/api/chat/start_deep_analysis")
async def start_deep_analysis(req: ConfirmAnalyzeRequest):
    """
    用户人机交互确认后，启动 LangGraph 多智能体图推演，SSE 流式推送执行过程
    """
    thread_id = req.session_id or str(uuid.uuid4())

    initial_state = {
        "symbol": req.symbol,
        "market_type": req.market_type,
        "raw_market_data": {},
        "technical_analysis": None,
        "fundamental_analysis": None,
        "sentiment_analysis": None,
        "bull_analysis": None,
        "bear_analysis": None,
        "debate_summary": None,
        "risk_assessment": None,
        "final_recommendation": None,
        "messages": []
    }

    async def event_generator():
        thread_config = {"configurable": {"thread_id": thread_id}}
        
        yield f"data: {json.dumps({'type': 'init', 'thread_id': thread_id, 'symbol': req.symbol}, ensure_ascii=False)}\n\n"
        
        step_counter = 0
        try:
            async for event in stock_graph_app.astream(initial_state, thread_config, stream_mode="updates"):
                for node_name, node_output in event.items():
                    step_counter += 1
                    current_full_state = stock_graph_app.get_state(thread_config).values
                    
                    data_payload = {
                        "type": "node_complete",
                        "thread_id": thread_id,
                        "step_index": step_counter,
                        "node": node_name,
                        "update": node_output,
                        "full_state": current_full_state,
                        "timestamp": datetime.now().isoformat()
                    }
                    yield f"data: {json.dumps(data_payload, ensure_ascii=False)}\n\n"
                    await asyncio.sleep(0.05)

            final_state = stock_graph_app.get_state(thread_config).values
            yield f"data: {json.dumps({'type': 'completed', 'thread_id': thread_id, 'final_state': final_state}, ensure_ascii=False)}\n\n"

        except Exception as e:
            yield f"data: {json.dumps({'type': 'error', 'thread_id': thread_id, 'error': str(e)}, ensure_ascii=False)}\n\n"

    return StreamingResponse(event_generator(), media_type="text/event-stream")

@app.get("/api/history/{thread_id}")
def get_thread_history(thread_id: str):
    thread_config = {"configurable": {"thread_id": thread_id}}
    try:
        history_states = list(stock_graph_app.get_state_history(thread_config))
        history_data = []
        for index, state_snapshot in enumerate(reversed(history_states)):
            next_node = state_snapshot.next[0] if state_snapshot.next else "END"
            history_data.append({
                "step_index": index + 1,
                "config": state_snapshot.config,
                "next_node": next_node,
                "values": state_snapshot.values
            })
        return {"thread_id": thread_id, "history": history_data}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/replay")
async def replay_from_step(req: ReplayRequest):
    thread_config = {"configurable": {"thread_id": req.thread_id}}
    current_state = stock_graph_app.get_state(thread_config).values
    if not current_state:
        raise HTTPException(status_code=404, detail="找不到指定的运行线索 ID")

    if req.modified_state:
        updated_values = {**current_state, **req.modified_state}
        stock_graph_app.update_state(thread_config, updated_values)

    async def event_generator():
        yield f"data: {json.dumps({'type': 'replay_start', 'thread_id': req.thread_id, 'from_node': req.from_node}, ensure_ascii=False)}\n\n"
        
        step_counter = 0
        try:
            async for event in stock_graph_app.astream(None, thread_config, stream_mode="updates"):
                step_counter += 1
                node_name = list(event.keys())[0]
                node_output = event[node_name]
                current_full_state = stock_graph_app.get_state(thread_config).values
                
                data_payload = {
                    "type": "node_complete",
                    "thread_id": req.thread_id,
                    "step_index": step_counter,
                    "node": node_name,
                    "update": node_output,
                    "full_state": current_full_state,
                    "is_replay": True,
                    "timestamp": datetime.now().isoformat()
                }
                yield f"data: {json.dumps(data_payload, ensure_ascii=False)}\n\n"
                await asyncio.sleep(0.1)

            final_state = stock_graph_app.get_state(thread_config).values
            yield f"data: {json.dumps({'type': 'completed', 'thread_id': req.thread_id, 'final_state': final_state}, ensure_ascii=False)}\n\n"

        except Exception as e:
            yield f"data: {json.dumps({'type': 'error', 'thread_id': req.thread_id, 'error': str(e)}, ensure_ascii=False)}\n\n"

    return StreamingResponse(event_generator(), media_type="text/event-stream")

# ==============================================================================
# Vibe-Trading 风格影子模拟持仓 (Shadow Portfolio Account) 与 MCP 服务端点
# ==============================================================================
SHADOW_PORTFOLIO_FILE = os.path.join(os.path.dirname(__file__), "shadow_portfolio.json")

def load_shadow_portfolio():
    if os.path.exists(SHADOW_PORTFOLIO_FILE):
        try:
            with open(SHADOW_PORTFOLIO_FILE, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            pass
    return {
        "cash": 1000000.0,
        "initial_capital": 1000000.0,
        "positions": [
            {
                "symbol": "600519",
                "name": "贵州茅台",
                "shares": 300,
                "buy_price": 1420.0,
                "buy_date": "2026-08-15",
                "reason": "AI投研模型推荐：低估值龙头+高护城河"
            },
            {
                "symbol": "300750",
                "name": "宁德时代",
                "shares": 1000,
                "buy_price": 185.0,
                "buy_date": "2026-08-18",
                "reason": "Alpha 动量金叉突破+出海高景气"
            }
        ]
    }

def save_shadow_portfolio(data):
    with open(SHADOW_PORTFOLIO_FILE, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

# --------------------------------------------------------------------------
# 专业级 A 股模拟交易 (Paper Trading) API
# --------------------------------------------------------------------------
from src.tools.paper_trading import (
    get_paper_account_overview,
    init_or_reset_paper_account,
    calculate_trade_limits,
    execute_paper_buy,
    execute_paper_sell,
    get_paper_transactions,
    get_paper_positions
)

class InitPaperAccountRequest(BaseModel):
    initial_capital: float
    reset_positions: bool = True

class PaperTradeLimitRequest(BaseModel):
    symbol: str
    price: float
    side: str = "BUY"
    fraction: float = 1.0

class PaperTradeBuyRequest(BaseModel):
    symbol: str
    name: Optional[str] = None
    price: float
    shares: int

class PaperTradeSellRequest(BaseModel):
    symbol: str
    price: float
    shares: int

@app.get("/api/paper/account")
@app.get("/api/paper/overview")
def api_get_paper_account():
    """获取模拟盘全景账户报表（含最新持仓与浮动盈亏）"""
    return get_paper_account_overview()

@app.post("/api/paper/account/init")
def api_init_paper_account(req: InitPaperAccountRequest):
    """设置初始本金或一键重置账户"""
    try:
        return init_or_reset_paper_account(req.initial_capital, req.reset_positions)
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@app.post("/api/paper/trade/calculate")
def api_calculate_trade_limits(req: PaperTradeLimitRequest):
    """预计算交易上限、整手数、所需资金与预估手续费"""
    try:
        return calculate_trade_limits(req.symbol, req.price, req.side, req.fraction)
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@app.post("/api/paper/trade/buy")
def api_paper_buy(req: PaperTradeBuyRequest):
    """执行模拟买入"""
    try:
        stock_name = req.name or req.symbol
        if not req.name:
            quote = get_stock_detail_card_data(req.symbol)
            stock_name = quote.get("name", req.symbol) if quote else req.symbol
        return execute_paper_buy(req.symbol, stock_name, req.price, req.shares)
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@app.post("/api/paper/trade/sell")
def api_paper_sell(req: PaperTradeSellRequest):
    """执行模拟卖出"""
    try:
        return execute_paper_sell(req.symbol, req.price, req.shares)
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@app.get("/api/paper/transactions")
def api_get_paper_transactions(limit: int = 50, symbol: Optional[str] = None):
    """获取历史成交流水（支持按个股筛选）"""
    return get_paper_transactions(limit=limit, symbol=symbol)

@app.get("/api/paper/positions")
def api_get_paper_positions():
    """获取当前持仓列表"""
    return get_paper_positions()

@app.get("/api/paper/rules")
def api_get_paper_rules(symbol: str = "600519"):
    """获取指定标的的证券交易交收规则 (T+0 / T+1 / 涨跌停 / 印花税率)"""
    from src.tools.paper_trading import get_instrument_trading_rules
    return get_instrument_trading_rules(symbol)

@app.post("/api/paper/settle_t1")
def api_settle_paper_t1():
    """模拟进入下一个交易日 (跨日结算，自动解冻全部 T+1 持仓)"""
    from src.tools.paper_trading import check_and_settle_daily_t1, get_paper_account_overview
    check_and_settle_daily_t1(force=True)
    return {
        "status": "success",
        "message": "已成功模拟跨日结算：所有 A 股持仓已完成 T+1 解冻，今日全部转为可用可卖股数！",
        "overview": get_paper_account_overview()
    }

# 兼容旧接口 (向后兼容)
@app.get("/api/portfolio/shadow")
def get_shadow_portfolio():
    overview = get_paper_account_overview()
    return {
        "cash": overview["available_cash"],
        "total_market_value": overview["total_market_value"],
        "total_assets": overview["total_assets"],
        "total_pnl": overview["total_return_amount"],
        "total_pnl_pct": overview["total_return_pct"],
        "positions": overview["positions"]
    }

@app.post("/api/portfolio/shadow/buy")
def add_shadow_position(req: PaperTradeBuyRequest):
    return api_paper_buy(req)

@app.get("/api/mcp/info")
def get_mcp_info():
    """
    获取 MCP (Model Context Protocol) 服务集成指南与工具清单
    """
    return {
        "server_name": "trading-AGENT-MCP",
        "description": "基于 LangGraph 与 Vibe-Trading 量化因子的 MCP 投研工具服务器",
        "status": "ready",
        "entry_point": "src/mcp_server.py",
        "tools": [
            {
                "name": "get_stock_quote",
                "description": "获取股票实时五档行情与基本面估值指标"
            },
            {
                "name": "get_alpha_factors",
                "description": "计算 Vibe Alpha 因子多维打分矩阵（动量、估值、质量、情绪）"
            },
            {
                "name": "get_backtest_metrics",
                "description": "获取 60 日历史量化策略回测胜率、夏普比率与 PnL 收益曲线"
            },
            {
                "name": "run_multi_agent_analysis",
                "description": "启动 LangGraph 6 节点多智能体全景选股投研推演"
            }
        ],
        "claude_desktop_config": {
            "mcpServers": {
                "trading-agent": {
                    "command": sys.executable,
                    "args": ["-m", "src.mcp_server"],
                    "cwd": os.path.abspath(os.path.dirname(__file__))
                }
            }
        }
    }

# ==========================================================================
# 实时 AI 盯盘与自动买卖点决策哨兵引擎 API (AI Market Sentinel)
# ==========================================================================
from src.tools.sentinel_engine import sentinel_engine

class SentinelConfigRequest(BaseModel):
    symbols: Optional[List[str]] = None
    mode: Optional[str] = None
    take_profit_pct: Optional[float] = None
    stop_loss_pct: Optional[float] = None
    poll_interval: Optional[int] = None

@app.get("/api/sentinel/status")
def get_sentinel_status():
    """获取当前 AI 盯盘哨兵状态与决策记录"""
    return sentinel_engine.get_status()

@app.post("/api/sentinel/start")
async def start_sentinel(req: Optional[SentinelConfigRequest] = None):
    """启动 AI 实时盯盘哨兵"""
    if req:
        sentinel_engine.configure(
            symbols=req.symbols,
            mode=req.mode,
            take_profit=req.take_profit_pct,
            stop_loss=req.stop_loss_pct,
            poll_interval=req.poll_interval
        )
    return await sentinel_engine.start()

@app.post("/api/sentinel/stop")
async def stop_sentinel():
    """暂停 / 停止 AI 实时盯盘哨兵"""
    return await sentinel_engine.stop()

@app.post("/api/sentinel/config")
def update_sentinel_config(req: SentinelConfigRequest):
    """更新盯盘参数与监控池"""
    return sentinel_engine.configure(
        symbols=req.symbols,
        mode=req.mode,
        take_profit=req.take_profit_pct,
        stop_loss=req.stop_loss_pct,
        poll_interval=req.poll_interval
    )

@app.get("/api/sentinel/events")
async def sentinel_events_stream():
    """SSE 实时推送 AI 盯盘事件流（异动告警、AI 买卖信号、自动模拟盘成交）"""
    queue = sentinel_engine.subscribe_events()

    async def event_generator():
        try:
            # 首次连接发送当前状态
            init_msg = json.dumps({"type": "init", "status": sentinel_engine.get_status()}, ensure_ascii=False)
            yield f"data: {init_msg}\n\n"

            while True:
                event = await queue.get()
                yield f"data: {json.dumps(event, ensure_ascii=False)}\n\n"
        except asyncio.CancelledError:
            pass
        finally:
            sentinel_engine.unsubscribe_events(queue)

    return StreamingResponse(event_generator(), media_type="text/event-stream")

@app.post("/api/sentinel/quick_evaluate")
async def quick_evaluate_stock(req: Dict[str, Any] = Body(...)):
    """对单只股票即时触发一次 AI 盯盘决策推演"""
    symbol = req.get("symbol", "002582")
    quotes = fetch_tencent_batch_quotes([symbol])
    if not quotes:
        raise HTTPException(status_code=404, detail="无法获取该股票实时行情")
    q = quotes[0]
    positions = get_paper_positions()
    holding = next((p for p in positions if p.get("symbol") == symbol), None)
    
    trigger_reason = req.get("reason") or "用户手动请求 AI 哨兵即时买卖点推演"
    suggested_action = req.get("action") or ("SELL" if holding else "BUY")
    
    decision = await sentinel_engine._call_ai_arbitration(
        symbol=symbol,
        name=q.get("name", symbol),
        price=q.get("latest_price", 10.0),
        quote=q,
        holding=holding,
        trigger_reason=trigger_reason,
        suggested_action=suggested_action
    )
    
    await sentinel_engine._execute_or_notify(
        symbol=symbol,
        name=q.get("name", symbol),
        price=q.get("latest_price", 10.0),
        decision=decision,
        holding=holding
    )
    return decision

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app:app", host="127.0.0.1", port=8000, reload=True)
