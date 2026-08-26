import sys
import os
from src.graph import create_stock_analysis_graph

def main():
    print("=" * 60)
    print("🚀 欢迎使用 LangGraph AI 智能选股分析助手 (trading-AGENT)")
    print("=" * 60)

    symbol = input("请输入要分析的股票代码 (默认: 600519 贵州茅台): ").strip() or "600519"
    market_type = input("请输入市场类型 [A股 / 美股] (默认: A股): ").strip() or "A股"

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

    graph = create_stock_analysis_graph()
    
    print("\n⏳ 正在启动多智能体 (Multi-Agent) 投研分析工作流...\n")
    try:
        final_result = graph.invoke(initial_state)
        print("\n" + "=" * 60)
        print("📄 最终选股分析研报：")
        print("=" * 60)
        print(final_result.get("final_recommendation", "未能生成报告"))
    except Exception as e:
        print(f"\n❌ 执行失败，原因: {e}")
        print("💡 请检查 .env 配置文件中的 API Key 设置。")

if __name__ == "__main__":
    main()
