"""
src/schemas/portfolio.py
风控总监审查与投资总监决议的 Pydantic 强类型合规契约
"""

from enum import Enum
from typing import List, Optional
from pydantic import BaseModel, Field

class RiskLevelEnum(str, Enum):
    LOW = "低风险"
    MEDIUM = "中等风险"
    HIGH = "高风险"
    EXTREME = "极高风险"

class RiskReviewStatusEnum(str, Enum):
    APPROVED = "准予建仓"
    CONDITIONAL = "附条件谨慎试仓"
    OBSERVE = "观望等待"
    REJECTED = "否决买入"

class RiskAssessmentSchema(BaseModel):
    """首席风控官审查报告契约"""
    evidence_strength: str = Field(description="多空辩论证据强度与可信度裁决")
    risk_level: RiskLevelEnum = Field(description="综合风险等级")
    max_position_limit_pct: float = Field(ge=0.0, le=30.0, description="建议最大持仓上限百分比 (0-30%)")
    stop_loss_price: float = Field(description="硬性风控止损价 (元)")
    take_profit_strategy: str = Field(description="动态止盈保护策略")
    review_status: RiskReviewStatusEnum = Field(description="投委会审核结论")

class RecommendationRatingEnum(str, Enum):
    STRONG_BUY = "强力买入"
    BUY_ON_DIPS = "逢低买入"
    HOLD = "持股观望"
    REDUCE = "建议减仓"
    AVOID = "坚决规避"

class PortfolioRecommendationSchema(BaseModel):
    """投资总监综合选股研报契约"""
    rating: RecommendationRatingEnum = Field(description="综合推荐评级")
    overall_score: int = Field(ge=0, le=100, description="综合量化得分 (0-100分)")
    bull_win_rate: int = Field(ge=0, le=100, description="多方胜率预估 (0-100%)")
    bear_win_rate: int = Field(ge=0, le=100, description="空方胜率预估 (0-100%)")
    suggested_position_pct: float = Field(ge=0.0, le=30.0, description="建议配置仓位上限 (%)")
    core_thesis: List[str] = Field(min_length=1, description="核心驱动逻辑列表")
    buy_range: str = Field(description="建议建仓区间")
    target_price: float = Field(description="目标止盈价")
    stop_loss_price: float = Field(description="硬性止损价")
