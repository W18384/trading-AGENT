from typing import Dict, Any
from langchain_core.messages import SystemMessage, HumanMessage
from src.state import AgentState
from src.utils.llm_factory import get_llm

def technical_analyst_node(state: AgentState) -> Dict[str, Any]:
    """
    技术面分析专家节点：结合移动平均线(MA)、MACD、成交量及趋势判断
    """
    print(f"[Technical Analyst] 正在评估 [{state['symbol']}] 技术形态...")
    raw_data = state.get("raw_market_data", {})
    klines = raw_data.get("klines", [])

    llm = get_llm(temperature=0.2)

    prompt = f"""你是一名资深的技术分析专家。
请根据以下近期K线行情数据（近30日数据摘要），评估股票 [{state['symbol']}] 的技术面特征：
最新价格: {raw_data.get('latest_price', '未知')}
涨跌幅: {raw_data.get('change_pct', '未知')}%
K线摘要数据: {str(klines[-5:]) if klines else '无'}

请提供结构化的技术面分析结论：
1. 价格趋势 (上涨/下跌/震荡)
2. 支撑位与阻力位预测
3. 成交量特征分析
4. 技术面买入/观望/卖出建议及置信度 (0-100%)
"""
    
    response = llm.invoke([
        SystemMessage(content="你是一位客观专业的证券技术分析师。"),
        HumanMessage(content=prompt)
    ])
    
    return {"technical_analysis": response.content}
