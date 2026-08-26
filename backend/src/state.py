from typing import TypedDict, List, Dict, Any, Optional

class AgentState(TypedDict):
    """
    LangGraph 智能体全局状态定义
    传递股票代码、行情数据、多维分析报告、风控决策及最终评级
    """
    symbol: str                        # 股票代码 (例如: "600519" 或 "AAPL")
    market_type: str                  # 市场类型 ("A股" / "美股")
    raw_market_data: Dict[str, Any]    # 行情与财务原始数据
    technical_analysis: Optional[str]  # 技术面分析结论
    fundamental_analysis: Optional[str]# 基本面分析结论
    sentiment_analysis: Optional[str]  # 舆情/消息面分析结论
    bull_analysis: Optional[str]       # 多方分析师推演结论（做多核心逻辑与上涨催化剂）
    bear_analysis: Optional[str]       # 空方分析师推演结论（做空/看空警示与风险反驳）
    debate_summary: Optional[Dict[str, Any]] # 多空辩论交锋总结与核心分歧
    trading_rules: Optional[Dict[str, Any]]  # 个股交易交收规则体系 (T+0/T+1、涨跌幅、印花税等)
    risk_assessment: Optional[str]     # 风控评估与止损建议
    final_recommendation: Optional[str]# 投资决策总结报告
    messages: List[Dict[str, str]]     # 智能体交互对话历史
