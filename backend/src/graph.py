from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.memory import MemorySaver

from src.state import AgentState
from src.nodes.data_fetcher import data_fetcher_node
from src.nodes.technical_analyst import technical_analyst_node
from src.nodes.fundamental_analyst import fundamental_analyst_node
from src.nodes.sentiment_analyst import sentiment_analyst_node
from src.nodes.bull_analyst import bull_analyst_node
from src.nodes.bear_analyst import bear_analyst_node
from src.nodes.risk_manager import risk_manager_node
from src.nodes.portfolio_manager import portfolio_manager_node

# 全局记忆检查点器（支持线程划分与状态追溯重放）
memory_checkpointer = MemorySaver()

def create_stock_analysis_graph(checkpointer=memory_checkpointer):
    """
    构建基于 LangGraph 的 AI 智能选股分析工作流图，集成 MemorySaver 支持流程治理与步骤重放
    架构说明：
    START -> data_fetcher -> [technical, fundamental, sentiment] -> [bull_analyst, bear_analyst (多空对抗)] -> risk_manager -> portfolio_manager -> END
    """
    workflow = StateGraph(AgentState)

    # 1. 注册节点
    workflow.add_node("data_fetcher", data_fetcher_node)
    workflow.add_node("technical_analyst", technical_analyst_node)
    workflow.add_node("fundamental_analyst", fundamental_analyst_node)
    workflow.add_node("sentiment_analyst", sentiment_analyst_node)
    workflow.add_node("bull_analyst", bull_analyst_node)
    workflow.add_node("bear_analyst", bear_analyst_node)
    workflow.add_node("risk_manager", risk_manager_node)
    workflow.add_node("portfolio_manager", portfolio_manager_node)

    # 2. 构建流程边 (Edges)
    workflow.add_edge(START, "data_fetcher")
    
    # ⚡ 第一阶段：并发派出 3 大基础分析智能体 (Fan-out to 3 independent analysts)
    workflow.add_edge("data_fetcher", "technical_analyst")
    workflow.add_edge("data_fetcher", "fundamental_analyst")
    workflow.add_edge("data_fetcher", "sentiment_analyst")
    
    # ⚔️ 第二阶段：汇聚基础分析结果，并发触发【多空对抗辩论】(Bull vs. Bear Debate)
    workflow.add_edge("technical_analyst", "bull_analyst")
    workflow.add_edge("fundamental_analyst", "bull_analyst")
    workflow.add_edge("sentiment_analyst", "bull_analyst")

    workflow.add_edge("technical_analyst", "bear_analyst")
    workflow.add_edge("fundamental_analyst", "bear_analyst")
    workflow.add_edge("sentiment_analyst", "bear_analyst")
    
    # 🛡️ 第三阶段：多空辩论结果汇聚至首席风控官审查 (Fan-in to risk_manager)
    workflow.add_edge("bull_analyst", "risk_manager")
    workflow.add_edge("bear_analyst", "risk_manager")
    
    # 🎯 第四阶段：最终投资总监裁决与综合研报生成 (Final Decision)
    workflow.add_edge("risk_manager", "portfolio_manager")
    workflow.add_edge("portfolio_manager", END)

    # 3. 编译带 Checkpointer 检查点的图
    app = workflow.compile(checkpointer=checkpointer)
    return app

# 导出全局编译好的 app 示例
stock_graph_app = create_stock_analysis_graph()
