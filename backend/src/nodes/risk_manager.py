from typing import Dict, Any
from langchain_core.messages import SystemMessage, HumanMessage
from src.state import AgentState
from src.utils.llm_factory import get_llm

def risk_manager_node(state: AgentState) -> Dict[str, Any]:
    """
    风控总监节点：对技术面、基本面、情绪面及【多空对抗辩论】结论进行全面风险审查与对冲评估，拥有最高风控否决权与仓位硬限制
    """
    print(f"[Risk Manager] 正在审查 [{state['symbol']}] 多空对抗辩论与整体风险控制维度...")

    llm = get_llm(temperature=0.1)

    rules = state.get("trading_rules") or {}
    settlement = rules.get("settlement", "T+1")
    is_t0 = rules.get("is_t0", False)
    type_name = rules.get("type_name", "A股普通股票")
    limit_pct_str = f"±{int(rules['price_limit_pct']*100)}%" if rules.get("price_limit_pct") else "无涨跌停限制"
    stamp_duty_str = f"{rules.get('stamp_duty_rate', 0)*1000:.1f}‰" if rules.get("stamp_duty_rate") else "免征印花税"

    prompt = f"""你是一名顶级资产管理公司的首席风控官 (Chief Risk Officer, CRO)。
你的职责是全面审查分析团队的技术面、基本面、情绪面，尤其是【多方分析师 vs 空方分析师】的激烈对抗辩论，结合该品种的【动态交易交收制度 (T+0 / T+1)】，权衡不对称风险与流动性锁定风险，给出刚性风控约束：

【标的交易制度与流动性约束】:
- 品种分类: {type_name}
- 交收制度: 【{settlement}】 ({'🟢 日内可随时回转平仓止损/止盈，无隔夜锁定风险' if is_t0 else '⚠️ A股实行T+1：买入当日锁定无法卖出，存在隔夜跳空与流动性冻结风险'})
- 涨跌停限制: {limit_pct_str}
- 卖出印花税: {stamp_duty_str}
- 制度说明: {rules.get('rule_desc', '标准交收规则')}

【1. 技术面结论】:
{state.get('technical_analysis', '无')}

【2. 基本面结论】:
{state.get('fundamental_analysis', '无')}

【3. 舆情面结论】:
{state.get('sentiment_analysis', '无')}

【4. 🐂 多方分析师核心立论 (Bull Case)】:
{state.get('bull_analysis', '无')}

【5. 🐻 空方分析师严苛反驳 (Bear Case)】:
{state.get('bear_analysis', '无')}

请结合上述 【{settlement} 交易交收特征】，输出结构化风控审查与多空裁判意见：
1. ⚔️ **多空辩论证据强度裁定**：多方证据可信度 vs 空方质疑杀伤力
2. ⚠️ **综合风险等级**：(低风险 / 中等风险 / 高风险 / 极高风险-禁止开仓)
3. 🛡️ **严格仓位上限与配比**：建议最大持仓比例 (0% - 25%)
4. 🛑 **针对 {settlement} 的风控止损与防隔夜跳空策略**：{'日内紧跟移动止盈止损' if is_t0 else '考虑 T+1 日内不可卖出，需提高次日开盘止损与仓位保护要求'}
5. ⚖️ **投委会审核结论**：(准予建仓 / 附条件谨慎试仓 / 观望等待 / 否决买入)
"""
    
    response = llm.invoke([
        SystemMessage(content="你是一位冷酷严谨、深谙各类资产T+0/T+1交易制度、以保护本金安全和控制最大回撤为天职的首席风控总监。"),
        HumanMessage(content=prompt)
    ])
    
    return {"risk_assessment": response.content}
