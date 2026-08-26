from typing import Dict, Any
from langchain_core.messages import SystemMessage, HumanMessage
from src.state import AgentState
from src.utils.llm_factory import get_llm

def bull_analyst_node(state: AgentState) -> Dict[str, Any]:
    """
    多方分析师 (Bull Analyst) 智能体节点：
    扮演激进多头/成长价值挖掘者，结合技术面、基本面与舆情面，
    深度提炼股票的核心上涨催化剂、业绩爆发潜力、筹码强支撑与多头进攻空间。
    """
    symbol = state.get("symbol", "未知")
    print(f"[Bull Analyst] 正在全力挖掘 [{symbol}] 的多头做多逻辑与上涨催化剂...")

    raw_data = state.get("raw_market_data", {})
    tech_summary = state.get("technical_analysis", "暂无技术面结论")
    fund_summary = state.get("fundamental_analysis", "暂无基本面结论")
    sent_summary = state.get("sentiment_analysis", "暂无舆情面结论")

    llm = get_llm(temperature=0.3)

    prompt = f"""你是一名顶尖的多头首席策略分析师（Bullish Equity Strategist）。
你的使命是立足于**看多视角**，深度挖掘股票 [{symbol}] 的内在价值低估、核心竞争壁垒与上涨催化剂，向投委会提出强有力的做多辩护。

【参考基础投研数据】：
- 最新股价: ¥{raw_data.get('latest_price', '--')}
- 今日涨跌幅: {raw_data.get('change_pct', '--')}%
- PE(TTM): {raw_data.get('pe_ttm', '--')} | PB: {raw_data.get('pb', '--')} | 总市值: {raw_data.get('total_mv', '--')}
- 技术面分析师前置意见:
{tech_summary}
- 基本面分析师前置意见:
{fund_summary}
- 舆情面分析师前置意见:
{sent_summary}

请输出结构化的【多方做多立论（Bull Case）】：
1. 🚀 **核心做多逻辑与上涨催化剂 (Key Catalysts)**：未来 1~6 个月最具确定性的爆发点或预期差
2. 🏰 **基本面安全边际与估值弹性**：行业地位、壁垒、盈利增长空间或估值修复潜力
3. 📈 **技术形态与筹码承接优势**：关键支撑位、主力吸筹迹象或突破信号
4. 🎯 **多方目标价区间与上行空间预期**：多头置信度 (0-100%) 与预期盈亏比
"""

    response = llm.invoke([
        SystemMessage(content="你是激进但逻辑严密的多方投资总监，专注于发掘超级牛股与非对称上行收益机会。"),
        HumanMessage(content=prompt)
    ])

    return {"bull_analysis": response.content}
