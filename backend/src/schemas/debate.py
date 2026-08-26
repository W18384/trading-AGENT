"""
src/schemas/debate.py
多空对抗辩论 (Bull vs. Bear Debate) 强类型合规契约
"""

from typing import List, Optional
from pydantic import BaseModel, Field

class BullAnalysisSchema(BaseModel):
    """多方分析师结构化做多立论"""
    key_catalysts: List[str] = Field(
        default_factory=list,
        description="核心做多逻辑与未来上涨催化剂清单"
    )
    growth_upside: str = Field(
        ...,
        description="基本面安全边际与估值上修弹性评估"
    )
    technical_support: str = Field(
        ...,
        description="技术均线与筹码承接支撑位评估"
    )
    confidence: int = Field(
        default=75,
        ge=0,
        le=100,
        description="多头置信度得分 (0-100)"
    )
    target_upside_pct: Optional[float] = Field(
        default=None,
        description="多方预期上行空间百分比"
    )

class BearAnalysisSchema(BaseModel):
    """空方分析师结构化做空/风险审查立论"""
    fatal_flaws: List[str] = Field(
        default_factory=list,
        description="核心暴雷隐患、财务瑕疵与业务逻辑硬伤"
    )
    valuation_bubble: str = Field(
        ...,
        description="估值泡沫与潜在杀业绩/杀估值风险"
    )
    resistance_pressure: str = Field(
        ...,
        description="上方密集套牢盘与技术破位阻力压制"
    )
    confidence: int = Field(
        default=75,
        ge=0,
        le=100,
        description="看空置信度得分 (0-100)"
    )
    max_drawdown_risk_pct: Optional[float] = Field(
        default=None,
        description="潜在最大回撤风险百分比"
    )
