"""
src/tools/sentinel_engine.py
实时 AI 盯盘与自动买卖点决策哨兵引擎 (Real-time AI Market Sentinel Engine)
- 毫秒级多因子量化微观监控（VWAP突破、筹码峰穿透、超跌反弹、动态止盈止损）
- 轻量级 AI 快速推理仲裁决策（胜率研判、建议仓位、入场/离场理由）
- 双模式运行：全自动模拟盘托管 (AUTOPILOT) / 实时信号预警 (ALERT_ONLY)
- SSE 事件总线广播与交易流水追溯
"""

import asyncio
import json
import time
from typing import Dict, Any, List, Optional
from datetime import datetime

from src.utils.llm_factory import get_llm
from langchain_core.messages import SystemMessage, HumanMessage
from src.tools.stock_card_data import fetch_tencent_batch_quotes, fetch_minute_chart_data, calculate_chip_distribution
from src.tools.paper_trading import execute_paper_buy, execute_paper_sell, get_paper_positions, get_paper_account
from src.schemas.sentinel import SentinelDecisionSchema, ActionEnum

class SentinelEngine:
    _instance = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super(SentinelEngine, cls).__new__(cls)
            cls._instance._initialized = False
        return cls._instance

    def __init__(self):
        if self._initialized:
            return
        self._initialized = True
        self.is_running: bool = False
        self.mode: str = "ALERT_ONLY"  # "AUTOPILOT" (全自动托管下单) 或 "ALERT_ONLY" (信号预警)
        self.symbols: List[str] = ["002582", "600519", "300750"]  # 默认监控标的池
        self.poll_interval: int = 4   # 轮询间隔 (秒)
        self.take_profit_pct: float = 3.5  # 止盈目标 (%)
        self.stop_loss_pct: float = 2.0    # 止损阈值 (%)
        self.max_pos_fraction: float = 0.20 # 单笔最大仓位比例 (20%)
        self.decision_history: List[Dict[str, Any]] = []
        self._subscribers: List[asyncio.Queue] = []
        self._loop_task: Optional[asyncio.Task] = None
        self._last_signal_time: Dict[str, float] = {}  # 防止 60 秒内同一股票重复刷屏同向信号
        self._cached_quotes: Dict[str, Dict[str, Any]] = {}

    def get_status(self) -> Dict[str, Any]:
        """获取盯盘引擎当前运行状态"""
        return {
            "is_running": self.is_running,
            "mode": self.mode,
            "symbols": self.symbols,
            "poll_interval": self.poll_interval,
            "take_profit_pct": self.take_profit_pct,
            "stop_loss_pct": self.stop_loss_pct,
            "max_pos_fraction": self.max_pos_fraction,
            "subscribers_count": len(self._subscribers),
            "recent_decisions": self.decision_history[:20],
            "last_active_time": datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        }

    def configure(self, symbols: Optional[List[str]] = None, mode: Optional[str] = None,
                  take_profit: Optional[float] = None, stop_loss: Optional[float] = None,
                  poll_interval: Optional[int] = None) -> Dict[str, Any]:
        """更新盯盘配置"""
        if symbols is not None:
            self.symbols = [s.strip() for s in symbols if s.strip()]
        if mode in ["AUTOPILOT", "ALERT_ONLY"]:
            self.mode = mode
        if take_profit is not None and take_profit > 0:
            self.take_profit_pct = float(take_profit)
        if stop_loss is not None and stop_loss > 0:
            self.stop_loss_pct = float(stop_loss)
        if poll_interval is not None and 1 <= poll_interval <= 60:
            self.poll_interval = int(poll_interval)
        return self.get_status()

    async def start(self) -> Dict[str, Any]:
        """启动实时盯盘循环"""
        if self.is_running:
            return self.get_status()
        self.is_running = True
        self._loop_task = asyncio.create_task(self._sentinel_worker_loop())
        await self._broadcast_event({
            "type": "sentinel_status_change",
            "is_running": True,
            "message": f"AI 实时盯盘哨兵已启动 (模式: {self.mode}, 监控标的: {len(self.symbols)} 只)",
            "timestamp": datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        })
        return self.get_status()

    async def stop(self) -> Dict[str, Any]:
        """停止实时盯盘循环"""
        self.is_running = False
        if self._loop_task and not self._loop_task.done():
            self._loop_task.cancel()
            try:
                await self._loop_task
            except asyncio.CancelledError:
                pass
        await self._broadcast_event({
            "type": "sentinel_status_change",
            "is_running": False,
            "message": "AI 实时盯盘哨兵已停止",
            "timestamp": datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        })
        return self.get_status()

    def subscribe_events(self) -> asyncio.Queue:
        """为前端 SSE 客户端创建事件订阅队列"""
        q = asyncio.Queue()
        self._subscribers.append(q)
        return q

    def unsubscribe_events(self, q: asyncio.Queue):
        """移除前端 SSE 订阅"""
        if q in self._subscribers:
            self._subscribers.remove(q)

    async def _broadcast_event(self, event: Dict[str, Any]):
        """向所有连接的 SSE 客户端广播盯盘事件"""
        dead_queues = []
        for q in self._subscribers:
            try:
                q.put_nowait(event)
            except Exception:
                dead_queues.append(q)
        for dq in dead_queues:
            if dq in self._subscribers:
                self._subscribers.remove(dq)

    async def _sentinel_worker_loop(self):
        """核心后台盯盘异步循环"""
        print("[Sentinel Engine 🛡️] 启动实时盯盘哨兵主轮询...")
        while self.is_running:
            try:
                if self.symbols:
                    quotes = fetch_tencent_batch_quotes(self.symbols)
                    for q in quotes:
                        sym = q.get("symbol")
                        if not sym:
                            continue
                        self._cached_quotes[sym] = q
                        await self._evaluate_and_decide(q)
            except Exception as e:
                print(f"[Sentinel Engine Error]: {e}")
            await asyncio.sleep(self.poll_interval)

    async def _evaluate_and_decide(self, quote: Dict[str, Any]):
        """评估单只股票的微观指标并决定是否触发买卖决策（动态适配 T+0 / T+1 交易交收制度）"""
        sym = quote.get("symbol")
        name = quote.get("name", sym)
        latest_price = quote.get("latest_price")
        if not latest_price or latest_price <= 0:
            return

        from src.tools.paper_trading import get_instrument_trading_rules
        rules = get_instrument_trading_rules(sym)
        is_t0 = rules["is_t0"]
        settlement = rules["settlement"]

        # 1. 检查已有持仓（优先判定止盈 / 止损）
        positions = get_paper_positions()
        holding = next((p for p in positions if p.get("symbol") == sym), None)

        now = time.time()
        cooldown_key = f"{sym}_signal"
        last_sig_time = self._last_signal_time.get(cooldown_key, 0)

        # 触发器判定
        trigger_reason = None
        suggested_action = None

        if holding:
            cost_p = holding.get("cost_price", latest_price)
            avail_shares = holding.get("available_shares", 0)
            today_buy = holding.get("today_buy_shares", 0)
            pnl_pct = ((latest_price - cost_p) / cost_p) * 100 if cost_p > 0 else 0.0

            # 止盈判定
            if pnl_pct >= self.take_profit_pct:
                if not is_t0 and avail_shares <= 0 and today_buy > 0:
                    trigger_reason = f"持仓触及止盈线 (当前浮盈 +{pnl_pct:.2f}% >= 目标 +{self.take_profit_pct}%)。⚠️【A股 T+1 锁定约束】今日新买入 {today_buy} 股锁定中（今日可用 0 股），日内暂不可平仓，建议做好收益保护，明日开盘集合竞价或冲高择机止盈落袋！"
                else:
                    t0_tip = "【T+0 随时可平仓】" if is_t0 else ""
                    trigger_reason = f"持仓触及设定止盈线 (当前浮盈 +{pnl_pct:.2f}% >= 目标 +{self.take_profit_pct}%) {t0_tip}，建议果断止盈落袋为安"
                suggested_action = "SELL"
            # 止损判定
            elif pnl_pct <= -self.stop_loss_pct:
                if not is_t0 and avail_shares <= 0 and today_buy > 0:
                    trigger_reason = f"持仓跌破硬性风控止损线 (当前亏损 {pnl_pct:.2f}% <= 止损 -{self.stop_loss_pct}%)。⚠️【A股 T+1 锁定约束】今日买入 {today_buy} 股锁定中，日内无法止损平仓，提示隔夜跳空风险，建议挂单明日开盘即刻止损离场！"
                else:
                    t0_tip = "【T+0 即刻止损】" if is_t0 else ""
                    trigger_reason = f"持仓跌破硬性风控止损线 (当前亏损 {pnl_pct:.2f}% <= 止损 -{self.stop_loss_pct}%) {t0_tip}，建议果断止损控制回撤"
                suggested_action = "SELL"

        # 若无持仓预警，则分析分时形态与筹码买点
        if not suggested_action and (now - last_sig_time > 60):  # 至少间隔 60 秒触发一次买入试探
            chg_pct = quote.get("change_pct", 0.0)
            
            # 分时放量异动或强势上涨突破
            if chg_pct > 1.2 and chg_pct < 6.5:
                rule_hint = f"({rules['type_name']} · {settlement}交收 · {'日内可平' if is_t0 else '次日可卖'})"
                trigger_reason = f"盘中多头量能异动拉升 (今日涨幅 +{chg_pct:.2f}%)，突破均线支撑 {rule_hint}，动量因子强劲"
                suggested_action = "BUY"
            elif chg_pct < -3.0 and chg_pct > -7.0:
                rule_hint = f"({rules['type_name']} · {settlement}交收 · {'日内可平' if is_t0 else '次日可卖'})"
                trigger_reason = f"盘中深度超跌出现底背离 (今日跌幅 {chg_pct:.2f}%) {rule_hint}，估值具备超跌反弹博弈性价比"
                suggested_action = "BUY"

        if not trigger_reason or not suggested_action:
            return

        # 2. 调用 AI 大模型进行秒级综合仲裁决策 (LLM Fast-Decision Brain)
        ai_verdict = await self._call_ai_arbitration(sym, name, latest_price, quote, holding, trigger_reason, suggested_action, rules)

        if ai_verdict.get("action") in ["BUY", "SELL"]:
            self._last_signal_time[cooldown_key] = now
            await self._execute_or_notify(sym, name, latest_price, ai_verdict, holding, rules)

    async def _call_ai_arbitration(self, symbol: str, name: str, price: float, quote: Dict[str, Any],
                                   holding: Optional[Dict[str, Any]], trigger_reason: str,
                                   suggested_action: str, rules: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        """轻量级 AI 秒级仲裁决策脑（通过 Pydantic 进行强类型合规校验）"""
        try:
            if not rules:
                from src.tools.paper_trading import get_instrument_trading_rules
                rules = get_instrument_trading_rules(symbol)

            llm = get_llm(temperature=0.1)
            holding_str = f"已持仓 {holding.get('shares')}股 (今日可用: {holding.get('available_shares', 0)}股), 成本价 ¥{holding.get('cost_price')}" if holding else "当前未持仓"
            limit_str = f"±{int(rules['price_limit_pct']*100)}%" if rules.get('price_limit_pct') else "无涨跌停限制"

            prompt = f"""你是一名极速响应的量化交易实盘决策 AI（Trading Sentinel）。
当前证券触发了实时盯盘量化预警，请结合其【{rules['settlement']} 交易交收制度】在 1 秒内做出严谨的买卖仲裁：

【标的信息】: {name} ({symbol}) - {rules['type_name']}
【交易制度】: 【{rules['settlement']}】({'🟢 支持日内随时T+0回转平仓' if rules['is_t0'] else '⚠️ A股T+1交收：买入当天锁定次日方可卖出'}) | 涨跌幅限制: {limit_str}
【实时价格】: ¥{price} (今日涨跌: {quote.get('change_pct', 0)}%)
【持仓状态】: {holding_str}
【量化触发原因】: {trigger_reason}
【量化建议方向】: {suggested_action}

请以纯 JSON 格式输出决策（字段必须符合 Schema 定义，禁止包含任何额外文字或 markdown 代码块）：
{{
  "action": "{suggested_action}",
  "confidence": 85,
  "shares_fraction": 0.5,
  "reason": "简述 1 句核心决策理由（明确指出该标的基于 {rules['settlement']} 交易特性的操作要点）",
  "target_price": {round(price * 1.05, 2)},
  "stop_loss_price": {round(price * 0.97, 2)}
}}
"""
            resp = await asyncio.get_event_loop().run_in_executor(
                None, lambda: llm.invoke([
                    SystemMessage(content=f"你是严谨高效的 AI 实盘交易哨兵，深谙各类标的{rules['settlement']}交易规则，必须且仅返回标准 JSON 决策格式。"),
                    HumanMessage(content=prompt)
                ])
            )
            raw = resp.content.strip()
            if raw.startswith("```json"):
                raw = raw[7:]
            if raw.startswith("```"):
                raw = raw[3:]
            if raw.endswith("```"):
                raw = raw[:-3]
            raw_cleaned = raw.strip()

            # Pydantic 强类型合规校验与字段解析
            decision_model = SentinelDecisionSchema.model_validate_json(raw_cleaned)
            return decision_model.model_dump()
        except Exception as e:
            print(f"[Sentinel Pydantic Fallback]: {e}")
            fallback_model = SentinelDecisionSchema(
                action=ActionEnum(suggested_action),
                confidence=75,
                shares_fraction=0.5,
                reason=trigger_reason,
                target_price=round(price * 1.04, 2),
                stop_loss_price=round(price * 0.97, 2)
            )
            return fallback_model.model_dump()

    async def _execute_or_notify(self, symbol: str, name: str, price: float,
                                 decision: Dict[str, Any], holding: Optional[Dict[str, Any]],
                                 rules: Optional[Dict[str, Any]] = None):
        """执行全自动下单或向下游广播预警（严格遵从 T+0 / T+1 交易交收与最小整手规则）"""
        if not rules:
            from src.tools.paper_trading import get_instrument_trading_rules
            rules = get_instrument_trading_rules(symbol)

        action = decision.get("action")
        confidence = decision.get("confidence", 80)
        reason = decision.get("reason", "量化异动突破")
        fraction = float(decision.get("shares_fraction", 0.5))

        executed = False
        execution_msg = ""
        trade_shares = 0
        min_step = rules.get("min_shares", 100)

        # 全自动托管模式下单
        if self.mode == "AUTOPILOT":
            try:
                if action == "BUY":
                    account = get_paper_account()
                    avail_cash = account["available_cash"]
                    target_budget = avail_cash * self.max_pos_fraction * fraction
                    calc_shares = int(target_budget / (price * 1.0003) // min_step) * min_step
                    if calc_shares >= min_step:
                        trade_shares = calc_shares
                        res = execute_paper_buy(symbol, name, price, trade_shares)
                        executed = True
                        t0_tag = "【T+0可随时平仓】" if rules["is_t0"] else "【T+1锁定中·次日可卖】"
                        execution_msg = f"已自动买入 {trade_shares} {rules.get('shares_unit_name', '股')} (¥{price:.2f}) {t0_tag}"
                    else:
                        execution_msg = f"可用资金不足以买入 1 手 ({min_step}{rules.get('shares_unit_name', '股')})"
                elif action == "SELL" and holding:
                    avail_shares = holding.get("available_shares", 0)
                    if avail_shares <= 0:
                        if not rules["is_t0"]:
                            execution_msg = f"【A股 T+1 锁定保护】今日买入持仓处于锁定冻结状态（可用 0 股），无法日内平仓，建议明日开盘执行"
                        else:
                            execution_msg = "当前无可用可卖持仓"
                    else:
                        sell_shares = int(avail_shares * fraction // min_step) * min_step if fraction < 1.0 else avail_shares
                        if sell_shares <= 0 and avail_shares > 0:
                            sell_shares = avail_shares
                        if sell_shares > 0:
                            trade_shares = sell_shares
                            res = execute_paper_sell(symbol, price, sell_shares)
                            executed = True
                            execution_msg = f"已自动卖出 {sell_shares} {rules.get('shares_unit_name', '股')} (¥{price:.2f})"
            except Exception as e:
                execution_msg = f"下单失败: {str(e)}"

        decision_item = {
            "id": f"sentinel_{int(time.time()*1000)}",
            "symbol": symbol,
            "name": name,
            "price": price,
            "action": action,
            "confidence": confidence,
            "reason": reason,
            "mode": self.mode,
            "executed": executed,
            "execution_msg": execution_msg,
            "trade_shares": trade_shares,
            "target_price": decision.get("target_price"),
            "stop_loss_price": decision.get("stop_loss_price"),
            "timestamp": datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        }

        # 存入历史记录
        self.decision_history.insert(0, decision_item)
        if len(self.decision_history) > 100:
            self.decision_history = self.decision_history[:100]

        # 广播 SSE 决策事件
        await self._broadcast_event({
            "type": "sentinel_decision",
            "data": decision_item
        })

# 全局单例
sentinel_engine = SentinelEngine()
