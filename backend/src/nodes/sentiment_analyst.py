from typing import Dict, Any
from langchain_core.messages import SystemMessage, HumanMessage
from src.state import AgentState
from src.utils.llm_factory import get_llm

def sentiment_analyst_node(state: AgentState) -> Dict[str, Any]:
    """
    舆情面/情绪分析专家节点：分析市场情绪、散户/机构关注度及新闻利好利空
    """
    print(f"[Sentiment Analyst] 正在分析 [{state['symbol']}] 市场舆情情绪...")

    llm = get_llm(temperature=0.3)

    prompt = f"""你是一名行为金融学与舆情分析专家。
请综合分析股票 [{state['symbol']}] 的近期市场情绪与新闻导向。

请给出：
1. 市场情绪基调 (极度乐观/中性偏好/恐慌/极度悲观)
2. 主力资金与散户关注热度
3. 近期潜在利好/利空催化剂
"""
    
    response = llm.invoke([
        SystemMessage(content="你是一位客观的情绪与舆情分析专家。"),
        HumanMessage(content=prompt)
    ])
    
    return {"sentiment_analysis": response.content}
