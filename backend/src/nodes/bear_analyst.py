from typing import Dict, Any
from langchain_core.messages import SystemMessage, HumanMessage
from src.state import AgentState
from src.utils.llm_factory import get_llm

def bear_analyst_node(state: AgentState) -> Dict[str, Any]:
    """
    空方分析师 (Bear Analyst) 智能体节点：
    扮演严苛空头/做空机构审查员，全面反驳做多假设，
    深入审查潜在财务造假/暴雷风险、估值泡沫、高位套牢盘压制及行业下行逆风。
    """
    symbol = state.get("symbol", "未知")
    print(f"[Bear Analyst] 正在全面挑刺审查 [{symbol}] 的空头看跌风险与致命缺陷...")

    raw_data = state.get("raw_market_data", {})
    tech_summary = state.get("technical_analysis", "暂无技术面结论")
    fund_summary = state.get("fundamental_analysis", "暂无基本面结论")
    sent_summary = state.get("sentiment_analysis", "暂无舆情面结论")

    llm = get_llm(temperature=0.3)

    prompt = f"""你是一名世界顶级做空对冲基金的首席空头审查官（Bearish Short-Seller Analyst）。
你的使命是立足于**看空/做空视角**，极其严苛地挑刺股票 [{symbol}] 的潜在风险、估值泡沫与逻辑硬伤，向投委会发出强烈的风险预警与反驳。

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

请输出结构化的【空方反驳与风险预警（Bear Case）】：
1. ⚠️ **核心暴雷隐患与逻辑硬伤 (Fatal Flaws)**：财报瑕疵、现金流恶化、行业内卷或被替代风险
2. 📉 **估值泡沫与杀估值/业绩风险**：相比同业是否高估、未来业绩增速不及预期的杀逻辑可能
3. 🧱 **技术破位与上方密集套牢盘压制**：关键阻力位、主力出货派发迹象或量价顶背离
4. 🛑 **空方下行空间预测与最大回撤警告**：看空置信度 (0-100%) 与潜在下跌支撑底线
"""

    response = llm.invoke([
        SystemMessage(content="你是极度严苛、风险厌恶的顶级做空对冲基金分析师，专门拆穿估值泡沫与多头叙事陷阱。"),
        HumanMessage(content=prompt)
    ])

    return {"bear_analysis": response.content}
