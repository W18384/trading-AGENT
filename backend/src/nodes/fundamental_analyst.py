from typing import Dict, Any
from langchain_core.messages import SystemMessage, HumanMessage
from src.state import AgentState
from src.utils.llm_factory import get_llm

def fundamental_analyst_node(state: AgentState) -> Dict[str, Any]:
    """
    基本面分析专家节点：评估估值指标(PE/PB)、财务健康度与公司主营壁垒
    """
    print(f"[Fundamental Analyst] 正在评估 [{state['symbol']}] 基本面...")
    raw_data = state.get("raw_market_data", {})
    company_info = raw_data.get("company_info", {})

    llm = get_llm(temperature=0.2)

    prompt = f"""你是一名资深的基本面分析师（借鉴巴菲特与查理·芒格价值投资理念）。
请根据以下公司基本面数据，分析股票 [{state['symbol']}] 的长期投资价值：
公司基础信息: {str(company_info)}

请输出分析结论：
1. 护城河与核心业务壁垒
2. 估值水平评估 (高估/合理/低估)
3. 财务健康度与潜藏风险
4. 基本面投资等级评分 (A/B/C/D)
"""
    
    response = llm.invoke([
        SystemMessage(content="你是一位秉持价值投资理念的资深基本面分析师。"),
        HumanMessage(content=prompt)
    ])
    
    return {"fundamental_analysis": response.content}
