from typing import Dict, Any
from langchain_core.messages import SystemMessage, HumanMessage
from src.state import AgentState
from src.utils.llm_factory import get_llm

def portfolio_manager_node(state: AgentState) -> Dict[str, Any]:
    """
    投资组合经理节点：汇总各专业节点意见及【多空对抗辩论】，产出最终投委会研报与明确的选股操作指引
    """
    print(f"[Portfolio Manager] 正在汇总生成 [{state['symbol']}] 最终 AI 选股决策报告与多空裁决...")

    llm = get_llm(temperature=0.2)

    rules = state.get("trading_rules") or {}
    settlement = rules.get("settlement", "T+1")
    is_t0 = rules.get("is_t0", False)
    type_name = rules.get("type_name", "A股股票")
    limit_pct_str = f"±{int(rules['price_limit_pct']*100)}%" if rules.get("price_limit_pct") else "无涨跌停限制"

    prompt = f"""你是一名顶级对冲基金的投资总监 (Chief Investment Officer / Portfolio Manager)。
请汇总投委会团队中所有专家及【多空对抗双方】的辩论结论，结合该品种的【{settlement} 交易交收制度】，为投资者生成一份高含金量、客观中立且具备强实操指导意义的深度选股研报。

股票代码: {state['symbol']}
市场与品种: {state.get('market_type', 'A股')} ({type_name} · {settlement} 交收 · 涨跌停 {limit_pct_str})

【1. 技术面总结】:
{state.get('technical_analysis', '无')}

【2. 基本面总结】:
{state.get('fundamental_analysis', '无')}

【3. 舆情情绪总结】:
{state.get('sentiment_analysis', '无')}

【4. 🐂 多方核心立论 (Bull Case)】:
{state.get('bull_analysis', '无')}

【5. 🐻 空方核心反驳 (Bear Case)】:
{state.get('bear_analysis', '无')}

【6. 🛡️ 首席风控官裁决】:
{state.get('risk_assessment', '无')}

请按以下格式输出高可读性的 Markdown 综合投研报告：
# 📊 【AI 选股与多空辩论深度研报】股票代码：{state['symbol']} ({type_name} · {settlement})

## 🎯 投委会综合决策评级
- **推荐评级**: [🚀 强力买入 / 📈 逢低买入 / ⏸️ 持股观望 / ⚠️ 建议减仓 / 🛑 坚决规避]
- **多空胜率胜负手**: [多方胜率 X% vs 空方胜率 Y%]
- **综合量化得分**: [0-100分]
- **建议配置仓位**: [建议持仓上限 X%]
- **交收制度与操作属性**: [{settlement} - {'支持日内T+0回转平仓，机动性强' if is_t0 else 'T+1交收制度，今日买入次日可卖，需做好隔夜规划'}]

## ⚔️ 投委会多空辩论交锋复盘 (Bull vs. Bear Debate)
- 🐂 **多方最强做多杀手锏**: (简明总结 1~2 条最具爆发力的进攻催化剂)
- 🐻 **空方最致命下行风险**: (简明总结 1~2 条必须提防的暴雷/回撤隐患)
- ⚖️ **裁决核心逻辑**: (为什么在这个位置多方胜出或空方胜出，打破僵局的关键变量)

## 💡 核心驱动逻辑与投资主线
(条理清晰阐述 3 条最核心的投资逻辑)

## 🔍 各维度评估摘要
- **技术面**: 摘要
- **基本面**: 摘要
- **舆情面**: 摘要
- **风控约束**: 止损止盈与风控审查意见

## 📝 实操量化交易计划 ({settlement} 交易指引)
- 🎯 **建议建仓区间**: ¥XX.XX - ¥XX.XX
- 🚀 **目标止盈目标价**: ¥XX.XX (预期上行空间 +X%)
- 🛑 **硬性风控止损位**: ¥XX.XX (跌破强制止损离场)
- 🔄 **{settlement} 交易执行细则**: {'可利用T+0机制在盘中急拉时分批落袋为安，或遇破位瞬间止损' if is_t0 else '考虑A股T+1规则，买入当天不可平仓，建议尾盘建仓以减少日内波动暴露，或配合底仓做日内T+0降低成本'}
"""
    
    response = llm.invoke([
        SystemMessage(content="你是一位专业、有远见且审慎的基金投资总监，擅长从多空激烈交锋中捕捉不对称胜率机会。"),
        HumanMessage(content=prompt)
    ])
    
    return {"final_recommendation": response.content}
